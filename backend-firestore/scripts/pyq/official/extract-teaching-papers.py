"""
Reads official CTET and BPSC TRE booklets and their final answer keys.

The PDFs carry a real text layer, so no model reads or answers anything here.
Words are placed by page coordinates; an answer comes only from the examining
body's own final key, for the booklet's own series. Whatever cannot be read
with certainty (figures, stacked maths, odd fonts, passages, deleted or
multi-answer questions) is dropped and counted, never repaired.

    python extract-teaching-papers.py [out/teaching-neet]
"""
import collections, functools, json, os, re, sys
import pymupdf

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import shree  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'out', 'teaching-neet')
SUP = str.maketrans('0123456789+-−–=()niabx', '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁻⁻⁼⁽⁾ⁿⁱᵃᵇˣ')
SUB = str.maketrans('0123456789+-−–=()aexn', '₀₁₂₃₄₅₆₇₈₉₊₋₋₋₌₍₎ₐₑₓₙ')
CONTEXT_CHARS = re.compile(r'^[A-Za-z0-9\u0900-\u097f\s.,;:?!\'"()\[\]/%&*+=_°×÷−–—‘’“”₹-]*$')
HINDI_CHARS = re.compile(r'^[A-Za-z0-9\u0900-\u097f\s.,;:?!\'"()\[\]/%*+=_°×÷−–—‘’“”₹-]*$')
OK_CHARS = re.compile(r"^[A-Za-z0-9\s.,;:?!'\"()\[\]/%&*+=<>_°²³·×÷±−–—‘’“”₹√∆π…⁰¹⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱᵃᵇˣ₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑₓₙéèàαβγδθλμσωΩ→-]*$")
LEGACY = re.compile(r'H\$|\{[a-zA-Z]|_[|§]|[a-zA-Z]\||Ho\$|mÝ|ü&')
RUPEE_FONTS = ('GS-Gitu', 'Rupee')


# Hindi set in a legacy font is carried through the layout code in private characters, so that no
# Latin rule touches it, and becomes Unicode in finish(). One range per code page.
MAC, WIN = 0xF0000, 0x100000
PRIVATE = re.compile('[\U000F0000-\U0010FFFF]+')
HINDI_CODES = re.compile(r'[$~|{}©¶`]')


def hindi(text):
    text = PRIVATE.sub(lambda m: shree.to_unicode(''.join(chr(ord(c) & 0xFFFF) for c in m.group(0)), ord(m.group(0)[0]) < WIN), text)
    return re.sub(r'\s+([,;?।])', r'\1', text)


def legacy_fonts(page, blocks):
    """Fonts holding Shree-Dev codes on this page. The 2024 PDFs renamed theirs 'CIDFont+F4' and so on."""
    named, seen = set(), collections.defaultdict(str)
    for b in blocks:
        for l in b.get('lines', []):
            for s in l['spans']:
                if re.search(r'SHREE-DEV\d?-070[89]', s['font']):
                    named.add(s['font'])
                elif s['font'].startswith('CIDFont'):
                    seen[s['font']] += s['text'] + ' '
    return named | {f for f, t in seen.items() if len(HINDI_CODES.findall(t)) > len(t) * .05 and re.search(r'H\$|\{[a-zA-Z]', t)
                    and not re.search(r'\b(the|which|of the)\b', t)}


def spans_of(page):
    out = []
    blocks = page.get_text('dict')['blocks']
    legacy = legacy_fonts(page, blocks)
    base = MAC if 'NB-2023' in (page.parent.name or '') else WIN
    for b in blocks:
        for l in b.get('lines', []):
            if abs(l['dir'][0] - 1) > 0.01:
                continue
            for s in l['spans']:
                t = s['text'].replace('\t', ' ')
                if s['font'] not in legacy or base == WIN:
                    t = t.replace('\xa0', ' ').replace('\xad', '-')
                if not t.strip(' '):
                    continue
                if s['font'] in legacy:
                    if s['font'].endswith('SHREE-DEV-0709'):
                        t = t.replace('‘', '†')  # the one letter this companion font draws differently
                    t = ''.join(c if c in ' .' else chr(base + ord(c)) for c in t)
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
    # Hindi pages set their Latin numbers and letters at 11 to the Hindi 13.5 or 15.
    cut = main * (.72 if any(PRIVATE.search(s['t']) for s in spans) else .82)
    big = [s for s in spans if s['size'] >= cut]
    small = [s for s in spans if s['size'] < cut]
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
            both = text and PRIVATE.match(text[-1]) and PRIVATE.match(s['t'])
            gap = last is not None and s['x'] - last > (s['size'] * .18 if both else .7 if not s.get('small') else 4)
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
QN = re.compile(r'^((?:[HGPEh]\s?[-–]\s?)?\d{1,3})\s*\.(?!\d)\s*(.*)$')


