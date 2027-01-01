"""How often C#'s naming convention tells a class's base class from an interface.

python3 -I first-base.py <folder> <repo> [<repo> ...]

Reads every .cs file of the repos in the folder, notes which names they declare as a class or an interface, and compares
the first entry of every class's base list with what the name alone says. It reads the text, not a syntax tree: comments,
strings and directives are taken out first. A name that is declared as both, or as neither, is counted apart.
"""
import collections
import os
import re
import sys

PATTERNS = {
    'I and a capital': re.compile(r'I[A-Z]'),
    'exactly two capitals at the start, the first an I': re.compile(r'I[A-Z]([^A-Z]|$)'),
}
NOISE = re.compile(r'/\*.*?\*/|//[^\n]*|@"(?:[^"]|"")*"|"(?:\\.|[^"\\\n])*"|^\s*#[^\n]*', re.S | re.M)
DECLARATION = re.compile(r'\b(class|interface|record\s+class|record\s+struct|record|struct)\s+(\w+)\s*')


def past(text, at, opening, closing):
    depth = 0
    while at < len(text):
        depth += (text[at] == opening) - (text[at] == closing)
        at += 1
        if depth == 0:
            break
    return at


def space(text, at):
    while at < len(text) and text[at].isspace():
        at += 1
    return at


def first_entry(text, at):
    depth, end = 0, at
    while end < len(text) and not (depth == 0 and text[end] in ',{;'):
        depth += (text[end] in '<([') - (text[end] in '>)]')
        end += 1
    return re.split(r'\bwhere\b', text[at:end])[0].strip()


declared, entries = collections.defaultdict(set), []
folder, repos = sys.argv[1], sys.argv[2:]
for repo in repos:
    for place, folders, files in os.walk(os.path.join(folder, repo)):
        folders[:] = [name for name in folders if name != '.git']
        for file in files:
            path = os.path.join(place, file)
            if not file.endswith('.cs') or os.path.islink(path):
                continue
            text = NOISE.sub(' ', open(path, encoding='utf8', errors='replace').read())
            for found in DECLARATION.finditer(text):
                kind = 'struct' if 'struct' in found[1] else 'interface' if found[1] == 'interface' else 'class'
                at = found.end()
                if text[at:at + 1] == '<':
                    at = past(text, at, '<', '>')
                at = space(text, at)
                if text[at:at + 1] == '(':
                    at = space(text, past(text, at, '(', ')'))
                if text[at:at + 1] not in tuple('{:;w'):
                    continue
                declared[found[2]].add(kind)
                if kind != 'class' or text[at] != ':':
                    continue
                entry = first_entry(text, at + 1)
                name = re.split(r'\.|::', re.sub(r'[<(].*$', '', entry, flags=re.S))[-1].strip()
                if re.fullmatch(r'\w+', name):
                    entries.append((name, entry.endswith(')')))

plain = [name for name, arguments in entries if not arguments]
known = [(name, next(iter(kinds))) for name in plain if len(kinds := declared[name] & {'class', 'interface'}) == 1]
count = collections.Counter(kind for _, kind in known)
print(f'{len(entries)} classes with a base list, {len(entries) - len(plain)} of them with arguments on the first entry')
print(f"first entry known: {len(known)} ({count['class']} classes, {count['interface']} interfaces)")
for label, pattern in PATTERNS.items():
    wrong = collections.Counter((kind, name) for name, kind in known if (kind == 'interface') != bool(pattern.match(name)))
    print(f'{label}: wrong for {sum(wrong.values())}', *(f'{times} x {name}, {kind}' for (kind, name), times in wrong.most_common()), sep='\n  ')
