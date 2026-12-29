"""
Reads Bihar STET response sheets (2023 to 2026) into questions with the board's own answers.

BSEB shows each candidate their question paper and its answer key after signing in, and publishes no
open copy. These PDFs are candidates' sheets, with names removed, hosted by a coaching site. So the
questions and the key are the board's, but the copy is not, and the key is the provisional one that
candidates could still object to. Both facts are written on every question.

Answers are only read, never worked out: "Right Option Id" (2023), "Correct Answer" (2024 and 2026)
and the option printed in green (2025). A question is left out, never repaired, when it holds a
picture, raised or lowered text that can't be written out, or Hindi whose letters the PDF lost.

  python scripts/pyq/official/extract-stet-papers.py <folder of PDFs> <out.json>
"""
import collections, glob, hashlib, json, os, re, sys
from concurrent.futures import ProcessPoolExecutor
import pymupdf

HI = re.compile('[\u0900-\u097f]')
SUBJECTS = {101: 'Hindi', 102: 'Urdu', 103: 'Bengali', 104: 'Maithili', 105: 'Sanskrit', 106: 'Arabic', 107: 'Persian', 108: 'Bhojpuri', 109: 'English', 110: 'Mathematics', 111: 'Science', 112: 'Social Science', 113: 'Physical Education', 114: 'Music', 115: 'Fine Arts', 116: 'Dance'}
NAMES = {'maths': 'Mathematics', 'math': 'Mathematics', 'pol. sci': 'Political Science', 'economic': 'Economics', 'computer': 'Computer Science', 'psycology': 'Psychology'}
JUNK = re.compile(r'^(?:Adda247|GET IT ON|Google Play|Kal Apna Hai.*|Previous Year Paper.*|\d{1,3})$')
SUP = str.maketrans('0123456789+-−n', '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁻ⁿ')
SUB = str.maketrans('0123456789+-−n', '₀₁₂₃₄₅₆₇₈₉₊₋₋ₙ')


def subject_name(s):
    s = re.sub(r'\s+', ' ', re.sub(r'\(\d+\)|\[.*', '', s)).strip(' .')
    return NAMES.get(s.lower(), s.title().replace(' And ', ' and '))


def clean_hindi(s):
    """The 2024 and 2026 PDFs print some vowel signs twice in their hidden text ("प्रधानमंत्रीी"). Hindi never has the same sign twice in a row."""
    s = re.sub('([\u0900-\u0903\u093a-\u093c\u093e-\u094d]{1,2})\\1+', r'\1', s)
    return re.sub('[\u200b-\u200d\ufeff]', '', s)


def broken_hindi(s):
    """A vowel sign with no letter before it: letters were lost, or are out of order."""
    return bool(re.search('(?:^|[\\s(\u201c\u2018"\'])[\u093e-\u094d\u0900-\u0903]|\u094d(?:\\s|$)[\u0900-\u097f]?\u093f|\ufffd|[\ue000-\uf8ff]|\u093f[\u093e-\u094c]|[\u0915-\u0939]\u094d[\u0915-\u0939]\u093f [\u0915\u0923\u0924\u0926\u092f\u0930](?:\\s|$)', s))