def num(t):
    return int(re.search(r'\d+', t).group(0))


def qid(t):
    m = re.match(r'([HGPEh])', t)
    return (m.group(1).upper() + '-' if m else '') + str(num(t))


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


def wide_rows(spans, w):
    """Heights of lines set across both columns, such as a long passage above the questions it belongs to."""
    rows = []
    for s in sorted(spans, key=lambda s: s['y']):
        if rows and abs(s['y'] - rows[-1][0]) <= 1.6:
            rows[-1][1].append(s)
        else:
            rows.append((s['y'], [s]))
    for _, ss in rows:
        ss.sort(key=lambda s: s['x'])
    # "41." opens a question, also when the dot is stored apart. "41 to 65)" inside a sentence does not.
    number = re.compile(r'(?:[HGPEh]\s?[-–]\s?)?\d{1,3}\s*\.')
    first = min([y for y, ss in rows if any(number.match((s['t'] + (n['t'] if n else '')).strip()) and (p is None or s['x'] - p['x1'] > 14 or 0 <= s['x'] - w / 2 < 30)
                                            for p, s, n in zip([None] + ss, ss, ss[1:] + [None]))] or [9999])
    crossing = [y for y, ss in rows if y < first - 3 and any(s['x'] < w / 2 - 20 and s['x1'] > w / 2 + 20 for s in ss)]
    # Some booklets store every word separately, so nothing crosses the middle. Then the words
    # nearest to it start at a different place on each line, while a second column always starts at the same one.
    near = []
    for y, ss in rows:
        if y < first - 3:
            over = [s['x'] for s in ss if s['x'] < w / 2 - 3 and s['x1'] > w / 2 + 3]
            over += [b['x'] for a, b in zip(ss, ss[1:]) if w / 2 - 40 < a['x1'] < w / 2 + 3 and a['x'] < w / 2 - 2 <= b['x'] and b['x'] - a['x1'] < 14]
            near += [(y, round(x)) for x in over[:1]]
    if len(near) >= 3 and collections.Counter(x for _, x in near).most_common(1)[0][1] < max(3, len(near) * .4):
        crossing = sorted(crossing + [y for y, _ in near])
    return [y for y, _ in rows if crossing and crossing[0] <= y <= crossing[-1]]


def extract(path, letters, left_only, widest=999, pages=range(2, 999)):
    doc, allq, residue = pymupdf.open(path), [], []
    for pn, page in enumerate(doc):
        if pn not in pages:
            continue
        sp = [s for s in spans_of(page)]
        h, w = page.rect.height, page.rect.width
        sp = [s for s in sp if s['y'] < h * .945 or h < 700 and s['y'] < h - 3]
        boxes = graphics_of(page)
        wide = [] if left_only else wide_rows(sp, w)
        for col in (0,) if left_only else (0, 1):
            part = [s for s in sp if (s['x'] >= w / 2 - 2 and not any(abs(s['y'] - y) <= 1.6 for y in wide)) == bool(col)]
            ls = [l for l in lines_of(part) if not (re.search(r'ROUGH\s+WORK', l['text']) or l['y'] > h * .86 and FOOT.search(l['text']) or HEAD.match(l['text']))]
            for l in ls:
                if not LEGACY.search(l['text']):
                    VOCAB.update(re.findall(r'[a-z]+(?:-[a-z]+)*(?![a-z-])', l['text'].lower()))
            mine = [b for b in boxes if (b.x1 > w / 2 if col else b.x0 < w / 2) and not underlines_word(b, part)]
            allq += parse_column(ls, letters, pn, col, mine, residue)
    shared = shared_ranges(residue)
    contexts(allq, residue)
    for q in allq:
        if not q.get('context') and any(a <= q['n'] <= z and z - a < widest for a, z in shared):
            q['bad'].add('needs shared directions or passage')
    return allq, residue


