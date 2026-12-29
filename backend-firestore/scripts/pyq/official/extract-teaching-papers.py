"""
Reads official CTET and BPSC TRE booklets and their final answer keys.

The PDFs carry a real text layer, so no model reads or answers anything here.
Words are placed by page coordinates; an answer comes only from the examining
body's own final key, for the booklet's own series. Whatever cannot be read
with certainty (figures, stacked maths, odd fonts, passages, deleted or
multi-answer questions) is dropped and counted, never repaired.

    python extract-teaching-papers.py [out/teaching-neet]
"""
import collections, json, os, re, sys
import pymupdf

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'out', 'teaching-neet')
SUP = str.maketrans('0123456789+-−–=()niabx', '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁻⁻⁼⁽⁾ⁿⁱᵃᵇˣ')
SUB = str.maketrans('0123456789+-−–=()aexn', '₀₁₂₃₄₅₆₇₈₉₊₋₋₋₌₍₎ₐₑₓₙ')
OK_CHARS = re.compile(r"^[A-Za-z0-9\s.,;:?!'\"()\[\]/%&*+=<>_°²³·×÷±−–—‘’“”₹√∆π…⁰¹⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱᵃᵇˣ₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑₓₙéèàαβγδθλμσωΩ→-]*$")
LEGACY = re.compile(r'H\$|\{[a-zA-Z]|_[|§]|[a-zA-Z]\||Ho\$|mÝ|ü&')
RUPEE_FONTS = ('GS-Gitu', 'Rupee')


def spans_of(page):
    out = []
    for b in page.get_text('dict')['blocks']:
        for l in b.get('lines', []):
            if abs(l['dir'][0] - 1) > 0.01:
                continue
            for s in l['spans']:
                t = s['text'].replace('\t', ' ').replace('\xa0', ' ').replace('\xad', '-')
                if not t.strip():
                    continue
                if any(f in s['font'] for f in RUPEE_FONTS):
                    t = re.sub(r'[R`]', '₹', t)
                out.append(dict(x=s['origin'][0], y=s['origin'][1], x1=s['bbox'][2], size=s['size'], font=s['font'], t=t))
    return out


def graphics_of(page):
    """Boxes of anything drawn that could be a figure or a fraction bar."""
    boxes = []
    for i in page.get_image_info():
        r = pymupdf.Rect(i['bbox'])
        if 12 < r.width < 45 and abs(r.width - r.height) < 3:
            continue  # the booklet's own QR marks
        if r.height > page.rect.height * .5:
            continue  # rule between the two languages
        boxes.append(r)
    for d in page.get_drawings():
        r = d['rect']
        if r.height > page.rect.height * .5 or r.width > page.rect.width * .55:
            continue  # column and page rules
        boxes.append(r)
    return boxes


def underlines_word(b, spans):
    """A thin rule just under plain letters is emphasis ('NOT'), not a fraction bar."""
    if b.height > 1.6 or b.width < 8:
        return False
    over = [s for s in spans if 0 <= b.y0 - s['y'] < 4.5 and s['x'] < b.x1 - 1 and s['x1'] > b.x0 + 1]
    text = ''.join(s['t'] for s in over)
    return bool(re.match(r"^[A-Za-z][A-Za-z ,.?'’-]+$", text.strip())) and min(s['x'] for s in over) <= b.x0 + 3