def lines_of(doc):
    """Every line in reading order: text, whether it is green, and the pictures that sit between lines."""
    # Logos and tick marks repeat all through a file; a picture that belongs to a question doesn't.
    pictures = [p.get_image_info() for p in doc]
    size = lambda i: (i['width'], i['height'])
    counts = collections.Counter(k for p in pictures for k in {size(i) for i in p}); ticks = collections.Counter(size(i) for p in pictures for i in p)
    out = []
    flags = pymupdf.TEXTFLAGS_DICT & ~pymupdf.TEXT_PRESERVE_IMAGES
    for n, p in enumerate(doc):
        rows = []
        for b in p.get_text('dict', flags=flags)['blocks']:
            for l in b.get('lines', []):
                spans = [s for s in l['spans'] if s['text']]
                if not spans or abs(l['dir'][1]) > .1: continue
                big = max(s['size'] for s in spans); base = [s for s in spans if s['size'] > big * .85]
                mid = sum(s['origin'][1] for s in base) / len(base)
                text, odd = '', False
                for s in spans:
                    t = s['text'].replace('\xa0', ' ')
                    if s['size'] <= big * .85 and t.strip():
                        off = s['origin'][1] - mid
                        table = SUP if off < -big * .12 else SUB if off > big * .06 else None
                        if table and all(ord(c) in table or c == ' ' for c in t): t = t.translate(table)
                        elif table: odd = True
                    text += t
                col = collections.Counter(); [col.update({s['color']: len(s['text'].strip())}) for s in spans]
                c = col.most_common(1)[0][0]; r, g, bl = c >> 16, c >> 8 & 255, c & 255
                y = l['bbox'][1]
                if text.strip(): rows.append((y, l['bbox'][0], text, g > 110 and g > r * 1.5 and g > bl * 1.5, odd, l['bbox'][3]))
        # Pieces of one printed line can come apart: join them left to right. Real spaces are characters in
        # these PDFs, so a gap inside a Hindi word ("स्थि त", after a wide letter) is only a gap.
        glue = lambda a, b: '' if HI.search(a[-1:]) and HI.search(b[:1]) else ' '
        rows.sort(key=lambda r: (round(r[0]), r[1])); joined = []
        for r in rows:
            q = joined[-1] if joined else None
            if q and abs(((q[0] + q[5]) - (r[0] + r[5])) / 2) < 2.2 and r[1] > q[1]: joined[-1] = (q[0], q[1], q[2] + glue(q[2], r[2]) + r[2], q[3] or r[3], q[4] or r[4], max(q[5], r[5]))
            else: joined.append(r)
        for y, x, t, green, odd, _ in joined:
            t = t.strip()
            if not JUNK.match(t) or re.match(r'^\d+$', t): out.append((n + 1, y, x, t, green, odd))
        for i in pictures[n]:
            x0, y0, x1, y1 = i['bbox']
            if counts[size(i)] > len(doc) * .5 or y1 < 62 or x1 - x0 > 330 or min(x1 - x0, y1 - y0) < 9: continue
            tick = x1 - x0 < 16 and y1 - y0 < 16 and ticks[size(i)] > 20
            if not tick: out.append((n + 1, y0, x0, '\x00IMG', False, False))
    return sorted(out, key=lambda r: (r[0], r[1], r[2]))


def split_languages(lines):
    """English lines, then the Hindi ones. A line of only symbols belongs to whichever came before."""
    en, hi, where = [], [], None
    for t in lines:
        if HI.search(t): where = hi
        elif re.search('[A-Za-z]{2}', t) or where is None: where = en if where is not hi or re.search('[A-Za-z]{3}', t) else hi
        where.append(t)
    return ' '.join(en).strip(), clean_hindi(' '.join(hi)).strip()


def y2025(L, info):
    text = '\n'.join(l[3] for l in L)
    info['code'] = int(re.search(r'Section :.*?\((\d+)\)', text)[1]); info['date'] = re.search(r'Test Date\s*(\d\d/\d\d/\d{4})', text)[1]
    info['time'] = re.search(r'Test Time\s*([\d: APM-]+)', text)[1].strip(); info['subject'] = subject_name(re.search(r'Section :\s*Part I (.*)', text)[1])
    section, q, out, part = '', None, [], None
    for page, y, x, t, green, odd in L:
        if t.startswith('Section :'): section = t.split(':', 1)[1].strip(); part = None; continue
        m = re.match(r'Q\.\s*(\d+)\s*(.*)', t)
        if m:
            # "Q.100" is printed as "Q.10" with its last digit on the next line.
            number = len(out) + 1; tail = '' if m[1] == str(number) else str(number)[2:]
            q = dict(number=number, page=page, section=section, lines=[m[2]] if m[2] else [], options=[[], [], [], []], green=[], why=[], x=x, tail=tail); out.append(q); part = 'q'
            if m[1] not in (str(number), str(number)[:2]): q['why'].append('number out of order')
            if odd: q['why'].append('raised text')
            continue
        if q is None: continue
        if t.startswith('Question ID :'): q['qid'] = t.split(':')[1].strip()
        m = re.match(r'Option (\d) ID :\s*(\d+)', t)
        if m: q.setdefault('ids', {})[m[1]] = m[2]
        if re.match(r'Question Type|Question ID|Option \d ID|Status :|Chosen Option', t): part = None; continue
        if t == '\x00IMG':
            if part is not None: q['why'].append('picture')
            continue
        if part is None: continue
        if q['tail'] and x < q['x'] + 12 and (d := re.match(q['tail'] + r'(?:\s+(.*))?$', t)): q['tail'] = ''; t = d[1] or ''
        # Statements inside a question are lettered too: the options are the letters after "Ans".
        if part == 'q' and re.match(r'Ans\b', t): q['ans'] = True; t = t[3:].strip()
        m = re.match(r'([A-D])\.(?:\s+(.*))?$', t)
        if m and (part == 'q' and q.get('ans') and m[1] == 'A' or part != 'q' and ord(m[1]) - 65 == part + 1): part = ord(m[1]) - 65; t = m[2] or ''
        if odd: q['why'].append('raised text')
        if part == 'q':
            if t: q['lines'].append(t)
        else:
            if t: q['options'][part].append(t)
            if green and part not in q['green']: q['green'].append(part)
    for q in out:
        q['answer'] = 'ABCD'[q['green'][0]] if len(q['green']) == 1 else None
        if q['tail']: q['why'].append('number not found')
        if q['answer']: q['right'] = q.get('ids', {}).get(str(q['green'][0] + 1))
    return out