RANGE = re.compile(r'(?i)(?:Q(?:uestions?)?\.?\s*(?:Nos?\.?)?|संख्या|सं\s*[.॰]?|प्रश्नों?)\s*[:.]?\s*(?:([HE])\s?[-–]\s?)?(\d{1,3})\s*(?:to|and|से|तथा|एवं|और|[-–—])\s*(?:Question\s*No\.?\s*|प्रश्न\s*)?(?:[HE]\s?[-–]\s?)?(\d{1,3})')
START = re.compile(r'Directions?|Read the|Study the|निर्देश|निम्नलिखित|निम्नांकित|नीचे|अधोलिखित')


# Pieces of a neighbouring question or its options.
SPILL = re.compile(r'(?<!None )of the above|\(A\)\s*[^\s,(/].*\(B\)\s*[^\s,(/]|(?:^|\s)[HE]-\d+\.\s|से अधिक \(E\)')
PASSAGE = re.compile(r'(?i)passage\s*[-–—]*\s*(?:\d|[IVX]+\b)|गद्यांश|पद्यांश|काव्यांश|अनुच्छेद|पंक्तियों')
SEVERAL = re.compile(r'(?i)passages|passage\s*[-–—]*\s*(?:1|I)\b|गद्यांशों|(?:गद्यांश|पद्यांश)\s*[-–—]*\s*(?:1|I)\b')


def once(m):
    """Some headings are made bold by printing them several times. Numbers such as 111 are left alone."""
    return m.group(1) if re.search(r'[\u0900-\u097f)]', m.group(1)) else m.group(0)


