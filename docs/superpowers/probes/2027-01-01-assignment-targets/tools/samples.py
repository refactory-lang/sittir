"""samples.py <targets|nodes> [<checkout>]: what a prototype's parsers must take and must refuse.
Prints each sample that comes out the other way, then a count per language."""
import concurrent.futures as cf, json, os, subprocess, sys, tempfile
which, repo = sys.argv[1], os.path.abspath(sys.argv[2] if len(sys.argv) > 2 else '.')
body = {'csharp': 'class K { void f() { %s } }', 'rust': 'fn f() { %s }', 'go': 'package p\nfunc f() { %s }', 'java': 'class K { void f() { %s } }', 'typescript': '%s', 'python': '%s\n'}
ext = {'csharp': 'cs', 'rust': 'rs', 'go': 'go', 'java': 'java', 'typescript': 'ts', 'python': 'py'}
TARGETS = {
    'csharp': ('(a)++;|*(int*)p = 5;|a?.b = c;|a?[0] = c;|(var a, b) = t;|f() = 1;|checked(a)++;|a!++;|x = -a++;|x = y = z;|g(e => e.x += null);|x = a ? b : c = d;|x = [.. a];', '(a, b) += t;|1++;|++1;|a + b = c;|-a = 1;|new A() = 1;|typeof(A)++;'),
    'rust': ('*p -= 1;|**a = b;|*a.b() = c;|(a, b) = t;|[a, b] = t;|U(a, b) = u;|_ = f();|self.x = y;|g(|x| *x = 0);|return a = b;', '-a = 1;|a + b = c;|f() += 1;|1 = a;|(a, b) += t;|&a = b;|a as u8 = b;'),
    'go': ('*p--|*p++|(*p)--|a, b.c, d[i] = 1, 2, 3|for k, v = range m {}|f().x = 1|for iota := 0; ; iota++ {}', 'f()++|a, g() = 1, 2|-a += 1|f(a = b)'),
    'java': ('--a.b;|(a)++;|a[i] += 1;', 'f()++;|++1;|a.f() += 1;|a++++;'),
    'typescript': ('--a.b;|(a)++;|a!++;|f().x++;|await++;|x = a++ + b;', 'f()++;|++1;'),
    'python': ('a.b += 1|a[0] += 1|(a) += 1|a, b = t', 'a, b += 1|f() += 1'),
}
whole = lambda rows: [('%s', r) for r in rows]
NODES = {
    'python': (['@d\ndef f(): pass\n', '@a\n@b(1)\nclass C:\n    @property\n    def x(self): pass\n', '@d\nasync def f(): pass\n', '# c\n@d\n# e\ndef f(): pass\n'], ['@d\nx = 1\n', '@d\n']),
    'typescript': (['declare function f(): void;\n', 'declare global { interface I {} }\n', 'declare module "m" { global { let x: number; } }\n', 'export declare const x: number;\n', 'class C { @d m() {} @d get x() { return 1; } @d() static set y(v) {} @a @b n(): void {} }\n', 'class A { get y() { return 1; } }\n', 'class A { x = 1; m() { } }\n', 'export @d class A {}\n', '@d export class A {}\n', 'x = { m() {}, get y() { return 1; } };\n'], ['x = { @d m() {} };\n', 'declare declare const x: number;\n', 'declare using y = f();\n', 'if (x) declare const y: number;\n']),
    'rust': (['#[test]\nfn f() {}\n', '#![allow(x)]\nstruct S;\n', 'struct S { #[a] #[b] pub x: u8 }\n', 'enum E { #[a] A, B }\n', 'fn f() { #[cfg(x)] a; }\n', 'fn f() { #[cfg(x)] { a } }\n', 'fn f() { #[cfg(x)] if a {} b }\n', 'fn f() -> u8 { #[cfg(x)] 1 }\n', 'impl S { #[a] fn f() {} }\n', '#[a] m! {}\n', 'fn f() { #[a] let x = 1; }\n'], ['fn f() { #[a] }\n', 'struct S { #[a] }\n']),
}
def split(row, lang):
    return row.replace('g(|x| *x', 'g(\0x\0 *x').split('|')
def rows():
    if which == 'nodes':
        return [(l, s, s, w) for l, (ok, no) in NODES.items() for w, part in ((True, ok), (False, no)) for s in part]
    return [(l, s.replace('\0', '|'), body[l] % s.replace('\0', '|'), w) for l, (ok, no) in TARGETS.items() for w, part in ((True, ok), (False, no)) for s in split(part, l)]
W = tempfile.mkdtemp(); TS = f'{repo}/node_modules/.bin/tree-sitter'
def build(l):
    s = f'{repo}/packages/{l}/.smtree/src'; n = json.load(open(f'{s}/grammar.json'))['name']
    subprocess.run(['cc', '-O0', '-shared', '-fPIC', '-undefined', 'dynamic_lookup', '-I', s, '-o', f'{W}/{n}.dylib', f'{s}/parser.c', f'{s}/scanner.c'], check=True, stderr=subprocess.DEVNULL); return n
def parses(item):
    i, (l, _, text, _) = item; p = f'{W}/{i}.{ext[l]}'; open(p, 'w').write(text)
    o = subprocess.run([TS, 'parse', '--lib-path', f'{W}/{names[l]}.dylib', '--lang-name', names[l], p], capture_output=True, text=True, cwd=W).stdout
    return o.startswith('(') and 'ERROR' not in o and 'MISSING' not in o
all_ = rows(); langs = list(dict.fromkeys(r[0] for r in all_))
with cf.ThreadPoolExecutor(4) as ex:
    names = dict(zip(langs, ex.map(build, langs))); got = list(ex.map(parses, enumerate(all_)))
for l in langs:
    mine = [(r, g) for r, g in zip(all_, got) if r[0] == l]; bad = [(r, g) for r, g in mine if g != r[3]]
    print(l, f'{len(mine) - len(bad)} of {len(mine)} as wanted'); [print('   ', repr(r[1]), 'parses' if g else 'is refused') for r, g in bad]