def y2023(L, info):
    text = '\n'.join(l[3] for l in L)
    head = re.search(r'(Uchcha )?Madhyamic (.*?)\s*\[SHIFT\s*-\s*(\d+)\]', text)
    if head: info['paper'] = 2 if head[1] else 1; info['subject'] = subject_name(head[2])
    else: info['paper'] = 2; info['subject'] = subject_name(re.search(r'STET ([A-Z][A-Za-z ]+)', text)[1])  # the Commerce paper of May 2023
    info['date'] = re.search(r'Date\s*:\s*(\d\d/\d\d/\d{4})', text)[1]; info['time'] = (re.search(r'Time\s*: ([\d: APM-]+)', text) or ['', ''])[1].strip()
    q, out, part, ids, section = None, [], None, {}, 'Subject'
    for page, y, x, t, green, odd in L:
        m = re.match(r'Question (\d+)\s*(?:Question Id\s*:\s*(\d+))?$', t)
        if m: q = dict(number=int(m[1]), qid=m[2], x=x, page=page, section=section, lines=[], options=[[], [], [], []], why=[], ids=[None] * 4, answer=None); out.append(q); part = 'q'; continue
        if re.fullmatch(r'(Subject|Art of Teaching|Teaching|Pedagogy|Other|General)[A-Za-z &]{0,40}(Question|Skills?|Questions)', t) and part in (None, 'end'): section = t; continue
        if q is None: continue
        if t == '\x00IMG': q['why'].append('picture'); continue
        m = re.match(r'Question Id\s*:\s*(\d+)', t)
        if m: q['qid'] = m[1]; continue
        if q['qid'] and 'Right Option' not in t and (m := re.search(r'(?:^|\s)' + q['qid'] + r'00([1-4])$', t)): q['ids'][int(m[1]) - 1] = m[0].strip(); t = t[:m.start()].strip()
        if re.fullmatch(r'[-−]?\d{1,2}', t) and x > q['x'] + 40 and part in ('q', 0, 1, 2, 3): odd = True
        if odd: q['why'].append('raised text')
        m = re.search(r'Right Option Id\s*:\s*(\d+)', t)
        if m: q['right'] = m[1]; part = 'end'; continue
        if t.startswith('Right Answer'): part = 'r'; continue
        if re.match(r'Answer\s*:|Option Id$', t): continue
        m = re.match(r'\(([A-D])\)\s*(.*)', t)
        if m and part in ('q', 0, 1, 2) and (part == 'q') == (m[1] == 'A'): part = ord(m[1]) - 65; t = m[2]
        if part in (0, 1, 2, 3):
            if t: q['options'][part].append(t)
        elif part == 'q': q['lines'].append(t)
    for q in out:
        if q.get('right') and q['right'] in q['ids']: q['answer'] = 'ABCD'[q['ids'].index(q['right'])]
        elif q.get('right') and q['qid'] and q['right'].startswith(q['qid'] + '00'): q['answer'] = 'ABCD'[int(q['right'][-1]) - 1]
    return out