def contexts(allq, residue):
    """Gives each question the printed directions or passage that names its number. A passage that
    names no numbers is used only when the next heading shows where its questions end."""
    events = sorted([(r[0], r[1], r[2], None, r[3]) for r in residue] + [(q['page'], q['col'], q['y0'], q, '') for q in allq], key=lambda e: e[:3])
    block, live, loose, kind, waiting = [], None, False, None, None
    good = lambda t: shree.is_clean(t) and CONTEXT_CHARS.match(t) and 'तक) तक)' not in t and not SPILL.search(t)

    def close(sure):
        # Twelve questions on one passage means the heading of the next one was missed.
        if live and live['text'] and SEVERAL.search(live['whole']) and len(live['got']) > 12:
            for q in live['got']:
                q['bad'].add('needs shared directions or passage')
        if waiting and sure and len(waiting[1]) <= 12:
            for w in waiting[1]:
                w['context'] = waiting[0]
                w['bad'].discard('needs shared directions or passage')

    for e in events + [(0, 0, 0, dict(n=0, id='0', bad=set()), '')]:
        q = e[3]
        if q is None:
            block.append(e[4])
            continue
        if block:
            whole = re.sub(r'(\S.{0,40}?)\1{2,}', once, hindi(join(block)))
            block = []
            m = START.search(whole)
            text = whole[m.start():] if m else whole
            found = [(a or '', int(b), int(c)) for a, b, c in RANGE.findall(text)]
            if found:
                close(True)
                waiting, loose = None, False
                a, lo, hi = found[0]
                sound = len(found) == 1 and lo <= hi and m and good(text)
                live = dict(letter=a.upper(), lo=lo, hi=hi, text=text, whole=text, got=[]) if sound else None
            elif PASSAGE.search(whole) or len(whole) > 150 and (live and q['n'] <= live['hi'] or loose and kind == q['id'][0].isalpha()):
                close(True)
                waiting = None
                m = PASSAGE.search(whole)
                part = whole[m.start():] if m and m.start() < 80 else whole
                usable = part if len(part) > 150 and good(part) else ''
                if live and live['lo'] <= q['n'] <= live['hi']:
                    live = dict(live, text=usable, got=[])
                else:
                    live, loose, kind = None, True, q['id'][0].isalpha()
                    waiting = (usable, []) if usable else None
            elif 'निर्देश' in whole:
                close(True)
                live, waiting, loose, kind = None, None, True, q['id'][0].isalpha()
        if q['id'][0].isalpha() != kind:
            loose = False
        if loose:
            q['bad'].add('needs shared directions or passage')
            if waiting:
                waiting[1].append(q)
        if live and live['got'] and q['n'] > live['hi']:
            close(False)
            live = None  # H-9 to H-18 are Hindi first and History later in the same booklet
        if live and live['lo'] <= q['n'] <= live['hi'] and (not live['letter'] or q['id'][0] == live['letter']):
            live['got'].append(q)
            if live['text']:
                q['context'] = live['text']
            else:
                q['bad'].add('needs shared directions or passage')
    close(False)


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
    q['text'] = hindi(join(q['stem']))
    q['options'] = [hindi(join(o)) for o in q['opts']]
    whole = ' '.join([q['text']] + q['options'])
    if len(q['options']) != len(letters) or not all(q['options']):
        q['bad'].add('options incomplete')
    if re.search('[\u0900-\u097f]', whole):
        if not HINDI_CHARS.match(whole) or not shree.is_clean(whole):
            q['bad'].add('odd characters')
        if re.search('रेखांकित|रेखाकिंत|आरेख|चित्र (में|के|को)|तालिका|सूची|स्तम्भ|स्तंभ|मिलान', whole):
            q['bad'].add('needs figure, table or passage')
        if not q.get('context') and re.search('(उपर्युक्त|उपरोक्त|प्रस्तुत|दिए गए|इस|उक्त) (गद्यांश|पद्यांश|अनुच्छेद|काव्यांश|पंक्ति)|(गद्यांश|पद्यांश|काव्यांश) (के|का|में|की)', whole):
            q['bad'].add('needs figure, table or passage')
    elif not OK_CHARS.match(whole):
        q['bad'].add('odd characters')
    if re.search('रेखांकित|रेखाकिंत|underlined', q.get('context') or ''):
        q['bad'].add('needs figure, table or passage')
    if len(q['text']) < (2 if q.get('context') else 12):
        q['bad'].add('stem too short')
    if re.search(r'([^\s_.\-–—*0-9]{3,})\1\1', whole):
        q['bad'].add('overprinted')
    if len(set(o.lower() for o in q['options'])) != len(q['options']):
        q['bad'].add('repeated options')
    if not q.get('context') and re.search(r'\b(author|narrator|writer of the|figure|diagram|graph (shown|given)|given (map|table)|passage|underlined|poem|extract given|table (below|given)|following table)\b', whole, re.I):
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
    return {'mathematics and science': 'maths-science', '': 'general studies', 'bangli': 'bengali', 'bangla': 'bengali', 'lalit kala': 'fine arts',
            'sangeet kala': 'music and art', 'music arts': 'music and art', 'music art': 'music and art'}.get(s, s)


def tre_booklets(receipts):
    for r in receipts:
        if not r['file'].startswith('tre/papers/'):
            continue
        stage = re.search(r'TRE (\d\.\d)', r['label']).group(1)
        cls = re.search(r'Class ([\d-]+)', r['label'])
        if cls:
            # Music and Art sat a day before the rest of Classes 9-10, with its own General Studies.
            yield dict(r, stage=stage, cls=cls.group(1), subject=norm_subject(r['label'].split('|')[-1].strip()), **({'sitting': '7 December'} if '07.12.2023' in r['label'] else {}))
        else:  # TRE 1.0 set the language and the primary General Studies papers apart, each in two sittings
            paper, sitting = re.search(r'Paper-([12])', r['label']).group(1), re.search(r'(1st|2nd) Sitting', r['label']).group(1)
            yield dict(r, stage=stage, cls='01-05', sitting=sitting, subject='language paper' if paper == '1' else 'general studies')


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
            p = re.search(r'Paper-([12]) .{0,3}Series', t)
            sat = re.search(r'(1st|2nd) Sitting', t)
            if p and sat:
                out[('1.0', '01-05', 'language paper' if p.group(1) == '1' else 'general studies', sat.group(1))] = r
                continue
            p = re.search(r'Paper-([34])', t)
            if not p or '26.08.2023' not in t:
                continue
            k = ('1.0', '09-10' if p.group(1) == '3' else '11-12', subject)
        elif rel.startswith('2023-12') and re.search(r'FINAL ANSWER KEY', t) and not re.search('PROVISIONAL', t):
            d = re.search(r'Examination Date : (\d\d\.\d\d\.\d{4})', t)
            if d and d.group(1) == '07.12.2023':
                out[('2.0', '09-10', subject, '7 December')] = r
                continue
            if not d or d.group(1) not in DATES:
                continue
            k = ('2.0', DATES[d.group(1)], subject)
        elif rel == '2024-10-09' and subject == 'dance':
            k = ('3.0', '09-10', subject)
        elif rel in TRE3 and len(t) > 1000:
            k = ('3.0', TRE3[rel], subject)
        else:
            continue
        assert k not in out, (k, r['file'], out[k]['file'])
        out[k] = r
    return out


