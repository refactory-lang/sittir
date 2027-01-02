import subprocess,sys,os,re,random,json,concurrent.futures as cf,collections
D,lang,new,ext,root,limit,wr=sys.argv[1:8]; limit=int(limit); wr=set(wr.split(','))
R='/Users/pmouli/GitHub.nosync/refactory-lang/sittir'; TS=R+'/node_modules/.bin/tree-sitter'
name=json.load(open(f'{R}/packages/{lang}/.smtree/src/grammar.json'))['name']
files=sorted(os.path.join(d,f) for d,_,fs in os.walk(root) for f in fs if f.endswith('.'+ext) and os.path.getsize(os.path.join(d,f))<200000)
random.Random(3).shuffle(files); files=files[:limit]; os.makedirs(D+'/w',exist_ok=True)
def parse(d,fs,i):
    l=f'{D}/w/{new}-{d}-{i}.txt'; open(l,'w').write('\n'.join(fs))
    r=subprocess.run([TS,'parse','--lib-path',f'{D}/{d}/{name}.dylib','--lang-name',name,'--paths',l],capture_output=True,text=True,cwd=D)
    out=[]
    for x in r.stdout.split('\n'):
        if x.startswith('('): out.append([x])
        elif out and x.startswith(' '): out[-1].append(x)
    return [collections.Counter(re.search(r'\((\w+) \[',x).group(1) for x in t if re.search(r'\((\w+) \[',x)) for t in out]
ch=[files[i:i+40] for i in range(0,len(files),40)]; c=collections.Counter(); ex=[]
with cf.ThreadPoolExecutor(3) as p:
    for fs,(a,b) in zip(ch,p.map(lambda i:(parse('old-'+lang,ch[i],i),parse(new,ch[i],i)),range(len(ch)))):
        if len(a)!=len(fs) or len(b)!=len(fs): c['chunks that failed']+=1; continue
        for f,x,y in zip(fs,a,b):
            c['files']+=1; c['wrappers before']+=sum(x[w] for w in wr); c['wrappers now']+=sum(y[w] for w in wr); c['errors before']+=x['ERROR']; c['errors now']+=y['ERROR']
            for w in wr: x.pop(w,0); y.pop(w,0)
            if x!=y: c['other nodes differ']+=1; ex.append((f.replace(root,''),dict((x-y)+(y-x))))
print(new,dict(c)); [print('   ',e[0],dict(list(e[1].items())[:5])) for e in ex[:4]]
