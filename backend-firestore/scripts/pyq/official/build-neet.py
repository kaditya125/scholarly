"""
NEET 2020 (English, set H6): joins two independent readings of NTA's scanned booklet to NTA's
final key, keeping only questions both readings agree on. Also compares the 2025 and 2026 papers
already in the bank, whose keys came from a coaching site, with NTA's final keys.

    python build-neet.py <benchmark folder>   # writes neet2020.json and neet-key-check.json
"""
import collections, difflib, json, os, re, sys, unicodedata
import pymupdf

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out', 'teaching-neet')
R = {r['file']: r for r in json.load(open(os.path.join(ROOT, 'receipts.json'), encoding='utf-8'))}


def key(path, code):
    """{question: answer as printed} for one booklet code, read by word position."""
    for page in pymupdf.open(os.path.join(ROOT, path)):
        t = re.sub(r'\s+', ' ', page.get_text())
        m = re.search(r'(?:Test Booklet Code ?: ?|BOOK : ?)(\w+)', t)
        if not m or m.group(1) != code:
            continue
        ws = [(w[0], w[1], w[4]) for w in page.get_text('words')]
        rows = collections.defaultdict(list)
        for x, y, w in ws:
            rows[next((r for r in rows if abs(r - y) < 4), y)].append((x, w))
        out = {}
        for r in rows.values():
            r = [w for _, w in sorted(r)]
            i = 0
            while i < len(r) - 1:
                a, j = r[i + 1], i + 2
                while a.endswith(',') and j < len(r):
                    a, j = a + r[j], j + 1
                if r[i].isdigit() and re.match(r'^([1-4](,[1-4])*|Drop\w*)$', a, re.I):
                    assert int(r[i]) not in out, (path, r[i])
                    out[int(r[i])] = a
                    i = j
                else:
                    i += 1
        assert sorted(out) == list(range(1, 181)), (path, code, len(out))
        return out
    raise ValueError((path, code))


def squash(s):
    s = unicodedata.normalize('NFKC', s).lower().replace('−', '-').replace('–', '-').replace('—', '-').replace('×', 'x')
    return re.sub(r"[\s.,:;'\"’‘“”()\[\]{}_^$\\]+", '', s)


def main():
    k = key('neet/neet2020_key.pdf', 'H6')
    reads = json.load(open(os.path.join(ROOT, 'neet', 'readings.json'), encoding='utf-8'))
    by = {'flash': {}, 'pro': {}}
    for name, qs in reads.items():
        for q in qs:
            if q['number'] in by[name.split('|')[0].split('-')[-1]]:
                q['complete'] = False
            by[name.split('|')[0].split('-')[-1]].setdefault(q['number'], dict(q, page=int(name.split('|')[1][:2])))
    out, why = [], collections.Counter()
    for n in range(1, 181):
        a, b = by['flash'].get(n), by['pro'].get(n)
        whole = ' '.join([b['question']] + b['options']) if b else ''
        reason = (
            'not read twice' if not a or not b else
            'figure or matching table' if a['needsVisual'] or b['needsVisual'] or re.search(r'\b(figure|graph|circuit|column|structure of|match the)\b|shown (in|below)', whole, re.I) else
            'incomplete' if not a['complete'] or not b['complete'] or len(b['options']) != 4 else
            'the two readings differ' if squash(a['question']) != squash(b['question']) or [squash(o) for o in a['options']] != [squash(o) for o in b['options']] else
            'repeated options' if len({squash(o) for o in b['options']}) != 4 else None)
        if reason:
            why[reason] += 1
            continue
        subject = 'Biology' if n <= 90 else 'Chemistry' if n <= 135 else 'Physics'  # the booklet's own order
        out.append(dict(number=n, subject=subject, page=b['page'], text=re.sub(r'\s+', ' ', b['question']).strip(), options=[re.sub(r'\s+', ' ', o).strip() for o in b['options']], answer='ABCD'[int(k[n]) - 1]))
    json.dump(out, open(os.path.join(ROOT, 'neet2020.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('NEET 2020 usable', len(out), dict(why))
    print('  readings missing for', [n for n in range(1, 181) if n not in by['flash'] or n not in by['pro']])

    checks = []
    for name, code, path in (('neet2025-code45', '45', 'neet/neet2025_key.pdf'), ('reneet2026-code50', '50', 'neet/neet2026_key_b.pdf')):
        k = key(path, code)
        rows = [r.get('row', r) for r in json.load(open(os.path.join(sys.argv[1], name + '.json'), encoding='utf-8'))['rows']]
        for q in rows:
            n, ours, nta = q['question_number'], ','.join(str(x + 1) for x in q['correct_option']) or 'Drop', k[q['question_number']]
            nta = 'Drop' if nta.lower().startswith('drop') else nta
            checks.append(dict(paper=name, number=n, stored=ours, official=nta, same=ours == nta, keyUrl=R[path]['url'], keySha256=R[path]['sha256']))
        mine = [c for c in checks if c['paper'] == name]
        print(name, 'same', sum(c['same'] for c in mine), 'of', len(mine), [(c['number'], c['stored'], c['official']) for c in mine if not c['same']])
    json.dump(checks, open(os.path.join(ROOT, 'neet-key-check.json'), 'w'), indent=1)


main()
