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
def words_of(p):
    # Palavra por palavra: no PDF, um mesmo trecho às vezes atravessa duas colunas da tabela.
    out=[]
    for b in p.get_text("rawdict")["blocks"]:
        for l in b.get("lines",[]):
            w=None
            for sp in l["spans"]:
                for ch in sp["chars"]:
                    x0,y0,x1,y1=ch["bbox"]
                    if not ch["c"].strip(): w=None; continue
                    if w is None or x0-w['x1']>3:
                        w=dict(x0=x0,y0=sp["bbox"][1],x1=x1,y1=sp["bbox"][3],t='',b=bool(sp["flags"]&16)); out.append(w)
                    w['t']+=ch["c"]; w['x1']=x1
    return out
def bounds(p,prev,top,bot):
    # Linhas verticais da tabela que separam as 4 colunas do corpo da ficha.
    xs=[]
    for g in p.get_drawings():
        q=g['rect']
        # só as linhas do corpo: o cabeçalho e as tabelas das informações complementares têm outras colunas
        if q.width<3 and min(q.y1,bot)-max(q.y0,top)>10: xs.append(q.x0)
    return [min((x for x in xs if abs(x-ref)<50),key=lambda x:abs(x-ref),default=old) for ref,old in zip((161,292,434),prev)]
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
def join(a,b):
    # Junta duas linhas; decide se o hífen do fim da linha é do texto (R-19, para-brisa, ultrapassá-lo) ou só quebra.
    if not a.endswith('-') or a.endswith(' -'): return a+' '+b
    if re.search(r'(\d|\b[A-Z]|\bpara|\bsemi|[áêíô])-$',a) or re.match(r'(lo|la|los|las|se|lhe)\b',b): return a+b
    return a[:-1]+b
def paras(ls):
    out=[];prev=None;last=0
    for l in ls:
        g=l['y0']-prev['y1'] if prev else 0
        new = prev is None or ITEM.match(l['t']) or (7<g<300)
        m=re.match(r'(\d+)(\.?)(?=\s)',l['t'])
        if new and prev:
            fim=re.search(r'[.;:]$',out[-1]) and not re.search(r'\b(art|arts|nº|inc)\.$',out[-1],re.I)
            # linha que só começa com número por causa da quebra ("art. / 81.", "raio de / 10 (dez)", "3.500 kg") não é item novo
            if out[-1].endswith('-') and not out[-1].endswith(' -'): new=False
            elif re.match(r'\d+\.\d{3}\b',l['t']): new=False
            elif m:
                k=int(m[1]);seq=last<=k<=last+2 or k==1
                new=bool((seq or (fim and k<=last+6)) if m[2] else (fim and k==last+1))
        if new and m: last=int(m[1])
        if new: out.append(l['t'])
        else:
            out[-1]=join(out[-1],l['t'])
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
        info_y=None if not in_info else -1
        for l in raw:
            if re.match(r'\s*Informações\s+Complementares',l['t']): in_info=True; info_y=l['y0']; continue
            if in_info: info.append(l)
        top=hy+14 if pj==pi else 0
        bs=bounds(d[pj],bs if pj>pi else (161,292,434),top,info_y if info_y is not None else 800); b1,b2,b3=bs
        for l in words_of(d[pj]):
            if l['y0']<top or (info_y is not None and l['y0']>=info_y-2): continue
            if l['y0']>780 and re.fullmatch(r'\d+',l['t']): continue
            x=(l['x0']+l['x1'])/2
            c='autuar' if x<b1 else 'naoAutuar' if x<b2 else 'definicoes' if x<b3 else 'exemplos'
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
