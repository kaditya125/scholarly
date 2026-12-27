"""
Step 14 — write NEW questions (variants) from the book-bank seeds (13-export-variant-seeds.ts).
Students never see a printed book question; they see these, and only after verification
(15-publish-book-variants.ts does the accepting).

  quant — gemini writes a new question with the seed's method and difficulty but new numbers and
          setting, PLUS `formula`: a plain arithmetic expression whose value is the correct answer.
          The publisher evaluates the formula in code (the model's arithmetic is never trusted — the
          27 Sep pilot found model-stated answers wrong ~half the time) and the option at
          answer_index must equal it.
  text  — gemini writes a new question of the same type/concept (reasoning, English, science) with
          different content; for fill-in-the-blank seeds, a new blank on the same grammar point,
          as an MCQ.
Then qwen3-235b (another model family) answers every variant blind; the publisher requires it
to pick the variant's answer. Seeds in mode 'direct' (AI-written GK / English items) need nothing.

  python book_variants.py write|check [--sample N] [--books a,b]     (resumable; shard with VARIANT_SHARD=k/n)
Files: dataset_staging/book_variants/{write*.jsonl, check.jsonl}
"""
import glob, json, os, random, re, sys, time, urllib.request, zlib
from concurrent.futures import ThreadPoolExecutor
import google.auth, google.auth.transport.requests
from google import genai
from google.genai import types

BACKEND = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
OUT = os.path.abspath(os.path.join(BACKEND, '..', 'dataset_staging', 'book_variants'))
mode = sys.argv[1]
arg = lambda k: sys.argv[sys.argv.index(k) + 1] if k in sys.argv else None
SAMPLE = int(arg('--sample')) if arg('--sample') else None
BOOK_FILTER = set(arg('--books').split(',')) if arg('--books') else None

env = {}
for line in open(os.path.join(BACKEND, '.env'), encoding='utf-8'):
    if '=' in line and not line.lstrip().startswith('#'):
        k, v = line.rstrip('\n').split('=', 1); env[k.strip()] = v.strip().strip('"').strip("'")
cred = env.get('GOOGLE_APPLICATION_CREDENTIALS', '')
if not os.environ.get('GOOGLE_APPLICATION_CREDENTIALS'):   # an explicit path wins (worktrees have no secrets/)
    os.environ['GOOGLE_APPLICATION_CREDENTIALS'] = cred if os.path.isabs(cred) else os.path.join(BACKEND, cred)
PROJECT = env.get('GOOGLE_VERTEX_PROJECT', 'eng-cache-501514-q4')
WRITER = os.environ.get('VARIANT_WRITER', 'gemini-2.5-flash')
gem = genai.Client(vertexai=True, project=PROJECT, location=os.environ.get('VARIANT_LOCATION', 'us-central1'))  # not live chat's region
_cred, _ = google.auth.default(scopes=['https://www.googleapis.com/auth/cloud-platform'])
QWEN = 'qwen/qwen3-235b-a22b-instruct-2507-maas'
L = 'abcde'

QUANT_PROMPT = """You write questions for SSC CGL/CHSL Quantitative Aptitude.
Below is a SEED question from a textbook with its correct answer and the book's working. Write ONE NEW
question that tests the same concept with the same method and difficulty, but with different numbers
and a different everyday setting/names. It must be fully answerable from its own text.
Give 4 options, exactly one correct; wrong options should be the results of typical mistakes.
Also give "formula": ONE plain arithmetic expression, using only numbers, + - * / ** ( ) and
sqrt(), that evaluates to the correct option's numeric value (e.g. "750*(1+12/100)" or "2*sqrt(49)").
The correct option must be written as a plain number (optionally with %, ₹ or a unit), not a ratio or text.
Return only JSON: {{"question": "...", "options": ["...", "...", "...", "..."], "answer_index": 0-3, "formula": "...", "explanation": "short working"}}

SEED ({chapter}):
{directions}{stem}
{options}
Correct answer: {answer}
Book's working: {solution}"""

