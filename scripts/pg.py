import pymupdf,sys,re,json
d=pymupdf.open(sys.argv[1])
blocks=[];prev=None;sec=None
for pn in range(4,30):
    rows=[]
    for b in d[pn].get_text("dict")["blocks"]:
        for l in b.get("lines",[]):
            sp=[s for s in l["spans"] if s["text"].strip()]
            if not sp: continue
            t=re.sub(r'\s+',' '," ".join(s["text"].strip() for s in sp)).strip()
            if l['bbox'][1]>770 and re.fullmatch(r'\d+',t): continue
            bold=all(s["flags"]&16 for s in sp)
            rows.append(dict(x=l['bbox'][0],y0=l['bbox'][1],y1=l['bbox'][3],t=t,b=bold))
    rows.sort(key=lambda r:(round(r['y0']),r['x']))
    m=[]
    for r in rows:
        if m and abs(m[-1]['y0']-r['y0'])<3: m[-1]['t']+=' '+r['t']; m[-1]['b']=m[-1]['b'] and r['b']
        else: m.append(dict(r))
    for r in m:
        t=r['t']
        if r['b']:
            num=re.match(r'^(\d+(\.\d+)*)\.?\s',t)
            if prev and prev['type'] in('h1','h2') and prev['_y']<r['y0'] and r['y0']-prev['_y']<20 and not num:
                prev['text']+=' '+t; prev['_y']=r['y1']; continue
            lvl='h1' if re.match(r'^\d+\.\s',t) else 'h2'
            prev=dict(type=lvl,text=t,page=pn+1,_y=r['y1'])
            if lvl=='h1': sec=t
            blocks.append(prev); continue
        start = prev is None or prev['type']!='p' or r['x']>95 or re.match(r'^([a-z]\)|[IVX]+ ?[-–]|•|-)\s',t) or (sec and sec.startswith('2.') and re.match(r'^[\w\-/ ]{1,12}:',t)) or (r['y0']-prev['_y']>16 and prev['page']==pn+1)
        if start:
            prev=dict(type='p',text=t,page=pn+1,_y=r['y1']); blocks.append(prev)
        else:
            prev['text']=(prev['text'][:-1]+t) if prev['text'].endswith('-') and not prev['text'][-2:-1].isdigit() else prev['text']+' '+t
            prev['_y']=r['y1'];prev['page']=pn+1
for b in blocks: b.pop('_y',None)
json.dump(blocks,open(sys.argv[2],'w'),ensure_ascii=False,indent=0)
print(len(blocks))
for b in blocks[:12]+blocks[60:75]: print(b['type'],b['page'],b['text'][:110])
