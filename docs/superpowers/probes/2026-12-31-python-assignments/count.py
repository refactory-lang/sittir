import ast,os,sys,collections
root=os.path.dirname(os.__file__); c=collections.Counter()
files=[os.path.join(d,f) for d,_,fs in os.walk(root) for f in fs if f.endswith('.py') and '/test' not in d and 'site-packages' not in d][:900]
class V(ast.NodeVisitor):
    def __init__(s): s.scopes=[set()]; s.kinds=['module']
    def scope(s,n,k):
        names=set()
        if k=='function': names={a.arg for a in n.args.args+n.args.kwonlyargs+n.args.posonlyargs}
        s.scopes.append(names); s.kinds.append(k); s.generic_visit(n); s.scopes.pop(); s.kinds.pop()
    def visit_FunctionDef(s,n): s.scope(n,'function')
    visit_AsyncFunctionDef=visit_FunctionDef
    def visit_ClassDef(s,n): s.scope(n,'class')
    def visit_Assign(s,n):
        s.generic_visit(n)
        c['all']+=1
        if len(n.targets)>1: c['chained x = y = a']+=1
        t=n.targets[0]
        if isinstance(t,ast.Name):
            first=t.id not in s.scopes[-1]; c[('name, first in its scope: ' if first else 'name, assigned again: ')]+=1; c['   in a '+s.kinds[-1]+(' first' if first else ' again')]+=1; s.scopes[-1].add(t.id)
            if t.id.isupper(): c['name in capitals']+=1
        else: c['no name: '+type(t).__name__]+=1
    def visit_AnnAssign(s,n): s.generic_visit(n); c['typed x: T = a']+=1; isinstance(n.target,ast.Name) and s.scopes[-1].add(n.target.id)
for f in files:
    try: V().visit(ast.parse(open(f,encoding='utf8',errors='replace').read()))
    except (SyntaxError,ValueError): pass
for k,v in c.most_common(): print(f'{v:7} {v/c["all"]:.0%} {k}')