def lines_of(spans):
    """Visual lines of one column. Raised or lowered small print becomes unicode;
    anything stacked closer than a text line is marked unsafe."""
    if not spans:
        return []
    main = collections.Counter(round(s['size']) for s in spans for _ in s['t']).most_common(1)[0][0]
    big = [s for s in spans if s['size'] >= main * .82]
    small = [s for s in spans if s['size'] < main * .82]
    rows = []
    for s in sorted(big, key=lambda s: (s['y'], s['x'])):
        if rows and abs(s['y'] - rows[-1]['y']) <= 1.6:
            rows[-1]['s'].append(s)
        else:
            rows.append(dict(y=s['y'], s=[s], bad=''))
    for a, b in zip(rows, rows[1:]):
        if b['y'] - a['y'] < main * .85:
            a['bad'] = b['bad'] = 'stacked'
    for s in small:
        near = min(rows, key=lambda r: abs(r['y'] - s['y'] - (2 if s['y'] < r['y'] else -2)), default=None)
        if near is None or abs(near['y'] - s['y']) > main * .75:
            if near is not None:
                near['bad'] = 'loose small print'
            continue
        t = s['t'].strip()
        if re.match(r'^(st|nd|rd|th)$', t):
            near['s'].append(dict(s, t=t, small=True))
            continue
        conv = t.translate(SUP if s['y'] < near['y'] - .5 else SUB)
        if abs(s['y'] - near['y']) <= .5:
            conv = t
        elif any(c in t and c == k for c, k in zip(t, conv)):
            near['bad'] = 'unmappable index'
        near['s'].append(dict(s, t=conv, small=True))
    out = []
    for r in rows:
        ss = sorted(r['s'], key=lambda s: s['x'])
        text, last = '', None
        for s in ss:
            gap = last is not None and s['x'] - last > (.7 if not s.get('small') else 4)
            if s.get('small') and not gap:
                text = text.rstrip()
            if text and gap and not text.endswith(' ') and not s['t'].startswith(' '):
                text += ' '
            text += s['t']
            last = s['x1'] if not s['t'].endswith(' ') else s['x1'] - 0
        out.append(dict(y=r['y'], x=ss[0]['x'], text=re.sub(r'\s+', ' ', text).strip(), bad=r['bad'], x1=max(s['x1'] for s in ss)))
    return out


FOOT = re.compile(r'/M\s?[–-]\s?20\d\d|P\.\s?T\.\s?O|^\d{1,3}$|^P-I|ROUGH WORK|/S-?\d')
HEAD = re.compile(r'^(P-II?\b.*|[A-Z] ?\(\d+\).*|\(\d+\))$')
QN = re.compile(r'^((?:[HGPE]\s?[-–]\s?)?\d{1,3})\s*\.(?!\d)\s*(.*)$')


def num(t):
    return int(re.search(r'\d+', t).group(0))


def qid(t):
    m = re.match(r'([HGPE])', t)
    return (m.group(1) + '-' if m else '') + str(num(t))


def parse_column(lines, letters, page_no, col, boxes, residue):
    """One column of one page. A question never runs across columns in these booklets
    unless its options are missing, and then it is dropped as incomplete."""
    qs, q = [], None
    opt = re.compile(r'\(\s*([' + letters + r'])\s*\)\s*')
    margins = [l['x'] for l in lines if QN.match(l['text'])]
    margin = min(margins) if margins else None
    for l in lines:
        m = QN.match(l['text'])
        if m and margin is not None and l['x'] - margin < 9 and not (q and num(m.group(1)) <= q['n']):
            q = dict(n=num(m.group(1)), id=qid(m.group(1)), page=page_no, col=col, y0=l['y'], y1=l['y'], stem=[], opts=[], bad=set(), tx=None)
            qs.append(q)
            text = m.group(2)
        else:
            text = l['text']
            if q is None or (len(q['opts']) == len(letters) and l['x'] < q['ox'] + 12 and not opt.match(text)):
                residue.append((page_no, col, l['y'], text))
                q = None
                continue
        q['y1'] = l['y']
        if l['bad']:
            q['bad'].add(l['bad'])
        parts = list(opt.finditer(text))
        want = len(q['opts'])
        starts = []
        for p in parts:
            if want + len(starts) < len(letters) and p.group(1) == letters[want + len(starts)] and (p.start() == 0 or starts):
                starts.append(p)
        if starts:
            if want == 0:
                q['ox'] = l['x']
            for i, p in enumerate(starts):
                q['opts'].append([text[p.end():starts[i + 1].start() if i + 1 < len(starts) else None].strip()])
        elif q['opts']:
            q['opts'][-1].append(text)
        else:
            q['stem'].append(text)
    xs = [l['x'] for l in lines] or [0]
    x0, x1 = min(xs) - 3, max([l['x1'] for l in lines] or [0]) + 3
    for q in qs:
        for b in boxes:
            if b.y1 > q['y0'] - 9 and b.y0 < q['y1'] + 5 and b.x1 > x0 and b.x0 < x1:
                q['bad'].add('figure or rule')
    return qs


