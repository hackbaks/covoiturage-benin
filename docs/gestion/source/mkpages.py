import pymupdf, json, re, sys
n = sys.argv[1]
norm = lambda s: re.sub(r'\s+', ' ', s.replace(' ', ' ')).strip().lower()
d = pymupdf.open(f'out/{n}.a.pdf')
texts = [norm(p.get_text()) for p in d]
hs = json.load(open(f'out/{n}.a.html.headings.json', encoding='utf-8'))
tocp = [i for i, t in enumerate(texts) if 'table des matières' in t]
start = (max(tocp) + 1) if tocp else 0
pages = {}
for h in hs:
    t = norm(h['text'])
    for i in range(start, len(texts)):
        if t in texts[i]:
            pages[h['key']] = i + 1
            start = i
            break
json.dump(pages, open(f'out/{n}.pages.json', 'w', encoding='utf-8'), ensure_ascii=False)
