import subprocess,sys,os,re,random,json,concurrent.futures as cf,collections
T,lang,new,ext,root,limit=sys.argv[1:7]; limit=int(limit)
R='/Users/pmouli/GitHub.nosync/refactory-lang/sittir'; TS=R+'/node_modules/.bin/tree-sitter'
name=json.load(open(f'{R}/packages/{lang}/.smtree/src/grammar.json'))['name']
files=sorted(os.path.join(d,f) for d,_,fs in os.walk(root) for f in fs if f.endswith('.'+ext) and os.path.getsize(os.path.join(d,f))<200000)
random.Random(7).shuffle(files); files=files[:limit]
ren={'binary_expression_assignment':'assignment_expression','binary_expression_augmented':'assignment_expression' if lang=='csharp' else 'compound_assignment_expr','unary_expression_deref':'unary_expression','unary_expression_operator':'unary_expression'} if len(sys.argv)<8 else {'unary_expression_deref':'unary_expression','unary_expression_operator':'unary_expression'}
rx=re.compile('|'.join(ren))
def parse(d,fs,i):
    lst=f'{T}/w/{lang}-{d}-{i}.txt'; open(lst,'w').write('\n'.join(fs))
    r=subprocess.run([TS,'parse','--lib-path',f'{T}/{d}/{name}.dylib','--lang-name',name,'--paths',lst],capture_output=True,text=True,cwd=T,timeout=150)
    out=[];cur=None
    for l in r.stdout.split('\n'):
        if l.startswith('('): cur=[l]; out.append(cur)
        elif cur is not None and l.startswith(' '): cur.append(l)
    return [rx.sub(lambda m:ren[m.group()],'\n'.join(x)) for x in out]
chunks=[files[i:i+40] for i in range(0,len(files),40)]
def pair(i): return parse('old-'+lang,chunks[i],i),parse(new,chunks[i],i)
st=collections.Counter(); diffs=[]
with cf.ThreadPoolExecutor(3) as ex:
    for i,(o,n) in enumerate(ex.map(pair,range(len(chunks)))):
        if not len(o)==len(n)==len(chunks[i]): st['chunk mismatch']+=1; print('chunk',i,len(o),len(n),len(chunks[i])); continue
        for f,a,b in zip(chunks[i],o,n):
            ea,eb='(ERROR' in a or 'MISSING' in a,'(ERROR' in b or 'MISSING' in b
            st['files']+=1; st['errors before']+=ea; st['errors now']+=eb; st['assignments']+=b.count('assignment_expression')
            if a!=b: st['tree differs']+=1; diffs.append((f,ea,eb,a,b))
print(lang,dict(st))
for f,ea,eb,a,b in diffs[:6]:
    A,B=a.split('\n'),b.split('\n'); k=next((j for j,(x,y) in enumerate(zip(A,B)) if x!=y),min(len(A),len(B))); row=int(re.search(r'\[(\d+),',(A+['[0,'])[k] if k<len(A) else '[0,').group(1))
    print('--',f.replace(root,''),'errors',ea,'->',eb,'line',row+1,':',open(f,encoding='utf-8-sig',errors='replace').read().split('\n')[row].strip()[:110]); print('   ',A[k].strip()[:100] if k<len(A) else '','  =>  ',B[k].strip()[:100] if k<len(B) else '')
