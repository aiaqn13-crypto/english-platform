import csv,json,os,time,urllib.parse,urllib.request,re,sys
from concurrent.futures import ThreadPoolExecutor
rows=list(csv.DictReader(open('o3000.csv')))
def get(params):
    url="https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=ar&"+params
    for i in range(6):
        try:
            return json.load(urllib.request.urlopen(url,timeout=20))
        except Exception as e:
            time.sleep(2*(i+1))
    return None
# dictionary per word
os.makedirs('cache',exist_ok=True)
words=sorted({r['word'] for r in rows})
def dic(w):
    p=f'cache/w_{urllib.parse.quote(w,safe="")}.json'
    if os.path.exists(p): return
    d=get("dt=t&dt=bd&q="+urllib.parse.quote(w))
    if d is not None: json.dump(d,open(p,'w'),ensure_ascii=False)
with ThreadPoolExecutor(6) as ex: list(ex.map(dic,words))
print('words done',flush=True)
def pick(ex):
    parts=[p.strip() for p in re.split(r',\s(?=[A-Z])',ex)]
    sents=[p for p in parts if re.match(r'^[A-Z"‘\'].*[.?!]["’\']?$',p) and ' ' in p]
    return (sents or parts or [''])[0] if sents else (parts[-1] if parts else '')
exs=sorted({pick(r['example']) for r in rows if r['example']})
json.dump(exs,open('examples.json','w'))
def tr(i):
    p=f'cache/e_{i}.json'
    if os.path.exists(p): return
    chunk=exs[i:i+25]
    d=get("dt=t&q="+urllib.parse.quote("\n".join(chunk)))
    if d is None: return
    out="".join(s[0] for s in d[0] if s[0])
    lines=out.split("\n")
    if len(lines)!=len(chunk):
        lines=[]
        for c in chunk:
            dd=get("dt=t&q="+urllib.parse.quote(c)); lines.append("".join(s[0] for s in dd[0] if s[0]) if dd else '')
    json.dump(dict(zip(chunk,[l.strip() for l in lines])),open(p,'w'),ensure_ascii=False)
with ThreadPoolExecutor(4) as ex: list(ex.map(tr,range(0,len(exs),25)))
print('examples done',len(exs))