VOCAB = collections.Counter()


def join(parts):
    out = ''
    for p in parts:
        p = p.strip()
        if not p:
            continue
        if re.search(r'[A-Za-z]-$', out) and re.match(r'[a-z]', p):
            a, b = re.search(r'([A-Za-z]+)-$', out).group(1), re.match(r'[a-z]+', p).group(0)
            whole, dashed = (a + b).lower(), (a + '-' + b).lower()
            split = not VOCAB[dashed] and (VOCAB[whole] or VOCAB[a.lower()] < 2 or VOCAB[b] < 2)
            out = (out[:-1] if split else out) + p
        else:
            out += (' ' if out else '') + p
    out = re.sub(r'\s+([,.;:?!)])', r'\1', out)
    return re.sub(r'\s+', ' ', out).strip()


def extract(path, letters, left_only, widest=999):
    doc, allq, residue = pymupdf.open(path), [], []
    for pn, page in enumerate(doc):
        if pn < 2:
            continue
        sp = [s for s in spans_of(page)]
        h, w = page.rect.height, page.rect.width
        sp = [s for s in sp if s['y'] < h * .945 or h < 700 and s['y'] < h - 3]
        boxes = graphics_of(page)
        for col in (0,) if left_only else (0, 1):
            part = [s for s in sp if (s['x'] >= w / 2 - 2) == bool(col)]
            ls = [l for l in lines_of(part) if not (re.search(r'ROUGH\s+WORK', l['text']) or l['y'] > h * .86 and FOOT.search(l['text']) or HEAD.match(l['text']))]
            for l in ls:
                if not LEGACY.search(l['text']):
                    VOCAB.update(re.findall(r'[a-z]+(?:-[a-z]+)*(?![a-z-])', l['text'].lower()))
            mine = [b for b in boxes if (b.x1 > w / 2 if col else b.x0 < w / 2) and not underlines_word(b, part)]
            allq += parse_column(ls, letters, pn, col, mine, residue)
    shared = shared_ranges(residue)
    for q in allq:
        if any(a <= q['n'] <= z and z - a < widest for a, z in shared):
            q['bad'].add('needs shared directions or passage')
    return allq, residue


def shared_ranges(residue):
    """Question ranges that lean on printed directions, data or a passage outside the question."""
    out, cols = [], collections.OrderedDict()
    for pn, col, y, text in residue:
        if not LEGACY.search(text):
            cols.setdefault(pn, []).append(text)
    for pn, lines in cols.items():
        t = re.sub(r'\s+', ' ', ' '.join(lines))
        found = [(int(a), int(b)) for a, b in re.findall(
            r'(?i)Q(?:uestions?)?\.?\s*(?:Nos?\.?)?\s*(\d{1,3})\s*(?:to|and|[-–—])\s*(?:Question\s*No\.?\s*)?(\d{1,3})', t)]
        out += [(a, b) for a, b in found if a <= b]
        if not found and re.search(r'(?i)passages? (given|below)|questions that follow|each of the passages', t):
            out.append((71, 150))
    return out



def finish(q, letters):
    q['text'] = join(q['stem'])
    q['options'] = [join(o) for o in q['opts']]
    whole = ' '.join([q['text']] + q['options'])
    if len(q['options']) != len(letters) or not all(q['options']):
        q['bad'].add('options incomplete')
    if not OK_CHARS.match(whole):
        q['bad'].add('odd characters')
    if len(q['text']) < 12:
        q['bad'].add('stem too short')
    if len(set(o.lower() for o in q['options'])) != len(q['options']):
        q['bad'].add('repeated options')
    if re.search(r'\b(author|narrator|writer of the|figure|diagram|graph (shown|given)|given (map|table)|passage|underlined|poem|extract given|table (below|given)|following table)\b', whole, re.I):
        q['bad'].add('needs figure, table or passage')
    if re.search(r'\b(List|Column)[\s—–-]*(I|A|1)\b', whole):
        q['bad'].add('matching table')
    return q


def words(page):
    return [(w[0], w[1], w[2], w[4]) for w in page.get_text('words')]