TEXT_PROMPT = """You write questions for SSC CGL/CHSL ({subject}).
Below is a SEED question from a textbook with its correct answer. Write ONE NEW question of the same
type that tests the same concept/skill at the same difficulty, with DIFFERENT content (different
words, items, names, sentence or pairs) — not a paraphrase of the seed. It must be self-contained
and have exactly one correct option; the wrong options must be clearly wrong to an expert.
Use {n} options.{fill_note}
Return only JSON: {{"question": "...", "options": [...{n} strings...], "answer_index": 0-{last}, "explanation": "one or two lines"}}

SEED ({chapter}):
{directions}{stem}
{options}
Correct answer: {answer}"""

CHECK_PROMPT = """Answer these exam MCQs. Choose the single correct option for each; if a question is ambiguous,
unanswerable as written, or has no / more than one correct option, answer null.
Return only JSON: {"answers": [{"id": "<id>", "answer": "a"|"b"|"c"|"d"|"e"|null}]}

"""


def retry(fn):
    for attempt in range(6):
        try:
            return fn()
        except Exception as e:
            msg = str(e)
            time.sleep(min(20 * (attempt + 1), 120) if ('429' in msg or 'RESOURCE_EXHAUSTED' in msg) else 5)
            if attempt == 5:
                raise


def ask_gemini(prompt):
    def go():
        r = gem.models.generate_content(model=WRITER, contents=[prompt], config=types.GenerateContentConfig(
            temperature=0.7, response_mime_type='application/json',
            **({'thinking_config': types.ThinkingConfig(thinking_budget=int(os.environ['VARIANT_THINKING']))} if os.environ.get('VARIANT_THINKING') else {})))
        out = json.loads(r.text)
        return out[0] if isinstance(out, list) and out else out
    return retry(go)


def ask_qwen(prompt):
    def go():
        if not _cred.valid:
            _cred.refresh(google.auth.transport.requests.Request())
        req = urllib.request.Request(
            f'https://aiplatform.googleapis.com/v1/projects/{PROJECT}/locations/global/endpoints/openapi/chat/completions',
            data=json.dumps({'model': QWEN, 'messages': [{'role': 'user', 'content': prompt}], 'temperature': 0, 'max_tokens': 4000}).encode(),
            headers={'Authorization': 'Bearer ' + _cred.token, 'Content-Type': 'application/json'})
        text = json.load(urllib.request.urlopen(req, timeout=180))['choices'][0]['message']['content']
        return json.loads(re.search(r'\{.*\}', text, re.S).group(0))
    return retry(go)


def all_lines(prefix):
    return [json.loads(l) for f in sorted(glob.glob(os.path.join(OUT, prefix + '*.jsonl'))) for l in open(f, encoding='utf-8') if l.strip()]


def seeds():
    rows = [json.loads(l) for l in open(os.path.join(OUT, 'seeds.jsonl'), encoding='utf-8') if l.strip()]
    rows = [r for r in rows if r['mode'] != 'direct' and (not BOOK_FILTER or r['bookId'] in BOOK_FILTER)]
    if SAMPLE:   # a fixed, spread sample per book × mode for the pilot
        by = {}
        for r in rows:
            by.setdefault((r['bookId'], r['mode']), []).append(r)
        rows = [x for k in sorted(by) for x in random.Random(7).sample(by[k], min(SAMPLE, len(by[k])))]
    return rows


def prompt_for(s):
    opts = '\n'.join(f'({L[i]}) {o}' for i, o in enumerate(s['options']))
    directions = f"Directions: {s['directions']}\n" if s.get('directions') else ''
    if s['mode'] == 'quant':
        return QUANT_PROMPT.format(chapter=s['chapterName'], directions=directions, stem=s['stem'], options=opts,
                                   answer=f"({L[s['answerIndex']]}) {s['options'][s['answerIndex']]}", solution=(s.get('solution') or 'not printed')[:1500])
    fill = s['answerIndex'] < 0
    n = 4 if fill else max(4, min(5, len(s['options'])))
    return TEXT_PROMPT.format(subject={'REASONING': 'General Intelligence & Reasoning', 'ENGLISH': 'English', 'GS': 'General Science'}.get(s['subject'], s['subject']),
                              n=n, last=n - 1, chapter=s['chapterName'], directions=directions, stem=s['stem'],
                              options=opts if not fill else '(fill in the blank)',
                              answer=s['answerText'] if fill else f"({L[s['answerIndex']]}) {s['options'][s['answerIndex']]}",
                              fill_note=' The seed is a fill-in-the-blank; write a new blank sentence on the same grammar point as an MCQ.' if fill else '')


