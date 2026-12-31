# On this branch only: splits what building in arena storage costs between the
# runtime JavaScript, the generated files and the native build of two trees,
# since the benchmark workflow starts one of its fixed scripts. Not to merge.
# Usage: python3 run-phase-flat.py <out-dir> <grammar,...> <name>=<tree>[@<storage>]...
import argparse, json, os, statistics, subprocess, sys
from pathlib import Path

TURNS = int(os.environ.get('TURNS') or 20)
out = Path(sys.argv[1]).resolve()
out.mkdir(parents=True, exist_ok=True)
trees = {name: Path(tree.partition('@')[0]).resolve() for name, tree in (arg.split('=', 1) for arg in sys.argv[3:])}
base, feature = trees['base'], trees['feature']
sources = {'python': argparse.__file__, 'typescript': feature / 'packages/common/src/query.ts', 'rust': feature / 'rust/crates/sittir-core/src/engine.rs'}
probe = Path(__file__).resolve().parent / 'build-only.mjs'

# The base's addon has no search over several parts. Nothing here runs one, so every run of the feature's JavaScript goes without the check for it.
engine = feature / 'packages/common/dist/engine.js'
text = engine.read_text()
for old, new in (('arenaDescendantsOfEach === undefined ||', ''), ('arenaDescendantsOfEach.bind(engine)', 'arenaDescendantsOfEach?.bind(engine)')):
    if text.count(old) != 1: raise SystemExit(f'engine.js holds {old!r} {text.count(old)} times')
    text = text.replace(old, new)
engine.write_text(text)

def addon(tree, grammar):
    [found] = (tree / f'packages/{grammar}/native').glob(f'sittir-{grammar}.*.node')
    return found

# Every built package of the two trees trades places, the two that run from their sources whole, so each folder runs the other's JavaScript.
def traded(run):
    whole = [Path('packages/model'), Path('packages/types')]
    dists = whole + [path.relative_to(base) for path in sorted((base / 'packages').glob('*/dist')) if path.parent.relative_to(base) not in whole and (feature / path.relative_to(base)).is_dir()]
    def trade():
        for dist in dists:
            a, b, held = feature / dist, base / dist, (base / dist).with_name(dist.name + '-held')
            a.rename(held); b.rename(a); held.rename(b)
    trade()
    try: return run()
    finally: trade()

def timed(js, native, grammar, **more):
    env = dict(os.environ, **more, NODE_ENV='production', NAPI_RS_NATIVE_LIBRARY_PATH=str(addon(native, grammar)))
    done = subprocess.run(['node', str(probe), str(js), grammar, 'arena', str(sources[grammar])], cwd=js, env=env, capture_output=True, text=True)
    if done.returncode: return done.stderr[-1500:]
    return json.loads(done.stdout.strip().splitlines()[-1])['build']['alone']['median']

variants = {
    '1 base': lambda g: timed(base, base, g),
    '2 feature': lambda g: timed(feature, feature, g),
    '3 base js in the feature folder': lambda g: traded(lambda: timed(feature, base, g)),
    '4 feature js in the base folder': lambda g: traded(lambda: timed(base, feature, g)),
    '5 base, no query before': lambda g: timed(base, base, g, FRESH='1'),
    '6 feature, no query before': lambda g: timed(feature, feature, g, FRESH='1'),
    '7 base js in the feature folder, no query before': lambda g: traded(lambda: timed(feature, base, g, FRESH='1')),
    '8 feature js in the base folder, no query before': lambda g: traded(lambda: timed(base, feature, g, FRESH='1')),
}
times = {}
for turn in range(TURNS):
    order = list(variants)
    order = order[turn % len(order):] + order[:turn % len(order)]
    for grammar in sources:
        for name in order:
            took = variants[name](grammar)
            if isinstance(took, str): print('FAILED', name, grammar, took, flush=True); continue
            times.setdefault((grammar, name), []).append(took)
            print('ROW', json.dumps([grammar, name, turn, took]), flush=True)
for (grammar, name), held in sorted(times.items()):
    first = statistics.median(times[grammar, '1 base'])
    print('SUM', grammar, name, f'{statistics.median(held):.3f} [{min(held):.3f}-{max(held):.3f}] x{statistics.median(held) / first:.3f}', flush=True)
(out / 'build-split.json').write_text(json.dumps([[*key, held] for key, held in times.items()]))
