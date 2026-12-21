# Mede a velocidade de cada impressora da lista em relacao a Bambu Lab A1.
# Fatia tres pecas no OrcaSlicer (linha de comando, sem janela) com o perfil de fabrica
# de cada uma, trocando so camada, paredes, preenchimento, suporte e afins, que ficam
# iguais em todas (FIXO). O fator final, media das tres pecas, vai para
# extensao/comum/impressoras.js.
# uso: python3 ferramentas/medir-impressoras.py [id ...]   (sem nada: todas, ~30 s)
import tempfile,json,os,re,subprocess,sys,math,struct,concurrent.futures as cf,shutil
P='/Applications/OrcaSlicer.app/Contents/Resources/profiles/'
ORCA='/Applications/OrcaSlicer.app/Contents/MacOS/OrcaSlicer'
B=tempfile.mkdtemp(prefix='og-medir-')
MAQ=dict(l.split('=',1) for l in '''kobra2=Anycubic|Anycubic Kobra 2 0.4 nozzle
anycubickobra2neo=Anycubic|Anycubic Kobra 2 Neo 0.4 nozzle
anycubickobra2pro=Anycubic|Anycubic Kobra 2 Pro 0.4 nozzle
anycubickobra2max=Anycubic|Anycubic Kobra 2 Max 0.4 nozzle
kobra3=Anycubic|Anycubic Kobra 3 0.4 nozzle
anycubickobra3max=Anycubic|Anycubic Kobra 3 Max 0.4 nozzle
anycubickobras1=Anycubic|Anycubic Kobra S1 0.4 nozzle
anycubickobrax=Anycubic|Anycubic Kobra X 0.4 nozzle
artillerysidewinderx4pro=Artillery|Artillery Sidewinder X4 Pro 0.4 nozzle
a1mini=BBL|Bambu Lab A1 mini 0.4 nozzle
a1=BBL|Bambu Lab A1 0.4 nozzle
bambulabp1p=BBL|Bambu Lab P1P 0.4 nozzle
p1s=BBL|Bambu Lab P1S 0.4 nozzle
x1c=BBL|Bambu Lab X1 Carbon 0.4 nozzle
bambulabh2d=BBL|Bambu Lab H2D 0.4 nozzle
ender3v3se=Creality|Creality Ender-3 V3 SE 0.4 nozzle
crealityender3v3ke=Creality|Creality Ender-3 V3 KE 0.4 nozzle
crealityender3v3=Creality|Creality Ender-3 V3 0.4 nozzle
crealityhi=Creality|Creality Hi 0.4 nozzle
k1=Creality|Creality K1 (0.4 nozzle)
crealityk1c=Creality|Creality K1C 0.4 nozzle
crealityk1max=Creality|Creality K1 Max (0.4 nozzle)
crealityk2plus=Creality|Creality K2 Plus 0.4 nozzle
neptune4=Elegoo|Elegoo Neptune 4 0.4 nozzle
elegooneptune4pro=Elegoo|Elegoo Neptune 4 Pro 0.4 nozzle
elegooneptune4plus=Elegoo|Elegoo Neptune 4 Plus 0.4 nozzle
elegooneptune4max=Elegoo|Elegoo Neptune 4 Max 0.4 nozzle
elegoocentauricarbon=Elegoo|Elegoo Centauri Carbon 0.4 nozzle
flashforgeadventurer5m=Flashforge|Flashforge Adventurer 5M 0.4 Nozzle
flashforgeadventurer5mpro=Flashforge|Flashforge Adventurer 5M Pro 0.4 Nozzle
prusamini=Prusa|Prusa MINIIS 0.4 nozzle
mk4=Prusa|Prusa MK4 0.4 nozzle
prusamk4s=Prusa|Prusa MK4S 0.4 nozzle
prusacoreone=Prusa|Prusa CORE One 0.4 nozzle
prusaxl=Prusa|Prusa XL 0.4 nozzle
qidiq1pro=Qidi|Qidi Q1 Pro 0.4 nozzle
qidixplus4=Qidi|Qidi X-Plus 4 0.4 nozzle
sovolsv06=Sovol|Sovol SV06 0.4 nozzle
sovolsv08=Sovol|Sovol SV08 0.4 nozzle
voron24350mm=Voron|Voron 2.4 350 0.4 nozzle'''.splitlines())
def stl(nome,tris):
    with open(f'{B}/{nome}.stl','wb') as f:
        f.write(b'\0'*80+struct.pack('<I',len(tris)))
        for t in tris: f.write(struct.pack('<12fH',0,0,0,*[c for v in t for c in v],0))
