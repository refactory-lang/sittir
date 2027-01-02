import subprocess,sys,json,re
D,lang,new,ext,*files=sys.argv[1:]; R='/Users/pmouli/GitHub.nosync/refactory-lang/sittir'; TS=R+'/node_modules/.bin/tree-sitter'
name=json.load(open(f'{R}/packages/{lang}/.smtree/src/grammar.json'))['name']
for f in files:
    for d in ('old-'+lang,new):
        o=subprocess.run([TS,'parse','--lib-path',f'{D}/{d}/{name}.dylib','--lang-name',name,f],capture_output=True,text=True,cwd=D).stdout
        m=re.search(r'\((?:ERROR|MISSING)[^\[]*\[(\d+), (\d+)\]',o)
        if m: l=int(m[1]); print(d,f[-50:],'line',l+1,repr('\n'.join(open(f).read().split('\n')[max(0,l-1):l+2])[:260]))