def y2026(L, info):
    text = '\n'.join(l[3] for l in L)
    m = re.search(r'Subject Name:?\s*\n?(.*?)\s*P\s?-?([12])\b', text); info['subject'] = subject_name(m[1]); info['paper'] = int(m[2])
    d = re.search(r'(\d\d)-(\d\d)-(\d{4}) (\d\d:\d\d)', text); info['date'] = f'{d[1]}/{d[2]}/{d[3]}'; info['time'] = d[4]
    q, out, part = None, [], None
    for page, y, x, t, green, odd in L:
        m = re.match(r'Question No\. (\d+)\s*(.*)', t)
        if m: q = dict(number=int(m[1]), page=page, section='', lines=[m[2]] if m[2] else [], options=[[], [], [], []], why=[], answer=None); out.append(q); part = 'q'; continue
        if q is None: continue
        if t == '\x00IMG': q['why'].append('picture'); continue
        if part == 'q' and 'qid' not in q:
            m = re.match(r'(STET[ _]?2?6?[ _].*?\d+)(?:\s{1,}(.*))?$', t)
            if m and x < 190: q['qid'] = m[1]; t = m[2] or ''
        m = re.match(r'Option ([1-4])\b\s*(.*)', t)
        if m and x < 190 and part not in ('s', 'c'): part = int(m[1]) - 1; t = m[2]
        if t.startswith('Selected Answer'): part = 's'; continue
        m = re.match(r'Correct Answer\s*(.*)', t)
        if m: part = 'c'; t = m[1]
        if part == 'c':
            m = re.match(r'Option ([1-4])\b', t)
            if m: q['answer'] = 'ABCD'[int(m[1]) - 1]; part = None
            continue
        if odd: q['why'].append('raised text')
        if part == 'q' and t: q['lines'].append(t)
        elif part in (0, 1, 2, 3) and t: q['options'][part].append(t)
    return out


def y2024(L, info):
    text = '\n'.join(l[3] for l in L)
    info['paper'] = int(re.search(r'Paper - ([12])', text)[1]); info['subject'] = subject_name(re.search(r'Subject & Subject Code\s*(.*)', text)[1])
    info['date'] = re.search(r'Date of Examination\s*(\S+)', text)[1].replace('-', '/'); info['time'] = re.search(r'Batch Start Time\s*(.*)', text)[1]
    q, out, part = None, [], None
    for page, y, x, t, green, odd in L:
        m = re.match(r'QID\s*:\s*(\d+)\s*-?\s*(.*)', t)
        if m: q = dict(number=len(out) + 1, qid=m[1], page=page, section='', lines=[m[2]] if m[2] else [], options=[[], [], [], []], why=[], answer=None); out.append(q); part = 'q'; continue
        if q is None: continue
        if t == '\x00IMG': q['why'].append('picture'); continue
        if t.startswith('Options:'): part = 'o'; continue
        m = re.match(r'Correct Answer:\s*([1-4])\s*\)', t)
        if m: q['answer'] = 'ABCD'[int(m[1]) - 1]; part = None; continue
        m = re.match(r'([1-4])\s*\)\s*(.*)', t)
        if m and part in ('o', 0, 1, 2) and int(m[1]) - 1 == (0 if part == 'o' else part + 1): part = int(m[1]) - 1; t = m[2]
        if part is None: continue
        if odd: q['why'].append('raised text')
        if part == 'q' and t: q['lines'].append(t)
        elif part in (0, 1, 2, 3) and t: q['options'][part].append(t)
    return out


def read(f):
    try: return read_file(f)
    except Exception as e: return dict(file=os.path.basename(f), error=repr(e))


def read_file(f):
    pymupdf.TOOLS.mupdf_display_errors(False)
    try: doc = pymupdf.open(f)
    except Exception: return None
    text = '\n'.join(p.get_text() for p in doc)
    info = dict(file=os.path.basename(f), sha256=hashlib.sha256(open(f, 'rb').read()).hexdigest())
    kind = y2025 if 'Question ID :' in text else y2023 if 'Right Option Id' in text else y2026 if 'STET) – 2026' in text else y2024 if re.search(r'QID\s*:\s*\d+', text) and 'Correct Answer:' in text else None
    if not kind: return None
    raw = kind(lines_of(doc), info); info['year'] = int(info['date'][-4:]); info.setdefault('paper', 2 if info.get('code', 0) > 200 else 1)
    items = []
    for q in raw:
        why = sorted(set(q['why']))
        parts = [split_languages(p) for p in [q['lines']] + q['options']]
        en = [p[0] for p in parts]; hi = [p[1] for p in parts]
        # English where the whole question is in English; else the language it was asked in.
        ask = en if all(en) and not any(hi) or all(en) and all(h or e for e, h in parts) and len(en[0]) > 10 else None
        lang = 'en'
        if ask is None:
            ask = [clean_hindi(' '.join(p)).strip() for p in [q['lines']] + q['options']]; lang = 'hi'
        ask = [re.sub(r'^(.{2,}) \1$', r'\1', re.sub(r'\s+', ' ', a).strip()) for a in ask]
        item = dict(number=q['number'], qid=q.get('qid'), page=q['page'], section=q['section'], text=re.sub(r'\s+', ' ', ask[0]), options=[re.sub(r'\s+', ' ', o) for o in ask[1:]], answer=q['answer'], right=q.get('right'), lang=lang, why=why)
        if any(hi) and lang == 'en': item['hindi'] = dict(text=hi[0], options=hi[1:])
        body = [item['text']] + item['options']
        if q['answer'] is None: why.append('no answer')
        if not all(b.strip() for b in body): why.append('empty part')
        elif len(set(b.lower() for b in body[1:])) < 4: why.append('same option twice')
        if any(broken_hindi(b) for b in body): why.append('broken Hindi')
        # A percentage or long decimal the board's own spreadsheet rewrote ("10%" as "0.1", "4.6" as "4.5999999999999996").
        if any(re.search(r'\d\.\d{10,}|\d[Ee]-\d|\bAns [A-D]\.', b) for b in body) or (re.search('%|per ?cent|rate|प्रतिशत|दर', body[0], re.I) and any(re.fullmatch(r'0\.\d+', o) for o in body[1:])): why.append('damaged')
        # In 2023 a power is printed as a small digit on a line of its own, and lands beside the wrong word.
        if info['year'] == 2023 and (re.match(r'\d{1,2} \D', body[0]) or re.search(r'\D\s\d{1,2}$', body[0]) or any(re.search(r'[^\W\d_)][ )]+[-−–]?\d{1,2}$', o) for o in body[1:]) or any('£' in b for b in body)): why.append('raised text')
        if any(re.search('[\ufffd\ue000-\uf8ff]|\\(cid', b) for b in body): why.append('lost characters')
        items.append(item)
    return dict(info, questions=items)


