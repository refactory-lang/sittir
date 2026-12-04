# Usage: python3 run.py <out-dir> <name>=<tree>[@<storage>] <name>=<tree>[@<storage>]...
# The protocol of docs/reviews/2026-10-29-paired-backends.md over any number of
# versions, each a built tree read with one node storage (object unless named):
# ROUNDS rounds (five unless ROUNDS names a count) of every grammar's corpus
# worker, of its built-text worker (the validator's rebuild, in a process of
# its own so no corpus timing shares one with it) and of the Rust construction
# timing worker, ROUNDS rounds of the parsed long list alone in its own worker,
# then three rounds (fewer when ROUNDS is fewer) of the retained-memory worker,
# then as many rounds of every grammar's held-tree
# worker (held-worker.mjs) in each of its modes: kept and fully read, kept
# unread, and read then dropped without a release. Each round
# runs every version once in a fresh process; the order rotates by round and
# reverses on odd rounds. Each receipt records the one-minute load beside the
# process. With BUILT_PROFILE naming grammars, each version's built-text worker
# for each of them then runs once more under the CPU profiler, after every
# timed round, so no timed row runs profiled; its profile and result go to
# profiles/ beside the output directory, which the summary does not read.
# Every worker runs under a cap of half the machine's memory (rss_cap.py): one
# whose resident set passes it is killed, and the run stops naming the worker
# and the size it reached. Each receipt records the worker's peak resident set.
# With ROWS naming rows (summarize.py --rows takes the same names: corpus and
# built rows by name, construction rows as construction:<row>), the built-text
# worker runs only for built rows, the corpus worker only for the other corpus
# rows (corpus-batch.mjs, workersOf) and the Rust construction timing worker
# only for construction rows; no long list,
# retained-memory or held-tree worker runs, and the corpus worker skips the
# renders and edits none of the named rows times (corpus-batch.mjs,
# corpusPhasesOf).
import datetime, json, os, subprocess, sys
from pathlib import Path
from rss_cap import half_of_memory, run_capped

here = Path(__file__).resolve().parent
out = Path(sys.argv[1]).resolve()


def version(spec):
    tree, _, storage = spec.partition('@')
    return Path(tree).resolve(), storage or 'object'


versions = {k: version(v) for k, v in (a.split('=', 1) for a in sys.argv[2:])}
names = list(versions)
GRAMMARS = ['python', 'rust', 'typescript', 'regex', 'scm']
out.mkdir(parents=True, exist_ok=True)
receipts = []
start = datetime.datetime.now(datetime.timezone.utc).isoformat()
CAP = half_of_memory()
ROWS = os.environ.get('ROWS', '').split()
ROUNDS = int(os.environ.get('ROUNDS') or 5)
CONSTRUCTION_TIMED = not ROWS or any(row.startswith('construction:') for row in ROWS)


def workersOf(rows):
    script = f"const {{ workersOf }} = await import({json.dumps((here / 'corpus-batch.mjs').as_uri())}); console.log(JSON.stringify(workersOf({json.dumps(rows)})));"
    return json.loads(subprocess.run(['node', '--input-type=module', '-e', script], capture_output=True, text=True, check=True).stdout)


WORKERS = workersOf([row for row in ROWS if not row.startswith('construction:')]) if ROWS else {'corpus': True, 'built': True}


def now():
    return datetime.datetime.now(datetime.timezone.utc).isoformat()


def orderOf(index):
    k = index % len(names)
    order = names[k:] + names[:k]
    return order[::-1] if index % 2 else order


HELD_MODES = ['read', 'unread', 'dropped']


def overCap(label, run):
    if run.killed_at is not None:
        raise SystemExit(f'{label}: resident set reached {run.killed_at / 2**20:.0f} MiB, past the cap of {CAP / 2**20:.0f} MiB (half the machine\'s memory); killed')


def worker(name, phase, index, grammar=None, mode=None):
    label = f'{phase}-{grammar or "rust"}-{name}-{index}' if mode is None else f'{phase}-{mode}-{grammar}-{name}-{index}'
    tree, storage = versions[name]
    script = here / {'corpus': 'corpus-worker.mjs', 'built': 'built-worker.mjs', 'held': 'held-worker.mjs'}.get(phase, 'construction-worker.mjs')
    cmd = ['node', '--expose-gc', str(script), str(tree), grammar or phase, str(out / (label + '.json')), storage] + ([mode] if mode else [])
    load1 = os.getloadavg()[0]
    began = now()
    with (out / (label + '.stdout.txt')).open('w') as so, (out / (label + '.stderr.txt')).open('w') as se:
        run = run_capped(cmd, CAP, cwd=tree, env=dict(os.environ, NODE_ENV='production'), stdout=so, stderr=se)
    receipts.append({'version': name, 'nodeStorage': storage, 'phase': phase, 'mode': mode, 'round': index, 'grammar': grammar, 'load1': load1, 'start': began, 'end': now(), 'command': cmd, 'exitCode': run.returncode, 'peakRssBytes': run.peak, 'result': label + '.json'})
    (out / 'receipts.json').write_text(json.dumps(receipts, indent=2) + '\n')
    print(label, run.returncode, f'load1={load1:.2f}', flush=True)
    overCap(label, run)
    if run.returncode:
        sys.stderr.write((out / (label + '.stderr.txt')).read_text())
        raise SystemExit(run.returncode)


for index in range(ROUNDS):
    order = orderOf(index)
    for grammar in GRAMMARS:
        for name in order if WORKERS['corpus'] else []:
            worker(name, 'corpus', index, grammar)
        for name in order if WORKERS['built'] else []:
            worker(name, 'built', index, grammar)
    for name in order if CONSTRUCTION_TIMED else []:
        worker(name, 'timing', index)
for index in range(0 if ROWS else ROUNDS):
    for name in orderOf(index):
        worker(name, 'list', index)
for index in range(0 if ROWS else min(3, ROUNDS)):
    for name in orderOf(index):
        worker(name, 'memory', index)
for index in range(0 if ROWS else min(3, ROUNDS)):
    for mode in HELD_MODES:
        for grammar in GRAMMARS:
            for name in orderOf(index):
                worker(name, 'held', index, grammar, mode)
(out / 'complete.json').write_text(json.dumps({'start': start, 'end': now(), 'workers': len(receipts), 'versions': {k: {'tree': str(t), 'nodeStorage': s} for k, (t, s) in versions.items()}}, indent=2) + '\n')


def profiled(name, grammar):
    tree, storage = versions[name]
    into = out.parent / 'profiles' / f'built-{grammar}-{name}'
    into.mkdir(parents=True, exist_ok=True)
    cmd = ['node', '--expose-gc', '--cpu-prof', '--cpu-prof-interval', '50', '--cpu-prof-dir', str(into), str(here / 'built-worker.mjs'), str(tree), grammar, str(into / 'result.json'), storage]
    with (into / 'stdout.txt').open('w') as so, (into / 'stderr.txt').open('w') as se:
        run = run_capped(cmd, CAP, cwd=tree, env=dict(os.environ, NODE_ENV='production'), stdout=so, stderr=se)
    print(f'built-{grammar}-{name} profiled', run.returncode, flush=True)
    overCap(f'built-{grammar}-{name} profiled', run)


for grammar in os.environ.get('BUILT_PROFILE', '').split():
    for name in names:
        profiled(name, grammar)
