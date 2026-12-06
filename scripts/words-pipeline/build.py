import csv,json,re,urllib.parse,glob
from wordfreq import zipf_frequency as zf
rows=list(csv.DictReader(open('o3000.csv')))
ex_tr={}
for f in glob.glob('cache/e_*.json'): ex_tr.update(json.load(open(f)))
POSMAP={'modal verb':'verb','auxiliary verb':'verb','linking verb':'verb','ordinal number':'adjective','number':'noun',
 'indefinite article':'article','definite article':'article','infinitive marker':'particle','exclamation':'interjection'}
POS_OUT={'indefinite article':'article','definite article':'article','infinitive marker':'particle','exclamation':'exclamation'}
def pick(ex):
    parts=[p.strip() for p in re.split(r',\s(?=[A-Z])',ex)]
    sents=[p for p in parts if re.match(r'^[A-Z"‘\'].*[.?!]["’\']?$',p) and ' ' in p]
    return sents[0] if sents else (parts[-1] if parts else '')
def clean_ipa(s):
    s=s.strip()
    return s if s.startswith('/') else (f'/{s}/' if s else None)
out=[];seen=set();miss=0
for r in rows:
    w=r['word'].strip(); pos=r['type'].strip()
    if not w or (w,pos) in seen: continue
    seen.add((w,pos))
    d=json.load(open(f'cache/w_{urllib.parse.quote(w,safe="")}.json'))
    main=''.join(s[0] for s in d[0] if s[0]).strip()
    dp=POSMAP.get(pos,pos)
    blocks=d[1] if len(d)>1 and d[1] else []
    means=[]
    first_pos=blocks[0][0] if blocks else None
    for b in blocks:
        if b[0]==dp:
            for i,e in enumerate(b[2]):
                sc=e[3] if len(e)>3 and e[3] else 0
                if (i==0 or sc>=0.001) and w.lower() in [x.lower() for x in e[1]] and e[0] not in means:
                    means.append(e[0])
                if len(means)>=3: break
    blockterms=[e[0] for b in blocks if b[0]==dp for e in b[2]]
    if main and main.lower()!=w.lower() and main not in means and (not means or (first_pos==dp and main in blockterms) or (first_pos==dp and len(blocks)==1)):
        means.insert(0,main)
    norm=lambda t: t[2:] if t.startswith('ال') and len(t)>4 else t
    dedup=[]
    for m in means:
        if norm(m) not in [norm(x) for x in dedup]: dedup.append(m)
    means=dedup
    if not means: miss+=1; means=[main] if main else []
    means=means[:3]
    ex=pick(r['example']) if r['example'] else ''
    out.append(dict(word=w,pos=POS_OUT.get(pos,pos),level=r['cefr'].upper(),meaning_ar='، '.join(means),meanings_ar=means,
        ipa_uk=clean_ipa(r['phon_br']),ipa_us=clean_ipa(r['phon_n_am']),example_en=ex,example_ar=ex_tr.get(ex,''),definition_en=r['definition'],
        _f=zf(w,'en')))
L=['A1','A2','B1','B2']
out.sort(key=lambda x:(L.index(x['level']),-x['_f'],x['word']))
for i,x in enumerate(out): x['rank']=i+1; del x['_f']
json.dump(out,open('words.json','w'),ensure_ascii=False,indent=0)
print(len(out),'miss',miss,'noex',sum(1 for x in out if not x['example_ar']))
