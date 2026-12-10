# Usage: python3 -I fetch-corpora.py <out-dir> [<grammar>]
#        python3 -I fetch-corpora.py --grammars '<grammar> ...'
# Fetches each repository corpora.json pins (or only the one <grammar>'s corpus
# comes from), at its pinned commit, into a bare
# repository under <out-dir> and writes the corpus out of its objects: every
# tracked regular file with one of the pin's extensions, outside node_modules,
# that ends in none of the pin's excluded suffixes. A corpus over CAP bytes
# keeps every k-th of those files in path order, k the least that brings it
# under. A file that is not UTF-8, or whose path differs only in case from an
# earlier one, is left out and recorded. Nothing is checked out, installed,
# built or run from a repository; a path that is absolute, climbs out of the
# corpus or is not a regular file is never written. Writes <out-dir>/<name>/<path>
# for each file and <out-dir>/<name>.json (the pin, the stride, the license file
# at the pin, every file's path, bytes and sha256, and what was skipped), then
# removes the bare repository. A pin with derivedFrom is derived from another
# corpus, not fetched. --grammars prints the named grammars, or every pinned one
# when none is named, as a GitHub Actions output: grammars=<JSON array>.
import hashlib, json, shutil, subprocess, sys
from pathlib import Path, PurePosixPath

here = Path(__file__).resolve().parent
CAP = 25_000_000
LICENSES = ('LICENSE', 'LICENSE.md', 'LICENSE.txt', 'COPYING')


def git(repo, *args, **kw):
    return subprocess.run(['git', '-C', str(repo), '-c', 'core.hooksPath=/dev/null', *args], check=True, capture_output=True, **kw).stdout


def kept(path, extensions, exclude):
    parts = PurePosixPath(path).parts
    return path.endswith(tuple(extensions)) and not path.endswith(tuple(exclude)) and 'node_modules' not in parts and '..' not in parts and not path.startswith('/')


def stride(sizes, cap):
    k = 1
    while k < len(sizes) and sum(sizes[::k]) > cap:
        k += 1
    return k


def license_file(root):
    return next((name for wanted in LICENSES for name in sorted(root) if name.casefold() == wanted.casefold()), None)


def pins_for(pins, grammar):
    wanted = [pin for pin in pins if grammar in (None, pin['grammar'])]
    sources = {pin['derivedFrom'] for pin in wanted if 'derivedFrom' in pin}
    return [pin for pin in pins if 'derivedFrom' not in pin and (pin in wanted or pin['name'] in sources)]


def selected(pins, names):
    pinned = [pin['grammar'] for pin in pins]
    chosen = names.split()
    unknown = [name for name in chosen if name not in pinned]
    if unknown:
        raise SystemExit(f"no corpus is pinned for: {', '.join(unknown)}")
    return chosen or pinned


def write_corpus(corpus, blobs):
    files = []
    skipped = []
    written = {}
    for path, data in blobs:
        try:
            data.decode('utf-8')
        except UnicodeDecodeError:
            skipped.append({'path': path, 'reason': 'not UTF-8'})
            continue
        first = written.setdefault(path.casefold(), path)
        if first != path:
            skipped.append({'path': path, 'reason': f'case collision with {first}'})
            continue
        target = corpus.joinpath(*PurePosixPath(path).parts)
        assert target.resolve().is_relative_to(corpus), f'{path}: outside the corpus'
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        files.append({'path': path, 'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest()})
    return files, skipped


def read_blobs(bare, entries):
    batch = git(bare, 'cat-file', '--batch', input=''.join(f'{sha}\n' for _, sha, _ in entries).encode())
    at = 0
    for path, sha, size in entries:
        header_end = batch.index(b'\n', at)
        assert batch[at:header_end].decode().split() == [sha, 'blob', str(size)], f'{path}: read {batch[at:header_end]!r}'
        yield path, batch[header_end + 1:header_end + 1 + size]
        at = header_end + 1 + size + 1


def fetch(pin, out):
    name, commit = pin['name'], pin['commit']
    bare = out / f'{name}.git'
    corpus = out / name
    shutil.rmtree(bare, ignore_errors=True)
    shutil.rmtree(corpus, ignore_errors=True)
    subprocess.run(['git', 'init', '-q', '--bare', str(bare)], check=True)
    git(bare, 'fetch', '-q', '--depth', '1', '--no-tags', pin['url'], commit)
    fetched = git(bare, 'rev-parse', 'FETCH_HEAD').decode().strip()
    assert fetched == commit, f'{name}: fetched {fetched}, pinned {commit}'
    entries = []
    root = set()
    for entry in git(bare, 'ls-tree', '-r', '-l', '-z', '--full-tree', commit).split(b'\0'):
        if not entry:
            continue
        meta, path = entry.decode().split('\t', 1)
        mode, kind, sha, size = meta.split()
        if kind == 'blob' and mode in ('100644', '100755'):
            if '/' not in path:
                root.add(path)
            if kept(path, pin['extensions'], pin['exclude']):
                entries.append((path, sha, int(size)))
    entries.sort()
    every = stride([size for _, _, size in entries], CAP)
    files, skipped = write_corpus(corpus, read_blobs(bare, entries[::every]))
    shutil.rmtree(bare)
    rule = f"tracked regular {', '.join(pin['extensions'])} files outside node_modules"
    if pin['exclude']:
        rule += f", except {', '.join(pin['exclude'])} files"
    if every > 1:
        rule += f'; every {every}th in path order, to stay within {CAP} bytes'
    manifest = {**pin, 'rule': rule, 'stride': every, 'licenseFile': license_file(root), 'files': files, 'skipped': skipped}
    (out / f'{name}.json').write_text(json.dumps(manifest, indent=1) + '\n')
    print(f"{name} {commit[:12]}: {len(files)} files, {sum(f['bytes'] for f in files) / 2**20:.2f} MiB, stride {every}, {len(skipped)} skipped", flush=True)


if __name__ == '__main__':
    pins = json.loads((here / 'corpora.json').read_text())
    if sys.argv[1] == '--grammars':
        print(f'grammars={json.dumps(selected(pins, sys.argv[2]))}')
        raise SystemExit
    out = Path(sys.argv[1]).resolve()
    out.mkdir(parents=True, exist_ok=True)
    for pin in pins_for(pins, sys.argv[2] if len(sys.argv) > 2 else None):
        fetch(pin, out)