def ctet_key(path):
    """CTET keys are line-printed: a 'Set :- X PAPER-..' heading, then four pairs a row."""
    out, cur = {}, None
    for page in pymupdf.open(path):
        t = re.sub(r'\s+', ' ', page.get_text())
        m = re.search(r'Set :- (\w) (PAPER-.*?) ?-{5}', t)
        if not m:
            raise ValueError(f'{path}: key page {page.number + 1} has no heading')
        cur = (m.group(1), m.group(2).strip())
        # One table per page. Two tables under one name would overwrite each other's answers.
        if cur in out:
            raise ValueError(f'{path}: heading {cur} appears twice')
        for n, a in re.findall(r'\|\s*(\d{1,3})\s+([^|]*?)\s*(?=\|)', t):
            out.setdefault(cur, {})[int(n)] = re.sub(r'\s+', '', a)
    return out


# ── Matching booklets to keys ────────────────────────────────────────────────

def norm_subject(s):
    s = re.sub(r'(?i)^.*general studies( and)?\s*', '', s.replace('&', 'and')) or 'general studies'
    s = re.sub(r'[^a-z]+', ' ', s.lower()).strip()
    s = re.sub(r'^language hindi (and )?english$', 'language', s)
    return {'mathematics and science': 'maths-science', 'language': 'language', '': 'general studies'}.get(s, s)


def tre_booklets(receipts):
    for r in receipts:
        if not r['file'].startswith('tre/papers/'):
            continue
        stage = re.search(r'TRE (\d\.\d)', r['label']).group(1)
        cls = re.search(r'Class ([\d-]+)', r['label']).group(1)
        yield dict(r, stage=stage, cls=cls, subject=norm_subject(r['label'].split('|')[-1].strip()))


DATES = {'08.12.2023': '09-10', '09.12.2023': '06-08', '10.12.2023': '06-08', '14.12.2023': '01-05', '15.12.2023': '11-12'}
TRE3 = {'2024-09-15': '01-05', '2024-09-19': '06-08', '2024-09-22': '06-08', '2024-10-03': '09-10', '2024-10-17': '11-12', '2024-10-21': '06-10'}


def tre_keys(receipts):
    """{(stage, class, subject): receipt} for final keys only. Re-exam, headmaster,
    provisional and result files are left out."""
    out = {}
    for r in receipts:
        if not r['file'].startswith('tre/keys/'):
            continue
        t = re.sub(r'\s+', ' ', ' '.join(p.get_text() for p in pymupdf.open(os.path.join(ROOT, r['file']))))
        rel, subject = r['label'][:10], norm_subject(r['label'].split('|')[-1].strip())
        if rel == '2023-10-15' and re.search(r'FINAL ANSWER KEY', t):
            p = re.search(r'Paper-([34])', t)
            if not p or '26.08.2023' not in t:
                continue
            k = ('1.0', '09-10' if p.group(1) == '3' else '11-12', subject)
        elif rel.startswith('2023-12') and re.search(r'FINAL ANSWER KEY', t) and not re.search('PROVISIONAL', t):
            d = re.search(r'Examination Date : (\d\d\.\d\d\.\d{4})', t)
            if not d or d.group(1) not in DATES:
                continue
            k = ('2.0', DATES[d.group(1)], subject)
        elif rel in TRE3 and len(t) > 1000:
            k = ('3.0', TRE3[rel], subject)
        else:
            continue
        assert k not in out, (k, r['file'], out[k]['file'])
        out[k] = r
    return out


