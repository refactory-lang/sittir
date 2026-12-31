# On this branch only: times what building in arena storage costs in each of
# several commits, with no query run before and V8's young heap held at one size, since the benchmark workflow
# starts one of its fixed scripts. Not to merge.
# Usage: python3 run-phase-flat.py <out-dir> <grammar,...> <name>=<tree>[@<storage>]...
import argparse, json, os, random, statistics, subprocess, sys
from pathlib import Path

TURNS = int(os.environ.get('TURNS') or 30)
out = Path(sys.argv[1]).resolve()
out.mkdir(parents=True, exist_ok=True)
trees = {name: Path(tree.partition('@')[0]).resolve() for name, tree in (arg.split('=', 1) for arg in sys.argv[3:])}
feature = trees['feature']
sources = {'python': argparse.__file__, 'typescript': feature / 'packages/common/src/query.ts', 'rust': feature / 'rust/crates/sittir-core/src/engine.rs'}
sources = {grammar: sources[grammar] for grammar in sys.argv[2].split(',')}
probe = Path(__file__).resolve().parent / 'build-only.mjs'
# The merge base a second time: what two runs of the same tree differ by.
versions = {**trees, 'base-again': trees['base']}

def timed(tree, grammar):
    [addon] = (tree / f'packages/{grammar}/native').glob(f'sittir-{grammar}.*.node')
    env = dict(os.environ, FRESH='1', NODE_ENV='production', NAPI_RS_NATIVE_LIBRARY_PATH=str(addon))
    done = subprocess.run(['node', '--min-semi-space-size=16', '--max-semi-space-size=16', str(probe), str(tree), grammar, 'arena', str(sources[grammar])], cwd=tree, env=env, capture_output=True, text=True)
    if done.returncode: return done.stderr[-1500:]
    return json.loads(done.stdout.strip().splitlines()[-1])['build']['alone']['median']

times = {}
for turn in range(TURNS):
    order = list(versions)
    order = order[turn % len(order):] + order[:turn % len(order)]
    if turn // len(order) % 2: order.reverse()
    for grammar in sources:
        for name in order:
            took = timed(versions[name], grammar)
            if isinstance(took, str): print('FAILED', name, grammar, took, flush=True); continue
            times[grammar, name, turn] = took
            print('ROW', json.dumps([grammar, name, turn, took]), flush=True)
random.seed(1)
def ratio(grammar, name, against):
    held = [times[grammar, name, t] / times[grammar, against, t] for t in range(TURNS) if (grammar, name, t) in times and (grammar, against, t) in times]
    if not held: return 'none'
    drawn = sorted(statistics.median(random.choices(held, k=len(held))) for _ in range(4000))
    return f'x{statistics.median(held):.3f} [{drawn[100]:.3f}-{drawn[3899]:.3f}]'
for grammar in sources:
    for name in versions:
        for against in ('base', 'oldmaster'):
            if against in versions and against != name: print('SUM', grammar, name, 'against', against, ratio(grammar, name, against), flush=True)
(out / 'build-commits.json').write_text(json.dumps([[*key, held] for key, held in times.items()]))