PARTS = [(100, None), (130, 'Art of Teaching'), (150, 'Other Skills')]


def merge(files):
    """One record per question, from every copy of a paper. A question whose copies disagree on the answer is left out."""
    papers = collections.defaultdict(list)
    for g in files:
        hindi = [q for q in g['questions'] if q['lang'] == 'hi']
        # Some 2023 copies lost letters all through, so what still looks right in them can't be trusted either.
        g['lossy'] = len(hindi) > 9 and sum('broken Hindi' in q['why'] for q in hindi) > len(hindi) * .08
        papers[(g['year'], g['paper'], g['subject'], g['date'], g['time'])].append(g)
    out, left = [], collections.Counter()
    for (year, paper, subject, date, time), copies in sorted(papers.items()):
        ids = collections.defaultdict(list)
        for g in copies:
            for q in g['questions']: ids[q['qid']].append((g, q))
        for qid, found in ids.items():
            good = [(g, q) for g, q in found if not q['why'] and not g['lossy']]
            if not good: left[(found[0][1]['why'] or ['letters lost in the PDF'])[0]] += 1; continue
            rights = {q['right'] for _, q in found if q.get('right')} if year in (2023, 2025) else set()
            words = {re.sub(r'\W+', '', q['options'][ord(q['answer']) - 65]).lower() for g, q in good if q['lang'] == 'en'}
            if len(rights) > 1 or (year in (2024, 2026) and len(words) > 1): left['copies give different answers'] += 1; continue
            en = next(((g, q) for g, q in good if q['lang'] == 'en'), None); g, q = en or good[0]
            hi = next((dict(text=x['text'], options=x['options']) for _, x in good if x['lang'] == 'hi'), None) if en else None
            part = next(name for top, name in PARTS if q['number'] <= top)
            out.append(dict(year=year, paper=paper, subject=part or subject, booklet=subject, date=date, time=time, number=q['number'], qid=qid, text=q['text'], options=q['options'], answer=q['answer'], lang=q['lang'],
                            **({'hindi': q.get('hindi') or hi} if q.get('hindi') or hi else {}), file=g['file'], sha256=g['sha256'], page=q['page'], copies=len(found)))
    return out, left


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    with ProcessPoolExecutor(2) as ex: got = [g for g in ex.map(read, sorted(f for f in glob.glob(sys.argv[1] + '/*.pdf') if len(sys.argv) < 4 or sys.argv[3] in f)) if g]
    merged, left = merge([g for g in got if 'questions' in g])
    json.dump(got, open(sys.argv[2].replace('.json', '-files.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    json.dump(merged, open(sys.argv[2], 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    for g in got:
        if 'error' in g: print('NOT READ', g); continue
        c = collections.Counter(w for q in g['questions'] for w in q['why']); ok = sum(not q['why'] for q in g['questions'])
        print(g['year'], g['paper'], g['subject'], g['date'], g['time'], '|', len(g['questions']), 'read', ok, 'usable', dict(collections.Counter(q['lang'] for q in g['questions'] if not q['why'])), dict(c), dict(collections.Counter(q['answer'] for q in g['questions'])), g['file'][:60])
    print(len(merged), 'questions,', 'left out:', dict(left))