def revolucao(perfil,n=96,onda=0):
    r=lambda R,k,z:(R*(1+onda*math.cos(7*2*math.pi*k/n+z/12)))
    pt=lambda R,z,k:(r(R,k,z)*math.cos(2*math.pi*k/n),r(R,k,z)*math.sin(2*math.pi*k/n),z)
    T=[]
    for (r0,z0),(r1,z1) in zip(perfil,perfil[1:]):
        for k in range(n):
            a,b,c,d=pt(r0,z0,k),pt(r0,z0,k+1),pt(r1,z1,k+1),pt(r1,z1,k)
            if r0>0:T.append((a,b,c))
            if r1>0:T.append((a,c,d))
    return T
def caixa(x,y,z):
    v=[(i*x-x/2,j*y-y/2,k*z) for i in(0,1) for j in(0,1) for k in(0,1)]
    return [tuple(v[i] for i in f) for f in((0,2,6),(0,6,4),(1,5,7),(1,7,3),(0,4,5),(0,5,1),(2,3,7),(2,7,6),(0,1,3),(0,3,2),(4,6,7),(4,7,5))]
def modelos():
    # boneco pequeno (curvas e camadas curtas), caixa (preenchimento), vaso (paredes)
    b=[(0,0),(14,0)]+[(13+3*math.sin(i/3)*(1-i/60),1+i) for i in range(45)]+[(4,47),(0,47.5)]
    v=[(0,0),(35,0)]+[(35+9*math.sin(i/25),2*i) for i in range(1,56)]+[(33+9*math.sin(55/25),110)]+[(33+9*math.sin(i/25),2*i) for i in range(54,1,-1)]+[(32,3),(0,3)]
    stl('boneco',revolucao(b,96,.04)); stl('vaso',revolucao(v,128,.03)); stl('caixa',caixa(80,60,30))
idx={}
def achar(marca,tipo,nome):
    for m in (marca,'OrcaFilamentLibrary'):
        if m not in idx:
            idx[m]={}
            for r,_,fs in os.walk(P+m):
                for f in fs:
                    if f.endswith('.json'):
                        try: d=json.load(open(os.path.join(r,f)))
                        except Exception: continue
                        if isinstance(d,dict) and d.get('type'): idx[m][(d['type'],d.get('name'))]=d
        if (tipo,nome) in idx[m]: return idx[m][(tipo,nome)]
def plano(marca,tipo,nome):
    d=achar(marca,tipo,nome)
    if d is None: raise KeyError((tipo,nome))
    base=plano(marca,tipo,d['inherits']) if d.get('inherits') else {}
    r={**base,**d}; r.pop('inherits',None); return r
FIXO=dict(layer_height='0.2',initial_layer_print_height='0.2',wall_loops='2',top_shell_layers='5',bottom_shell_layers='3',top_shell_thickness='0.8',bottom_shell_thickness='0',sparse_infill_density='15%',sparse_infill_pattern='grid',enable_support='0',brim_type='no_brim',skirt_loops='0',enable_prime_tower='0',spiral_mode='0',wall_generator='classic',timelapse_type='0',enable_arc_fitting='0',raft_layers='0',fuzzy_skin='none',ironing_type='no ironing')
def preparar(id):
    marca,nome=MAQ[id].split('|'); d=f'{B}/c/{id}'; os.makedirs(d,exist_ok=True)
    m=plano(marca,'machine',nome); pn=m['default_print_profile'].split(';')[0]
    achar(marca,'process',pn)
    serve=lambda n: nome in (plano(marca,'process',n).get('compatible_printers') or [])
    if achar(marca,'process',pn) is None or not serve(pn) or not pn.startswith('0.2'):
        op=[n for (t,n) in idx[marca] if t=='process' and idx[marca][(t,n)].get('instantiation')=='true' and n.startswith(('0.20','0.2mm')) and serve(n)]
        op.sort(key=lambda n:('Standard' not in n,'HF' in n,len(n)))
        if op: pn=op[0]
        elif achar(marca,'process',pn) is None: raise KeyError(pn)
    pr=plano(marca,'process',pn)
    fn=m.get('default_filament_profile') or []; fn=[fn] if isinstance(fn,str) else fn
    cand=[f for f in fn if f and achar(marca,'filament',f)]
    cand=[f for f in cand if 'PLA' in f]+cand
    if not cand:
        cand=[n for (t,n) in idx[marca] if t=='filament' and 'PLA' in n and (nome in plano(marca,'filament',n).get('compatible_printers',[]))]
    f=plano(marca,'filament',sorted(cand,key=lambda x:(x not in fn,'Generic' not in x,len(x)))[0]) if cand else plano('OrcaFilamentLibrary','filament','Generic PLA @System')
    pr.update(FIXO); pr['compatible_printers']=[nome]; f['compatible_printers']=[nome]
    for k in('compatible_printers_condition','compatible_prints_condition','compatible_prints'):
        pr.pop(k,None); f.pop(k,None)
    m['bed_exclude_area']=[]   # a da Kobra 3 exclui a mesa inteira neste fatiador
    for x in (m,f):   # valor fora da faixa aceita por este fatiador; so afeta o corte na troca de cor
        for k in('retraction_distances_when_cut','filament_retraction_distances_when_cut'):
            if k in x: x[k]=['18']
    for x in (m,pr,f): x['from']='system'; x['instantiation']='true'
    for n,x in(('m',m),('p',pr),('f',f)): json.dump(x,open(f'{d}/{n}.json','w'))
    return d,pn,f['name'],f.get('filament_max_volumetric_speed')
