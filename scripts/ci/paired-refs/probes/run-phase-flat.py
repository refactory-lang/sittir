# On this branch only: which part of V8 decides whether a process builds in
# arena storage at the faster or the slower of its two speeds, since the
# benchmark workflow starts one of its fixed scripts. Not to merge.
# Usage: python3 run-phase-flat.py <out-dir> <grammar,...> <name>=<tree>[@<storage>]...
import argparse, json, os, re, statistics, subprocess, sys
from pathlib import Path

TURNS = int(os.environ.get('TURNS') or 24)
out = Path(sys.argv[1]).resolve()
(out / 'traces').mkdir(parents=True, exist_ok=True)
trees = {name: Path(tree.partition('@')[0]).resolve() for name, tree in (arg.split('=', 1) for arg in sys.argv[3:])}
feature = trees['feature']
sources = {'python': argparse.__file__, 'typescript': feature / 'packages/common/src/query.ts', 'rust': feature / 'rust/crates/sittir-core/src/engine.rs'}
sources = {grammar: sources[grammar] for grammar in sys.argv[2].split(',')}
probe = Path(__file__).resolve().parent / 'build-only.mjs'
flags = {
    'as it is': [],
    'traced': ['--trace-gc', '--trace-opt', '--trace-deopt'],
    'compiled on the main thread': ['--no-concurrent-recompilation'],
    'one semi-space size': ['--min-semi-space-size=16', '--max-semi-space-size=16'],
    'no maglev': ['--no-maglev'],
    'compiled ahead': ['--no-lazy'],
}

def timed(tree, grammar, how, turn, name):
    [addon] = (tree / f'packages/{grammar}/native').glob(f'sittir-{grammar}.*.node')
    env = dict(os.environ, FRESH='1', NODE_ENV='production', NAPI_RS_NATIVE_LIBRARY_PATH=str(addon))
    done = subprocess.run(['node', *flags[how], str(probe), str(tree), grammar, 'arena', str(sources[grammar])], cwd=tree, env=env, capture_output=True, text=True)
    if done.returncode: return done.stderr[-1500:]
    result = next(line for line in reversed(done.stdout.splitlines()) if line.startswith('{"grammar"'))
    if how == 'traced': (out / 'traces' / f'{grammar}-{name}-{turn}.log').write_text(done.stdout)
    return json.loads(result)['build']['alone']['median']

runs = [(name, how) for how in flags for name in ('base', 'feature')]
times = {}
for turn in range(TURNS):
    order = runs[turn % len(runs):] + runs[:turn % len(runs)]
    if turn // len(runs) % 2: order.reverse()
    for grammar in sources:
        for name, how in order:
            took = timed(trees[name], grammar, how, turn, name)
            if isinstance(took, str): print('FAILED', name, how, grammar, took, flush=True); continue
            times.setdefault((grammar, how, name), []).append(took)
for (grammar, how, name), held in times.items():
    print('SUM', grammar, how, name, f'{statistics.median(held):.2f} |', ' '.join(f'{took:.2f}' for took in sorted(held)), flush=True)
(out / 'build-flags.json').write_text(json.dumps([[*key, held] for key, held in times.items()]))
