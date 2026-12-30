# On this branch only: runs changed-tree-walk.mjs in place of the flat profile,
# since the benchmark workflow starts one of its fixed scripts. Not to merge.
# Usage: python3 run-phase-flat.py <out-dir> <grammar,...> <name>=<tree>[@<storage>]...
import argparse, os, subprocess, sys
from pathlib import Path

out = Path(sys.argv[1]).resolve()
out.mkdir(parents=True, exist_ok=True)
trees = dict(arg.split('=', 1) for arg in sys.argv[3:])
tree = Path(trees['feature'].partition('@')[0]).resolve()
sources = {'python': argparse.__file__, 'typescript': tree / 'packages/common/src/query.ts', 'rust': tree / 'rust/crates/sittir-core/src/engine.rs'}
probe = Path(__file__).resolve().parent / 'changed-tree-walk.mjs'
lines = []
for turn in range(3):
    for grammar, source in sources.items():
        for storage in ('object', 'arena') if turn % 2 == 0 else ('arena', 'object'):
            done = subprocess.run(['node', str(probe), str(tree), grammar, storage, str(source)], cwd=tree, env=dict(os.environ, NODE_ENV='production'), capture_output=True, text=True)
            if done.returncode:
                sys.stderr.write(done.stderr[-4000:])
                raise SystemExit(done.returncode)
            lines.append(done.stdout.strip().splitlines()[-1])
            print(lines[-1], flush=True)
(out / 'changed-tree-walk.jsonl').write_text('\n'.join(lines) + '\n')