def write():
    shard = os.environ.get('VARIANT_SHARD')
    path = os.path.join(OUT, f"write.s{shard.split('/')[0]}.jsonl" if shard else 'write.jsonl')
    seen = {r['id'] for r in all_lines('write')}
    todo = [s for s in seeds() if s['id'] not in seen]
    if shard:
        k, n = map(int, shard.split('/'))
        todo = [s for s in todo if zlib.crc32(s['id'].encode()) % n == k]
    print(f'{len(todo)} seeds to write from', flush=True)

    def one(s):
        try:
            v = ask_gemini(prompt_for(s))
        except Exception as e:
            print(f'   {s["id"]}: failed {str(e)[:80]}', flush=True); return
        with open(path, 'a', encoding='utf-8') as f:
            f.write(json.dumps({'id': s['id'], 'mode': s['mode'], 'model': WRITER, **(v if isinstance(v, dict) else {})}, ensure_ascii=False) + '\n')

    with ThreadPoolExecutor(max_workers=int(os.environ.get('VARIANT_WORKERS', '8'))) as ex:
        for k, _ in enumerate(ex.map(one, todo)):
            if k % 100 == 0:
                print(f'  {k + 1}/{len(todo)}', flush=True)


def check():
    path = os.path.join(OUT, 'check.jsonl')
    seen = {r['id'] for r in all_lines('check')}
    items = [w for w in all_lines('write') if w['id'] not in seen and isinstance(w.get('options'), list) and 4 <= len(w['options']) <= 5 and w.get('question')]
    print(f'{len(items)} variants to check blind', flush=True)
    batches = [items[i:i + 8] for i in range(0, len(items), 8)]

    def one(b):
        try:
            out = ask_qwen(CHECK_PROMPT + '\n\n'.join(f"[{w['id']}] {w['question']}\n" + '\n'.join(f'({L[i]}) {o}' for i, o in enumerate(w['options'])) for w in b))
        except Exception as e:
            print(f'   batch failed {str(e)[:80]}', flush=True); return
        got = {str(a.get('id')): a.get('answer') for a in (out.get('answers') or [])}
        with open(path, 'a', encoding='utf-8') as f:
            for w in b:
                if w['id'] in got:
                    f.write(json.dumps({'id': w['id'], 'answer': (str(got[w['id']]).lower() if got[w['id']] else None)}) + '\n')

    with ThreadPoolExecutor(max_workers=int(os.environ.get('CHECK_WORKERS', '4'))) as ex:
        for k, _ in enumerate(ex.map(one, batches)):
            if k % 50 == 0:
                print(f'  batch {k + 1}/{len(batches)}', flush=True)


import ast, math, operator

_OPS = {ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul, ast.Div: operator.truediv,
        ast.Pow: operator.pow, ast.USub: operator.neg, ast.UAdd: operator.pos}
_FUNCS = {'sqrt': math.sqrt}


def safe_eval(expr):
    """Arithmetic only: numbers, + - * / ** ( ) and sqrt(). Anything else raises."""
    def ev(n):
        if isinstance(n, ast.Expression):
            return ev(n.body)
        if isinstance(n, ast.Constant) and isinstance(n.value, (int, float)):
            return n.value
        if isinstance(n, ast.BinOp) and type(n.op) in _OPS:
            a, b = ev(n.left), ev(n.right)
            if isinstance(n.op, ast.Pow) and abs(b) > 10:
                raise ValueError('exponent too large')
            return _OPS[type(n.op)](a, b)
        if isinstance(n, ast.UnaryOp) and type(n.op) in _OPS:
            return _OPS[type(n.op)](ev(n.operand))
        if isinstance(n, ast.Call) and isinstance(n.func, ast.Name) and n.func.id in _FUNCS and len(n.args) == 1 and not n.keywords:
            return _FUNCS[n.func.id](ev(n.args[0]))
        raise ValueError(f'not allowed: {type(n).__name__}')
    expr = str(expr).replace('×', '*').replace('÷', '/').replace('^', '**').replace('√', 'sqrt')
    if len(expr) > 200:
        raise ValueError('formula too long')
    return float(ev(ast.parse(expr, mode='eval')))