def first_series_key(path, series):
    """{number: raw answer} for one series, from whichever of the four layouts BPSC used."""
    doc, key, clash = pymupdf.open(path), {}, set()
    pages = [re.sub(r'\s+', ' ', p.get_text()) for p in doc]
    per_page = [re.search(r'\bSET\s*[-–]?\s*([A-L])\b', t, re.I) for t in pages]
    letters = [set(x.upper() for x in re.findall(r'\bSET\s*[-–]?\s*([A-L])\b', t, re.I)) for t in pages]
    one_number = any(re.search(r'Question No\.?\s*Set\s*-?\s*I\s+Set\s*-?\s*J', t, re.I) for t in pages)
    paged = not one_number and max(map(len, letters)) == 1 and len(set().union(*letters)) > 1
    cur = None
    for pn, page in enumerate(doc):
        if paged:
            if letters[pn]:
                cur = next(iter(letters[pn]))
            if cur != series:
                continue
        rows = collections.defaultdict(list)
        for x, y, x1, t in words(page):
            k = next((r for r in rows if abs(r - y) < 4), y)
            rows[k].append((x, x1, t))
        got = []
        for y, r in rows.items():
            r.sort()
            for i, (x, _, t) in enumerate(r[:-1]):
                if re.match(r'^([HGPE]-?)?\d{1,3}\.?$', t):
                    a = r[i + 1][2].strip(',').upper()
                    more = [w[2] for w in r[i + 2:i + 5]]
                    if not one_number and more and re.match(r'^(,|/|&|OR|AND|[A-E],?$)', more[0], re.I):
                        a += '+'
                    if r[i + 1][2].endswith(','):
                        a += '+'
                    if re.match(r'^([A-E]\+*|DELETED?|[A-E][,/&].*)$', a):
                        got.append((x, y, qid(t), a))
        if not got:
            continue
        multi = not paged and (one_number or len(set().union(*letters) | set(re.findall(r'Series-([A-L])', pages[0]))) > 1)
        if multi:
            left = min(g[0] for g in got)
            got = [g for g in got if g[0] < left + 22]
        if multi:
            got.sort(key=lambda g: g[1])
        for _, _, n, a in got:
            # Language papers reuse H- and E- before the numbered part begins.
            if n[0].isalpha() and '40' not in key and '31' not in key and not any(g[2] in ('31', '40') for g in got):
                continue
            if n[0].isalpha() and multi and '70' not in key and series in 'EI':
                continue
            if key.get(n, a) != a:
                clash.add(n)
            key[n] = a
    for n in clash:
        key[n] = '?'
    return key


# ── Putting it together ──────────────────────────────────────────────────────

SOCIAL = {'H': 'history', 'G': 'geography', 'E': 'economics', 'P': 'political science'}


def in_english(text):
    """The Hindi printing uses fonts whose letters come out as symbols such as $, { and |."""
    return not LEGACY.search(text) and not re.search(r'[$@{}|\\]', text) and bool(
        re.search(r'\b(the|of|is|are|was|which|what|who|in|an?|to|for|by|and)\b', text, re.I))


def tre_records(receipts, stats):
    keys = tre_keys(receipts)
    for b in tre_booklets(receipts):
        k = keys[(b['stage'], b['cls'], b['subject'])]
        series = 'A' if b['stage'] != '3.0' else 'I' if b['cls'].startswith('06') else 'E'
        key = first_series_key(os.path.join(ROOT, k['file']), series)
        qs, _ = extract(os.path.join(ROOT, b['file']), 'ABCDE', False)
        gs = range(1, 41) if b['stage'] == '1.0' else range(31, 151) if b['cls'] == '01-05' else range(31, 71)
        first = 1 if b['stage'] == '1.0' else 31
        numbered = False
        for q in qs:
            if q['id'][0].isdigit() and q['n'] >= 40:
                numbered = True
            if q['id'][0].isdigit() and q['n'] < first or q['id'][0].isalpha() and not numbered:
                continue  # the qualifying language part
            yield b, k, key, q, series, (SOCIAL[q['id'][0]] if q['id'][0].isalpha() else 'general studies' if q['n'] in gs else b['subject'])


CTET = [('dec2019_p1', 'December 2019', 2019, 1, 'A'), ('dec2019_p2', 'December 2019', 2019, 2, 'E'),
        ('jan2021_p1', 'January 2021', 2021, 1, 'I'), ('jan2021_p2', 'January 2021', 2021, 2, 'M')]
# jul2019_p1_paper is left out: the file on the CTET site is booklet MVD18 code I,
# and the July 2019 key has no code I.