def seg(s): return sum(float(a)*{'d':86400,'h':3600,'m':60,'s':1}[u] for a,u in re.findall(r'([\d.]+)\s*([dhms])',s))
def fatiar(id,mod):
    try: d,pn,fn,vz=preparar(id)
    except Exception as e: return id,mod,None,'prep '+repr(e)
    o=f'{d}/{mod}'; shutil.rmtree(o,ignore_errors=True); os.makedirs(o)
    try: r=subprocess.run(['nice','-n','10',ORCA,'--load-settings',f'{d}/m.json;{d}/p.json','--load-filaments',f'{d}/f.json','--arrange','1','--slice','0','--outputdir',o,f'{B}/{mod}.stl'],capture_output=True,text=True,timeout=240,cwd=o)
    except subprocess.TimeoutExpired: return id,mod,None,'timeout'
    g=[x for x in os.listdir(o) if x.endswith('.gcode')]
    if not g: return id,mod,None,(r.stdout+r.stderr)[-900:]
    t=open(f'{o}/{g[0]}',errors='ignore').read()
    T=re.search(r'model printing time:\s*([^;\n]+)',t) or re.search(r'estimated printing time \(normal mode\)\s*=\s*(.+)',t)
    tot=re.search(r'total estimated time:\s*([^;\n]+)',t) or re.search(r'estimated printing time \(normal mode\)\s*=\s*(.+)',t)
    w=re.search(r'total filament used \[g\]\s*=\s*([\d.]+)',t) or re.search(r'filament used \[g\]\s*=\s*([\d.]+)',t)
    os.remove(f'{o}/{g[0]}')
    return id,mod,dict(s=seg(T[1]) if T else None,total=seg(tot[1]) if tot else None,g=float(w[1]) if w else None,proc=pn,fil=fn,vaz=vz),''
if __name__=='__main__':
    modelos(); ids=sys.argv[1:] or list(MAQ)
    for i in ids:
        try: preparar(i)
        except Exception as e: print('PREP',i,repr(e)[:150])
    out={}
    with cf.ThreadPoolExecutor(5) as ex:
        for id,mod,r,e in ex.map(lambda a:fatiar(*a),[(i,m) for i in ids for m in('boneco','caixa','vaso')]):
            if r: out.setdefault(id,{})[mod]=r
            else: print('FALHA',id,mod,e.replace('\n',' ')[-700:])
    a=out.get('a1')
    if a:
        for i,v in out.items():
            if len(v)==3 and len(a)==3: print(i,'fator %.2f'%(sum(v[m]['total']/a[m]['total'] for m in a)/3))
    for i,v in out.items(): print(i,{m:(round(x['s']/60) if x['s'] else None,round(x['total']/60) if x['total'] else None,x['g']) for m,x in v.items()},next(iter(v.values()))['proc'],'|',next(iter(v.values()))['fil'],next(iter(v.values()))['vaz'])
    shutil.rmtree(B,ignore_errors=True)
