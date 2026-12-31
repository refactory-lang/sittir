# On this branch only: runs built-tree-query.mjs in place of the flat profile,
# since the benchmark workflow starts one of its fixed scripts. Not to merge.
# Usage: python3 run-phase-flat.py <out-dir> <grammar,...> <name>=<tree>[@<storage>]...
import argparse, json, os, subprocess, sys
from pathlib import Path

out = Path(sys.argv[1]).resolve()
out.mkdir(parents=True, exist_ok=True)
trees = {name: Path(tree.partition('@')[0]).resolve() for name, tree in (arg.split('=', 1) for arg in sys.argv[3:])}
one = trees['feature']
sources = {'python': argparse.__file__, 'typescript': one / 'packages/common/src/query.ts', 'rust': one / 'rust/crates/sittir-core/src/engine.rs'}
probe = Path(__file__).resolve().parent / 'built-tree-query.mjs'
lines = []
for turn in range(5):
    for grammar, source in sources.items():
        runs = [(name, storage) for storage in ('object', 'arena') for name in trees]
        for name, storage in runs if turn % 2 == 0 else reversed(runs):
            done = subprocess.run(['node', str(probe), str(trees[name]), grammar, storage, str(source)], cwd=trees[name], env=dict(os.environ, NODE_ENV='production'), capture_output=True, text=True)
            if done.returncode:
                sys.stderr.write(done.stderr[-4000:])
                raise SystemExit(done.returncode)
            lines.append(json.dumps({'name': name, 'turn': turn, **json.loads(done.stdout.strip().splitlines()[-1])}))
            print(lines[-1], flush=True)
(out / 'built-tree-query.jsonl').write_text('\n'.join(lines) + '\n')