def ctet_records(receipts):
    by = {r['file']: r for r in receipts}
    for name, session, year, paper, series in CTET:
        p, k = by[f'ctet/{name}_paper.pdf'], by[f'ctet/{name}_key.pdf']
        sets = {h[1]: v for h, v in ctet_key(os.path.join(ROOT, k['file'])).items() if h[0] == series}
        qs, _ = extract(os.path.join(ROOT, p['file']), '1234', True, 29)  # a wider range is a whole section, not a passage
        block, prev = 0, 0
        for q in qs:
            if q['n'] < prev - 20:
                block += 1
            prev = q['n']
            if paper == 1:
                if block or q['n'] > 90:
                    break
                subject = 'child development' if q['n'] <= 30 else 'mathematics' if q['n'] <= 60 else 'environmental studies'
                key = sets.get('PAPER-I MAIN', {})
            else:
                if q['n'] > 90 or block > 1:
                    break
                subject = 'child development' if q['n'] <= 30 else ('mathematics' if q['n'] <= 60 else 'science') if block == 0 else 'social studies'
                name_ = [h for h in sets if ('SO' in h if block else 'SO' not in h) and not re.search(r'\d\d-', h)]
                key = sets[name_[0]] if len(name_) == 1 else {}
            yield dict(p, session=session, year=year, paper=paper), k, {str(a): v for a, v in key.items()}, q, series, subject


def main():
    receipts = json.load(open(os.path.join(ROOT, 'receipts.json'), encoding='utf-8'))
    raw = []
    for b, k, key, q, series, subject in tre_records(receipts, None):
        raw.append(('BPSC_TRE', b, k, key, q, series, subject))
    for b, k, key, q, series, subject in ctet_records(receipts):
        raw.append(('CTET', b, k, key, q, series, subject))
    out, drop = [], collections.Counter()
    for exam, b, k, key, q, series, subject in raw:
        letters = 'ABCDE' if exam == 'BPSC_TRE' else '1234'
        finish(q, letters)
        whole = ' '.join([q['text']] + q['options'])
        if not in_english(whole):
            continue  # the Hindi printing of the same question
        a = key.get(q['id'])
        ok = r'^[A-E]$' if exam == 'BPSC_TRE' else r'^[1-4]$'
        if a is None:
            q['bad'].add('no answer in key')
        elif not re.match(ok, a):
            q['bad'].add('deleted or several answers')
        if q['bad']:
            drop[(exam, sorted(q['bad'])[0])] += 1
            continue
        out.append(dict(
            exam=exam, stage=b.get('stage'), cls=b.get('cls'), booklet=b.get('subject'), session=b.get('session'),
            year=b.get('year') or {'1.0': 2023, '2.0': 2023, '3.0': 2024}[b['stage']], paper=b.get('paper'), series=series,
            subject=subject, number=q['id'], page=q['page'] + 1, text=q['text'], options=q['options'],
            answer='ABCDE'[letters.index(a)],
            paperUrl=b['url'], paperSha256=b['sha256'], keyUrl=k['url'], keySha256=k['sha256'], retrievedAt=b['retrievedAt']))
    json.dump(out, open(os.path.join(ROOT, 'extracted.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

    seen, agree, differ = {}, 0, []
    for o in out:
        t = re.sub(r'\W+', '', o['text'].lower()) + '|' + '|'.join(re.sub(r'\W+', '', x.lower()) for x in o['options'])
        if t in seen:
            if seen[t]['answer'] == o['answer']:
                agree += 1
            else:
                differ.append((seen[t], o))
        else:
            seen[t] = o
    print('usable', len(out), 'unique', len(seen), '| same question in two booklets: keys agree', agree, 'differ', len(differ))
    for a, b in differ[:12]:
        print('  DIFF', a['stage'], a['cls'], a['booklet'], a['number'], a['answer'], '|', b['stage'], b['cls'], b['booklet'], b['number'], b['answer'], a['text'][:70])
    for e in ('CTET', 'BPSC_TRE'):
        rows = [o for o in out if o['exam'] == e]
        print(e, len(rows), dict(collections.Counter(o['answer'] for o in rows)))
        print('   dropped', {k[1]: v for k, v in drop.items() if k[0] == e})
        print('   ', dict(collections.Counter((o['stage'], o['cls'], o['booklet']) if e == 'BPSC_TRE' else (o['session'], o['paper'], o['subject']) for o in rows)))


if __name__ == '__main__':
    main()