@functools.lru_cache(None)
def first_series_key(path, series, language=False):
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
            if language:
                if n not in key:  # the language part is printed first
                    key[n] = a
                continue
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


# Papers printed only in Hindi, Sanskrit or another language written in Devanagari.
DEVANAGARI = {'hindi', 'sanskrit', 'maithili', 'bhojpuri', 'magahi', 'pali', 'prakrit', 'language', 'language part', 'language paper'}


def tre_records(receipts, stats):
    keys = tre_keys(receipts)
    for b in tre_booklets(receipts):
        if b['subject'] == 'head master':
            continue  # a different post
        if b['file'].endswith('NB-2024-08-09-25-1.pdf'):
            print('left out, BPSC links the Hindi booklet here:', b['label'])
            continue
        k = keys.get((b['stage'], b['cls'], b['subject']) + ((b['sitting'],) if 'sitting' in b else ()))
        if not k:
            print('no final key:', b['label'])
            continue
        series = 'E' if b.get('sitting') == '2nd' else 'A' if b['stage'] != '3.0' else 'I' if b['cls'].startswith('06') else 'E'
        path = os.path.join(ROOT, k['file'])
        key = first_series_key(path, series)
        qs, _ = extract(os.path.join(ROOT, b['file']), 'ABCDE', False)
        if b['stage'] != '1.0' and b['subject'] != 'social science':
            # The first English questions share a page with nothing else, just after the cover.
            for q in extract(os.path.join(ROOT, b['file']), 'ABCDE', False, pages=(1,))[0]:
                if q['n'] <= 30:
                    yield b, k, first_series_key(path, series, True), q, series, 'language part'
        if b['subject'] == 'language paper':
            for q in qs:
                yield b, k, first_series_key(path, series, True), q, series, 'language part'
            continue
        gs = range(1, 121) if b['stage'] == '1.0' and 'sitting' in b else range(1, 41) if b['stage'] == '1.0' else range(31, 151) if b['cls'] == '01-05' else range(31, 71)
        first = 1 if b['stage'] == '1.0' else 31
        numbered = False
        for q in qs:
            if q['id'][0].isdigit() and q['n'] >= 40:
                numbered = True
            if q['id'][0].isdigit() and q['n'] < first or q['id'][0].isalpha() and not numbered:
                # The qualifying language part. Social Science keys use the same letters for another part.
                if b['subject'] != 'social science' and q['n'] <= 30:
                    yield b, k, first_series_key(path, series, True), q, series, 'language part'
                continue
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
        deva = bool(re.search('[\u0900-\u097f]', whole))
        if deva and subject not in DEVANAGARI or not deva and not in_english(whole):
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
            answer='ABCDE'[letters.index(a)], **({'lang': 'hi' if subject in ('hindi', 'language', 'language part') else subject} if deva else {}),
            **({'context': q['context']} if q.get('context') else {}), **({'sitting': b['sitting']} if 'sitting' in b else {}),
            paperUrl=b['url'], paperSha256=b['sha256'], keyUrl=k['url'], keySha256=k['sha256'], retrievedAt=b['retrievedAt']))
    json.dump(out, open(os.path.join(ROOT, 'extracted.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

    seen, agree, differ = {}, 0, []
    for o in out:
        t = re.sub(r'\s+', '', o['text'].lower()) + '|' + '|'.join(re.sub(r'\s+', '', x.lower()) for x in o['options'])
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
