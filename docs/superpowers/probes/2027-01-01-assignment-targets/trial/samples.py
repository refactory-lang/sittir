import subprocess,sys,concurrent.futures as cf
T=sys.argv[1]; TS='/Users/pmouli/GitHub.nosync/refactory-lang/sittir/node_modules/.bin/tree-sitter'
cs=lambda s:'class K { void f() { %s } }'%s
C=[('a = b;',1),('a += b;',1),('a.b = c;',1),('a[0] = c;',1),('this = c;',1),('(a) = c;',1),('(a)++;',1),('*p = 5;',1),('*(int*)p = 5;',1),('a?.b = c;',1),('a?.b += c;',1),('a?[0] = c;',1),('(a, b) = t;',1),('(var a, b) = t;',1),('var (a, b) = t;',1),('f() = 1;',1),('f()++;',1),('checked(a)++;',1),('a!++;',1),('a++;',1),('--a.b;',1),('a[0]++;',1),('x = a++ + b;',1),('x = -a++;',1),('A<B> c = d;',1),('a ??= b;',1),('x = y = z;',1),('x = a ? b : c;',1),('g(e => e.x += null);',1),('g(() => x = y);',1),('x = a ? b : c = d;',1),('x ??= y = z;',1),('(a, b) += t;',0),('1++;',0),('++1;',0),('a + b = c;',0),('-a = 1;',0),('a + b += c;',0),('new A() = 1;',0),('typeof(A)++;',0)]
R=[('a = b;',1),('a += b;',1),('*p = 1;',1),('*p -= 1;',1),('(a, b) = t;',1),('[a, b] = t;',1),('U(a, b) = u;',1),('S { a, .. } = s;',1),('_ = f();',1),('self.x = y;',1),('a[0].b = 1;',1),('*f() = 1;',1),('(a) = 1;',1),('a = b = c;',1),('a = b + c;',1),('g(|x| *x = 0);',1),('*a.b() = c;',1),('**a = b;',1),('return a = b;',1),('if let A(x) = b { }',1),('*self.0.a[1] += 2;',1),('if a == b { }',1),('let x = -a * b;',1),('a::B = 1;',1),('-a = 1;',0),('a + b = c;',0),('f() += 1;',0),('1 = a;',0),('(a, b) += t;',0),('&a = b;',0),('a as u8 = b;',0)]
def one(lang,d,name,ext,i,src):
    p=f'{T}/w/{lang}-{d}-{i}.{ext}'; open(p,'w').write(src)
    r=subprocess.run([TS,'parse','--lib-path',f'{T}/{d}/{name}.dylib','--lang-name',name,p],capture_output=True,text=True,cwd=T)
    return 'ERROR' not in r.stdout and 'MISSING' not in r.stdout and '(' in r.stdout
import json
nm=lambda l:json.load(open(f'/Users/pmouli/GitHub.nosync/refactory-lang/sittir/packages/{l}/.smtree/src/grammar.json'))['name']
with cf.ThreadPoolExecutor(6) as ex:
  for lang,cases,wrap,new,ext in [('csharp',C,cs,sys.argv[2],'cs'),('rust',R,lambda s:'fn f() { %s }'%s,sys.argv[3],'rs')]:
    n=nm(lang); f=[(s,want,ex.submit(one,lang,'old-'+lang,n,ext,i,wrap(s)),ex.submit(one,lang,new,n,ext,i,wrap(s))) for i,(s,want) in enumerate(cases)]
    print('==',lang)
    for s,want,o,w in f:
        o,w=o.result(),w.result(); w==bool(want) or print('  ', 'BAD', s.ljust(22),'before',['refused','parses'][o],'now',['refused','parses'][w])
