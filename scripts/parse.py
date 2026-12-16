import pymupdf,sys,re,json
d=pymupdf.open(sys.argv[1])
def lines_of(p):
    out=[]
    for b in p.get_text("dict")["blocks"]:
        for l in b.get("lines",[]):
            for sp in l["spans"]:
                s=sp["text"]
                if not s.strip(): continue
                x0,y0,x1,y1=sp["bbox"]
                out.append(dict(x0=x0,y0=y0,x1=x1,y1=y1,t=s,b=bool(sp["flags"]&16)))
    return out
def merge(items,tol=3):
    items=sorted(items,key=lambda a:(round(a['y0']),a['x0']))
    rows=[]
    for it in items:
        if rows and abs(rows[-1][0]['y0']-it['y0'])<tol: rows[-1].append(it)
        else: rows.append([it])
    res=[]
    for r in rows:
        r.sort(key=lambda a:a['x0'])
        res.append(dict(x0=r[0]['x0'],y0=min(a['y0'] for a in r),y1=max(a['y1'] for a in r),t=re.sub(r'\s+',' '," ".join(a['t'].strip() for a in r)).strip(),b=all(a['b'] for a in r)))
    return res
ITEM=re.compile(r'^(\d+(\.\d+)*)\s*\.?\s+|^(\d+(\.\d+)*)\.\s*|^[a-z]\)\s')
def paras(ls):
    out=[];prev=None
    for l in ls:
        g=l['y0']-prev['y1'] if prev else 0
        new = prev is None or ITEM.match(l['t']) or (7<g<300)
        if new: out.append(l['t'])
        else:
            a=out[-1]
            out[-1]= a[:-1]+l['t'] if a.endswith('-') and not re.search(r'\d-$',a) else a+' '+l['t']
        prev=l
    return [re.sub(r'\s+',' ',o).strip() for o in out if o.strip()]
HDR=['Tipificação Resumida','Código do Enquadramento','Código de Enquadramento','Amparo Legal','Tipificação do Enquadramento','Gravidade','Penalidade','Medida Administrativa','Pode Configurar Crime','Infrator','Competência','Pontuação','Constatação da Infração']
KEY={'Código de Enquadramento':'codigo','Tipificação Resumida':'resumo','Código do Enquadramento':'codigo','Amparo Legal':'amparo','Tipificação do Enquadramento':'tipificacao','Gravidade':'gravidade','Penalidade':'penalidade','Medida Administrativa':'medida','Pode Configurar Crime':'crime','Infrator':'infrator','Competência':'competencia','Pontuação':'pontuacao','Constatação da Infração':'constatacao'}
pages=[i for i,p in enumerate(d) if 'FICHA DE FISCALIZAÇÃO' in p.get_text()]
fichas=[]
for k,pi in enumerate(pages):
    end=pages[k+1] if k+1<len(pages) else len(d)
    f={'pagina':pi+1}
    hdr={};cols={'autuar':[],'naoAutuar':[],'definicoes':[],'exemplos':[]};info=[]
    in_info=False
    for pj in range(pi,end):
        raw=[l for l in lines_of(d[pj]) if not (l['y0']>780 and re.fullmatch(r'\s*\d+\s*',l['t']))]
        if pj==pi:
            fy=next((l['y1'] for l in raw if 'FICHA DE FISCALIZA' in l['t']),100)
            raw=[l for l in raw if l['y0']>fy-2]
            raw=[l for l in raw if 'FICHA DE FISCALIZA' not in l['t'] and 'MANUAL BRASILEIRO' not in l['t'] and 'CONSELHO NACIONAL' not in l['t']]
            # find body header y
            hy=None
            for l in raw:
                if re.match(r'Quando\s+(Autuar|AUTUAR)',l['t'].strip(),re.I) and l['b']: hy=l['y0'];break
            if hy is None: print('nohdr',pi+1,file=sys.stderr); hy=10**6
            head=[l for l in raw if l['y0']<hy-8]
            body=[l for l in raw if l['y0']>=hy-8]
            labels=[];vals=[]
            for l in head:
                tt=re.sub(r'\s+',' ',l['t']).strip()
                name=next((h for h in HDR if tt.startswith(h)),None)
                if tt.startswith('Código'): name='Código do Enquadramento'
                if tt.startswith(('Pode','Configurar','Crime','de')) and l['b'] and l['x0']>420: name='Pode Configurar Crime'
                if tt.startswith('Medida') and l['b']: name='Medida Administrativa'
                if tt.startswith('Administrativa') and l['b']: continue
                if name and (l['b'] or tt.endswith(':')): labels.append((name,l))
                elif l['b'] and l['t'].strip().startswith('Trânsito:'): pass
                else: vals.append(l)
            for v in vals:
                cx=v['x0']+2
                if re.fullmatch(r'\s*\d{3}\s*-\s*\d{2}\s*',v['t']) and v['x0']>400: hdr.setdefault('codigo',[]).append(v);continue
                gy=[l['y0'] for n,l in labels if n=='Gravidade']
                if v['x0']>420 and gy and v['y0']>gy[0]+3:
                    hdr.setdefault('crime',[]).append(v);continue
                best=None
                for n,l in labels:
                    if l['y0']>v['y0']+2: continue
                    same=[m for _,m in labels if abs(m['y0']-l['y0'])<4 and m['x0']>l['x0']+5]
                    xr=min([m['x0'] for m in same],default=700)
                    if n in('Tipificação Resumida',): xr=430
                    if l['x0']-40<=cx<xr-3:
                        if best is None or l['y0']>best[1]['y0']: best=(n,l)
                if best: hdr.setdefault(KEY[best[0]],[]).append(v)
                else: hdr.setdefault('_x',[]).append(v)
            raw=body
            raw=[l for l in raw if not (l['b'] and re.match(r'(Quando|Definições|Exemplos|Observações)',l['t'].strip()))]
        for l in raw:
            if re.match(r'\s*Informações\s+Complementares',l['t']) : in_info=True; continue
            if in_info: info.append(l);continue
            x=l['x0']
            c='autuar' if x<168 else 'naoAutuar' if x<300 else 'definicoes' if x<434 else 'exemplos'
            l['y0']+=pj*2000;l['y1']+=pj*2000
            cols[c].append(l)
        if in_info:
            for l in info:
                if l['y0']<2000*pj: pass
            info=[dict(l, y0=l['y0']+(pj*2000 if l['y0']<1000 else 0), y1=l['y1']+(pj*2000 if l['y1']<1000 else 0)) for l in info]
    for k2,v in hdr.items():
        f[k2]=" ".join(x['t'] for x in merge(v)).strip().lstrip(':').strip()
    for c in cols: f[c]=paras(merge(cols[c]))
    f['info']=paras(merge(info)) if info else []
    fichas.append(f)
json.dump(fichas,open(sys.argv[2],'w'),ensure_ascii=False,indent=1)
print(len(fichas))
