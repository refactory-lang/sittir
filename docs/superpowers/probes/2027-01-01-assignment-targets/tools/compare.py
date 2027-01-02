"""compare.py <old repo> <new repo> <grammar> <ext> <folder> <limit> [name=old-name ...] [-wrapper ...]
Today's parser against the prototype's, tree by tree. A name=old-name is put back before comparing.
With a -wrapper, that kind may be gone: every other node must still be there, with the same kind and the same end."""
import subprocess,sys,os,re,random,json,concurrent.futures as cf,collections,tempfile
old,new,lang,ext,root,limit,*ren=sys.argv[1:]; limit=int(limit); wrappers={r[1:] for r in ren if r[0]=='-'}; ren=[r for r in ren if r[0]!='-']; ren=dict(r.split('=') for r in ren)
TS=old+'/node_modules/.bin/tree-sitter'; W=tempfile.mkdtemp()
name=json.load(open(f'{old}/packages/{lang}/.smtree/src/grammar.json'))['name']
def build(repo,tag):
    s=f'{repo}/packages/{lang}/.smtree/src'; d=f'{W}/{tag}'; os.mkdir(d)
    subprocess.run(['cc','-O0','-shared','-fPIC','-undefined','dynamic_lookup','-I',s,'-o',f'{d}/{name}.dylib',f'{s}/parser.c',f'{s}/scanner.c'],check=True,stderr=subprocess.DEVNULL); return f'{d}/{name}.dylib'
with cf.ThreadPoolExecutor(2) as ex: libs=list(ex.map(build,(old,new),('a','b')))
files=sorted(os.path.join(d,f) for d,_,fs in os.walk(os.path.expanduser(root)) for f in fs if f.endswith('.'+ext) and os.path.getsize(os.path.join(d,f))<200000)
random.Random(7).shuffle(files); files=files[:limit]; rx=re.compile(r'\b('+'|'.join(map(re.escape,ren))+r')\b') if ren else None
def parse(lib,fs,i):
    l=f'{W}/{os.path.basename(os.path.dirname(lib))}{i}.txt'; open(l,'w').write('\n'.join(fs))
    o=subprocess.run([TS,'parse','--lib-path',lib,'--lang-name',name,'--paths',l],capture_output=True,text=True,cwd=W).stdout; t=[]
    for x in o.split('\n'):
        if x.startswith('('): t.append([x])
        elif t and x.startswith(' '): t[-1].append(x)
    return [rx.sub(lambda m:ren[m[1]],'\n'.join(x)) if rx else '\n'.join(x) for x in t]
def nodes(t): return collections.Counter((k,e) for k,e in re.findall(r'\((\w+) \[\d+, \d+\] - (\[\d+, \d+\])',t) if k not in wrappers)
ch=[files[i:i+40] for i in range(0,len(files),40)]; c=collections.Counter(); ex_=[]
with cf.ThreadPoolExecutor(3) as ex:
    for fs,(a,b) in zip(ch,ex.map(lambda i:(parse(libs[0],ch[i],i),parse(libs[1],ch[i],i)),range(len(ch)))):
        if not len(a)==len(b)==len(fs): c['files not read']+=len(fs); continue
        for f,x,y in zip(fs,a,b):
            c['files']+=1; c['errors before']+='(ERROR' in x or 'MISSING' in x; c['errors now']+='(ERROR' in y or 'MISSING' in y
            if wrappers:
                c['wrappers before']+=sum(x.count('('+w+' ') for w in wrappers); c['wrappers now']+=sum(y.count('('+w+' ') for w in wrappers); p,q=nodes(x),nodes(y)
                if p!=q: c['different']+=1; ex_.append((os.path.basename(f),'gone',dict(list((p-q).items())[:3]),'new',dict(list((q-p).items())[:3])))
            elif x!=y:
                c['different']+=1; A,B=x.split('\n'),y.split('\n'); k=next((j for j,(p,q) in enumerate(zip(A,B)) if p!=q),0); ex_.append((os.path.basename(f),A[k].strip()[:80],'=>',B[k].strip()[:80]))
print(lang,dict(c)); [print('   ',*e) for e in ex_[:3]]