def option_value(o):
    """Numeric value of an option like "₹ 1,250", "12.5%", "3 1/2", "2/3", "45 km/h"; None if it isn't one number."""
    t = str(o).replace(',', '').replace('₹', ' ').replace('Rs.', ' ').replace('Rs', ' ').strip()
    m = re.fullmatch(r'\s*(-?\d+)\s+(\d+)\s*/\s*(\d+)\s*([%a-zA-Z/ .²³]*)\s*', t)          # mixed fraction
    if m:
        return int(m.group(1)) + (1 if int(m.group(1)) >= 0 else -1) * int(m.group(2)) / int(m.group(3))
    m = re.fullmatch(r'\s*(-?\d+(?:\.\d+)?)\s*/\s*(\d+(?:\.\d+)?)\s*([%a-zA-Z/ .²³]*)\s*', t)  # fraction
    if m:
        return float(m.group(1)) / float(m.group(2))
    m = re.fullmatch(r'\s*(-?\d+(?:\.\d+)?)\s*([%a-zA-Z/ .²³]*)\s*', t)                   # number + unit
    return float(m.group(1)) if m else None


def words(s):
    return re.sub(r'[^a-z0-9 ]+', ' ', str(s).lower()).split()


def shingles(s):
    w = words(s)
    return {' '.join(w[i:i + 3]) for i in range(len(w) - 2)}


def verify():
    """Accept a variant only if: a well-formed MCQ; not a near-copy of its seed; quant — the
    formula's value (computed here) equals the keyed option and no other; qwen picked the same."""
    seeds_by = {json.loads(l)['id']: json.loads(l) for l in open(os.path.join(OUT, 'seeds.jsonl'), encoding='utf-8') if l.strip()}
    checks = {r['id']: r.get('answer') for r in all_lines('check')}
    out, why = [], {}
    skip = lambda r: why.__setitem__(r, why.get(r, 0) + 1)
    for w in all_lines('write'):
        s = seeds_by.get(w['id'])
        opts = w.get('options') if isinstance(w.get('options'), list) else None
        ai = w.get('answer_index')
        if not s or not w.get('question') or not opts or not (4 <= len(opts) <= 5) or not isinstance(ai, int) or not (0 <= ai < len(opts)):
            skip('malformed'); continue
        opts = [str(o).strip() for o in opts]
        if any(not o for o in opts) or len({o.lower() for o in opts}) < len(opts):
            skip('empty or duplicate options'); continue
        a, b = shingles(w['question']), shingles(s['stem'])
        if a and b and len(a & b) / len(a | b) > 0.5:
            skip('too close to the seed'); continue
        if w['mode'] == 'quant':
            try:
                value = safe_eval(w.get('formula', ''))
            except Exception:
                skip('formula not computable'); continue
            vals = [option_value(o) for o in opts]
            close = lambda x: x is not None and abs(x - value) <= max(1e-6, abs(value) * 1e-3)
            if not close(vals[ai]):
                skip('computed answer is not the keyed option'); continue
            if sum(1 for x in vals if close(x)) != 1:
                skip('computed answer matches two options'); continue
        if w['id'] not in checks:
            skip('not yet checked'); continue
        if checks[w['id']] != L[ai]:
            skip('blind check disagreed'); continue
        out.append({'seedId': w['id'], 'bookId': s['bookId'], 'subject': s['subject'], 'chapterName': s['chapterName'],
                    'chapterOrdinal': s['chapterOrdinal'], 'archetype': s.get('archetype'), 'mode': w['mode'],
                    'question': w['question'].strip(), 'options': opts, 'answerIndex': ai,
                    'explanation': str(w.get('explanation') or '').strip(), 'writer': w.get('model'),
                    'computedBy': 'formula' if w['mode'] == 'quant' else None})
    with open(os.path.join(OUT, 'verified.jsonl'), 'w', encoding='utf-8') as f:
        for v in out:
            f.write(json.dumps(v, ensure_ascii=False) + '\n')
    total = len(out) + sum(why.values())
    print(f'verified {len(out)} of {total}; rejected {json.dumps(why)}', flush=True)
    by = {}
    for v in out:
        by[(v['bookId'], v['mode'])] = by.get((v['bookId'], v['mode']), 0) + 1
    print('by book/mode:', {f'{k[0]}/{k[1]}': n for k, n in sorted(by.items())})


{'write': write, 'check': check, 'verify': verify}[mode]()
