# Usage: python3 summarize.py <out-dir> <earlier-summary.json> [<bar>] [--identity <tree>] [--rows '<row> ...']
# Reads <out-dir>/refs.json (resolve-refs.sh), the workers' results under
# <out-dir>/runs, each tree's fingerprint (<out-dir>/before-<tree>.json) and
# the build path every tree was built on (build-path.mjs place and check).
# Each grammar's built-text rows come from its built worker (built-worker.mjs),
# every time its samples hold, in their order (the leaf split's included), and
# its other corpus rows from its corpus worker.
# The versions are base, master, feature and each candidate in object storage,
# in arena storage (<tree>-arena), or both, as the receipts name them; with
# arena storage alone, the identity tree and base are their arena versions.
# Each worker's rounds are the rounds its receipts name. Base is left
# out when refs.json finds its code equal to master's (baseCodeEqualsMaster);
# master then stands for base in every comparison, the identity included, and
# the summary says so. A run without base and without that fact is refused. A
# candidate is compared with base and with feature in the same storage, and
# the headline pairs compare arena with arena; a cross-storage pair is
# labelled. master/base and master-arena/base-arena are each storage's null
# pair, held to no bar. Every ratio is the median of the per-round ratios of
# process medians, with a seeded bootstrap 95% range of that median, beside
# the earlier summary's feature/master. Pipeline ratios against base above
# <bar> (default 1.10) are listed. Every version's render of each corpus
# entry, its edit of each member key and each construction case's hashes must
# equal the identity tree's (default base), or base's for an entry where the
# identity tree differs from base. Those entries are listed by grammar, entry
# and key without failing, with how many of them each version holds at the
# identity tree and at base. A tree read in arena storage must equal the same
# tree in object storage on every entry, and every round of a version must
# hold its round 0's hashes, so round 0's counts stand for every round.
# Writes summary.json and summary.md into <out-dir>, appends the Markdown to
# $GITHUB_STEP_SUMMARY when it is set, and exits 1 when any version holds
# another value, naming its entries and keys. With --rows naming rows (a
# run whose ROWS named them, run.py): corpus and built rows by their names,
# construction rows as construction:<row>, the summary holds those rows
# alone, in the order the workers time them, reads only the workers the
# receipts name and no long list, retained-memory or held-tree worker, and
# does not compare renders and edits the corpus worker skipped.
import argparse, json, os, random, statistics, sys
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument('out')
parser.add_argument('earlier')
parser.add_argument('bar', nargs='?', type=float, default=1.10)
parser.add_argument('--identity', default='base')
parser.add_argument('--rows', default='')
args = parser.parse_args()
out = Path(args.out).resolve()
runs = out / 'runs'
earlier = json.loads(Path(args.earlier).read_text())
BAR = args.bar
IDENTITY = args.identity
ROWS = args.rows.split()
refs = json.loads((out / 'refs.json').read_text())
median = statistics.median
read = lambda name: json.loads((runs / name).read_text())
receipts = read('receipts.json')
def caches_line(machine):
    caches = machine.get('caches')
    if not caches:
        return ''
    return f", caches L1d {caches['l1d']}, L1i {caches['l1i']}, L2 {caches['l2']}, L3 {caches['l3']}"
CANDIDATES = list(refs.get('candidates', {}))
treeOf = lambda v: v.removesuffix('-arena')
storageOf = lambda v: 'arena' if v.endswith('-arena') else 'object'
baseMeasured = any(treeOf(r['version']) == 'base' for r in receipts)
assert baseMeasured or refs['baseCodeEqualsMaster'], "base was not measured, yet its code differs from master's"
BASE = 'base' if baseMeasured else 'master'
TREES = (['base'] if baseMeasured else []) + ['master', 'feature'] + CANDIDATES
VERSIONS = [v for t in TREES for v in [t, t + '-arena'] if any(r['version'] == v for r in receipts)]
NULL_PAIRS = [('master', 'base'), ('master-arena', 'base-arena')]
LIKE_FOR_LIKE = [('feature', BASE), ('feature-arena', BASE + '-arena')] + NULL_PAIRS + [('feature', 'master')] + [p for c in CANDIDATES for p in [(c, BASE), (c + '-arena', BASE + '-arena'), (c, 'feature'), (c + '-arena', 'feature-arena')]]
CROSS_STORAGE = [('feature-arena', BASE), ('feature-arena', 'master')] + [(c + '-arena', BASE) for c in CANDIDATES]
PAIRS = [(a, b) for a, b in dict.fromkeys(LIKE_FOR_LIKE + CROSS_STORAGE) if a in VERSIONS and b in VERSIONS]
AGAINST_BASE = [(a, b) for a, b in PAIRS if b in (BASE, BASE + '-arena') and (a, b) not in NULL_PAIRS and storageOf(a) == storageOf(b)]
GRAMMARS = ['python', 'rust', 'typescript', 'regex', 'scm']
RAN = {r['phase'] for r in receipts}
roundCount = lambda *phases: 1 + max((r['round'] for r in receipts if r['phase'] in phases), default=-1)
ROUNDS = roundCount('corpus', 'built', 'timing')
NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']
if IDENTITY == 'base':
    IDENTITY = BASE
assert IDENTITY in TREES, f"identity {IDENTITY} is none of {', '.join(TREES)}"
versionOf = lambda tree: tree if tree in VERSIONS else tree + '-arena'
IDENTITY_VERSION, BASE_VERSION = versionOf(IDENTITY), versionOf(BASE)


def interval(values, seed=20261029):
    rng = random.Random(seed)
    draws = sorted(median(rng.choices(values, k=len(values))) for _ in range(5000))
    return [draws[int(.025 * len(draws))], draws[int(.975 * len(draws))]]


def ratio(num, den):
    paired = [n / d for n, d in zip(num, den)]
    return {'ratio': median(paired), 'range95': interval(paired), 'paired': paired}


def pairs(med):
    return {f'{a}/{b}': {ph: ratio(med[a][ph], med[b][ph]) for ph in med[a] if ph != 'releaseMs'} for a, b in PAIRS}


def phase(sample, ph):
    if ph == 'matchedPipelineMs':
        return sample['pipelineMs']
    if ph == 'releaseMs':
        return sample.get('releaseMs', 0)
    if ph == 'editReleaseMs':
        return sample['editMs'] + sample.get('releaseMs', 0)
    return sample[ph]


BUILT_PHASES = [ph for ph in read(f'built-{GRAMMARS[0]}-{VERSIONS[0]}-0.json')['samples'][0] if ph.endswith('Ms')] if 'built' in RAN else []
CORPUS_PHASES = (['pipelineMs', 'matchedPipelineMs', 'parseMs', 'renderMs', 'editMs', 'releaseMs', 'editReleaseMs', 'queryMs', 'wholeReadMs', 'textReadMs', 'textRereadMs', 'nonAsciiTextReadMs', 'nonAsciiTextRereadMs'] if 'corpus' in RAN else []) + BUILT_PHASES
samplesOf = lambda x, ph: x['samplesMatched'] if ph == 'matchedPipelineMs' else x['samples']
CONSTRUCTION_PHASES = ['pipelineMs', 'buildMs', 'renderMs', 'editMs', 'releaseMs', 'editReleaseMs']
LONG_LIST_PHASES = ['editMs', 'renderMs', 'releaseMs', 'editReleaseMs']
LONG_LIST_PAIRS = [(a, b) for a, b in dict.fromkeys(PAIRS + [(f'{t}-arena', t) for t in TREES] + [('feature-arena', 'master-arena')]) if a in VERSIONS and b in VERSIONS]
CONSTRUCTION_ROW = 'construction:'
if ROWS:
    unknown = [ph for ph in ROWS if ph not in CORPUS_PHASES and ph.removeprefix(CONSTRUCTION_ROW) not in (CONSTRUCTION_PHASES if ph.startswith(CONSTRUCTION_ROW) else [])]
    assert not unknown, f"--rows names no corpus, built or construction row: {', '.join(unknown)}"
    CORPUS_PHASES = [ph for ph in CORPUS_PHASES if ph in ROWS]
    CONSTRUCTION_PHASES = [ph for ph in CONSTRUCTION_PHASES if CONSTRUCTION_ROW + ph in ROWS]


def entryHashes(g, x):
    for at, entry in enumerate(x['byEntry']):
        yield (g, at, entry['name'], 'render'), entry['rendered']
        for key, sha in entry['edits'].items():
            yield (g, at, entry['name'], f'edit {key}'), sha


def entryOf(key):
    g, at, name, what = key
    if g == 'long list':
        return f'{at} parsed items' + ('' if name == 'edited' else f', {name}')
    return f'{at} function roots, {name}' if g == 'construction' else f'#{at} {name}'


def described(key):
    g, at, name, what = key
    if name == 'leaf texts':
        return f'{g} {at} leaf texts'
    return f'{g}, {entryOf(key)}' if g in ('construction', 'long list') else f'{g} {entryOf(key)}: {what}'


def roundsOf(rounds):
    return f'round {rounds[0]}' if len(rounds) == 1 else f"rounds {', '.join(map(str, rounds))}"


def apartLines(found, reference):
    grouped = {}
    for v, r, apart in found:
        grouped.setdefault((v, tuple(apart)), []).append(r)
    for (v, apart), rounds in grouped.items():
        shown = ', '.join(described(k) for k in apart[:10])
        yield f"{v} {roundsOf(rounds)}: {len(apart)} apart from {reference(v)}: {shown}{f', and {len(apart) - 10} more' if len(apart) > 10 else ''}"


profiles = set()
mismatches = []
hashes = {v: [{} for _ in range(ROUNDS)] for v in VERSIONS}
queriedBy = {}
corpus = []


def workerResult(kind, g, v, r):
    name = f'{kind}-{g}-{v}-{r}.json'
    x = read(name)
    if (x['grammar'], x['nodeStorage']) != (g, storageOf(v)):
        mismatches.append(f"{name} holds {x['grammar']} in {x['nodeStorage']} storage")
    hashes[v][r][(g, kind, 'leaf texts', '')] = [x['signature']['texts'], x['signature']['leaves'], x['signature'].get('built')]
    return x


resultsOf = lambda kind, g: {v: [workerResult(kind, g, v, r) for r in range(ROUNDS)] for v in VERSIONS} if kind in RAN else {}
for g in GRAMMARS if 'corpus' in RAN or 'built' in RAN else []:
    results = resultsOf('corpus', g)
    builtResults = resultsOf('built', g)
    signature = results[IDENTITY_VERSION][0]['signature'] if results else None
    for v, xs in results.items():
        for r, x in enumerate(xs):
            hashes[v][r].update(entryHashes(g, x))
    if results:
        queriedBy[g] = {v: [x['signature'].get('queried') for x in xs] for v, xs in results.items()}
    profiles.update(x['buildProfile'] for xs in [*results.values(), *builtResults.values()] for x in xs)
    med = {v: {ph: [median(phase(s, ph) for s in samplesOf(x, ph)) for x in (builtResults if ph in BUILT_PHASES else results)[v]] for ph in CORPUS_PHASES} for v in VERSIONS}
    peakRss = {v: median(x['peakRssMB'] for x in results[v]) for v in VERSIONS} if results else None
    corpus.append({'grammar': g, 'signature': signature, 'ms': {v: {ph: median(xs) for ph, xs in med[v].items()} for v in VERSIONS}, 'peakRssMB': peakRss, 'pairs': pairs(med)})
construction = []
NAMING = {(False, False, False): 'distinct name', (True, False, False): 'reused name', (False, True, False): 'many names', (False, False, True): 'commented'}
for n in [] if ROWS and not CONSTRUCTION_PHASES else [2000, 8000]:
    for reuse, many, commented in NAMING:
        data = {}
        for v in VERSIONS:
            data[v] = []
            for r in range(ROUNDS):
                d = read(f'timing-rust-{v}-{r}.json')
                profiles.add(d['buildProfile'])
                data[v].append([s for s in d['samples'] if (s['n'], s['reuse'], s['many'], s['commented']) == (n, reuse, many, commented)])
        assert all(len(x) == 7 for xs in data.values() for x in xs)
        name = NAMING[reuse, many, commented]
        for v, xs in data.items():
            for r, x in enumerate(xs):
                held = sorted({(s['renderSha256'], s['editedSha256']) for s in x})
                if len(held) != 1:
                    mismatches.append(f'construction {n} {name} {v} round {r}: its samples render or edit apart')
                hashes[v][r][('construction', n, name, '')] = held
        med = {v: {ph: [median(phase(s, ph) for s in x) for x in data[v]] for ph in CONSTRUCTION_PHASES} for v in VERSIONS}
        construction.append({'functionRoots': n, 'reusedName': reuse, 'manyNames': many, 'commented': commented, 'ms': {v: {ph: median(xs) for ph, xs in med[v].items()} for v in VERSIONS}, 'pairs': pairs(med)})
def listOf(worker, edited):
    rounds = {v: [read(f'{worker}-rust-{v}-{r}.json')['longList'] for r in range(roundCount(worker))] for v in VERSIONS}
    items = rounds[VERSIONS[0]][0][0]['items']
    for v, xs in rounds.items():
        for r, x in enumerate(xs):
            held = sorted({s['renderSha256'] for s in x})
            if len(held) != 1:
                mismatches.append(f"long list {items} {'' if edited == 'edited' else edited + ' '}{v} round {r}: its samples render apart")
            hashes[v][r][('long list', items, edited, '')] = held
    med = {v: {ph: [median(phase(s, ph) for s in x) for x in rounds[v]] for ph in LONG_LIST_PHASES} for v in VERSIONS}
    return {'items': items, 'ms': {v: {ph: median(xs) for ph, xs in med[v].items()} for v in VERSIONS},
            'pairs': {f'{a}/{b}': {ph: ratio(med[a][ph], med[b][ph]) for ph in LONG_LIST_PHASES if ph != 'releaseMs'} for a, b in LONG_LIST_PAIRS}}


longList = None if ROWS else listOf('timing', 'edited')
longListAlone = None if ROWS else listOf('list', 'edited in its own process')
listItems = None if ROWS else longList['items']
memory = {}
for v in [] if ROWS else VERSIONS:
    ds = [read(f'memory-rust-{v}-{r}.json') for r in range(roundCount('memory'))]
    profiles.update(d['buildProfile'] for d in ds)
    memory[v] = {'medianDeltaHeapPlusExternalBytes': median(d['samples'][0]['delta']['heapUsed'] + d['samples'][0]['delta']['external'] for d in ds),
                 'medianDeltaBytes': {k: median(d['samples'][0]['delta'][k] for d in ds) for k in ['heapUsed', 'external', 'arrayBuffers', 'rss']},
                 'arenaMemory': [d.get('arenaMemory') for d in ds]}
HELD_MODES = {'read': 'kept and fully read', 'unread': 'kept unread', 'dropped': 'read, then dropped without a release'}
heldTrees = {}
for mode in {} if ROWS else HELD_MODES:
    heldTrees[mode] = {}
    for g in GRAMMARS:
        heldTrees[mode][g] = {}
        for v in VERSIONS:
            ds = [read(f'held-{mode}-{g}-{v}-{r}.json') for r in range(roundCount('held'))]
            profiles.update(d['buildProfile'] for d in ds)
            heldTrees[mode][g][v] = {'entries': ds[0]['entries'], 'nodes': ds[0]['nodes'], 'medianDeltaHeapPlusExternalBytes': median(d['delta']['heapUsed'] + d['delta']['external'] for d in ds), 'medianDeltaRssBytes': median(d['delta']['rss'] for d in ds)}
apartFromRoundZero = [(v, r, sorted(k for k in held.keys() | hashes[v][0].keys() if held.get(k) != hashes[v][0].get(k))) for v in VERSIONS for r, held in enumerate(hashes[v]) if r > 0]
mismatches += apartLines([x for x in apartFromRoundZero if x[2]], lambda v: 'its round 0')
identity, base = hashes[IDENTITY_VERSION][0], hashes[BASE_VERSION][0]
everyKey = identity.keys() | base.keys()
fromBase = sorted(k for k in everyKey if identity.get(k) != base.get(k))
inFromBase = set(fromBase)
apartFromIdentity = [(v, r, sorted(k for k in everyKey | held.keys() if held.get(k) != identity.get(k) and not (k in inFromBase and held.get(k) == base.get(k)))) for v in VERSIONS for r, held in enumerate(hashes[v])]
mismatches += apartLines([x for x in apartFromIdentity if x[2]], lambda v: IDENTITY)
apartFromObject = [(v, r, sorted(k for k in held.keys() | hashes[treeOf(v)][r].keys() if held.get(k) != hashes[treeOf(v)][r].get(k))) for v in VERSIONS if storageOf(v) == 'arena' and treeOf(v) in VERSIONS for r, held in enumerate(hashes[v])]
mismatches += apartLines([x for x in apartFromObject if x[2]], treeOf)


def queriedApart():
    for g, counts in queriedBy.items():
        ident, base = counts[IDENTITY_VERSION][0], counts[BASE_VERSION][0]
        for v in VERSIONS:
            for r, n in enumerate(counts[v]):
                if n not in (ident, base):
                    yield v, r, f'{g} queried {n} descendants, {IDENTITY} {ident} and {BASE} {base}'
                if storageOf(v) == 'arena' and treeOf(v) in counts and n != counts[treeOf(v)][r]:
                    yield v, r, f'{g} queried {n} descendants, {treeOf(v)} {counts[treeOf(v)][r]}'


queriedRounds = {}
for v, r, line in queriedApart():
    queriedRounds.setdefault((v, line), []).append(r)
mismatches += [f'{v} {roundsOf(rounds)}: {line}' for (v, line), rounds in queriedRounds.items()]
heldOnFromBase = {v: {'atIdentity': sum(hashes[v][0].get(k) == identity.get(k) for k in fromBase), 'atBase': sum(hashes[v][0].get(k) == base.get(k) for k in fromBase)} for v in VERSIONS}
trees = {t: json.loads((out / f'before-{t}.json').read_text()) for t in TREES}
commitOf = lambda t: refs['candidates'][t]['commit'] if t in CANDIDATES else refs[t]
for t in TREES:
    assert trees[t]['commit'] == commitOf(t), f'{t}: measured {trees[t]["commit"]}, expected {commitOf(t)}'
load = [r['load1'] for r in receipts]
machine, runner = trees['feature']['machine'], trees['feature']['runner']
over = [f"{row['grammar']} {a} ×{row['pairs'][f'{a}/{b}']['pipelineMs']['ratio']:.3f}" for row in corpus for a, b in AGAINST_BASE if row['pairs'][f'{a}/{b}']['pipelineMs']['ratio'] > BAR] if 'pipelineMs' in CORPUS_PHASES else []
result = {'refs': refs, 'versions': {v: {'tree': treeOf(v), 'nodeStorage': storageOf(v)} for v in VERSIONS}, 'bar': BAR, 'overBar': over, 'identity': IDENTITY, 'mismatches': mismatches,
          'differFromBase': [{'grammar': key[0], 'entry': entryOf(key), 'key': key[3] or 'render and edit'} for key in fromBase], 'heldOnDifferencesFromBase': heldOnFromBase,
          'buildProfiles': sorted(profiles), 'processes': len(receipts), 'meanLoad1': statistics.mean(load), 'maxLoad1': max(load), 'machine': machine, 'runner': runner,
          'trees': {t: {'commit': x['commit'], 'workingTreeDiffSha256': x['workingTreeDiffSha256'], 'sections': {k: {'files': s['files'], 'sha256': s['sha256']} for k, s in x['sections'].items()}} for t, x in trees.items()},
          'buildPath': {'path': refs.get('buildPath'), 'trees': {t: json.loads((out / f'build-path-{t}.json').read_text()) for t in TREES}},
          'corpus': corpus, 'construction': construction, 'longList': longList, 'longListAlone': longListAlone, 'memory': memory, 'heldTrees': heldTrees, **({'rows': ROWS} if ROWS else {})}
(out / 'summary.json').write_text(json.dumps(result, indent=2) + '\n')

old = {r['grammar']: r['timings'] for r in earlier['corpus']}
oldConstruction = {(r['functionRoots'], r['reusedName']): r['timings'] for r in earlier['construction']}
cell = lambda p, ph, row: f"{row['pairs'][p][ph]['ratio']:.3f} [{row['pairs'][p][ph]['range95'][0]:.3f}, {row['pairs'][p][ph]['range95'][1]:.3f}]" if ph in row['pairs'][p] else '-'
ratios = lambda ph, row: ' | '.join(cell(f'{a}/{b}', ph, row) for a, b in PAIRS)
heads = ' | '.join(f'{a}/{b}' + (' (cross-storage)' if storageOf(a) != storageOf(b) else '') for a, b in PAIRS)
ms = lambda ph, row: ' | '.join(f"{row['ms'][v][ph]:.3f}" for v in VERSIONS)
msHeads = ' | '.join(f'ms {v}' for v in VERSIONS)
EMPTY_DIFF = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
lines = [
    '## Paired refs: feature and master against their merge base', '',
    f"Trees: base `{refs['base'][:9]}` (merge base)" + ('' if baseMeasured else ": not measured, its code equal to master's outside docs/ and .claude/; master stands for it") + f", master `{refs['master'][:9]}`, feature `{refs['feature'][:9]}`"
    + ''.join(f", {c} `{refs['candidates'][c]['commit'][:9]}` ({refs['candidates'][c]['ref']})" for c in CANDIDATES) + f"; build profile {', '.join(sorted(profiles))}. "
    + ("Every version is its tree read with `nodeStorage: 'arena'`." if all(v.endswith('-arena') for v in VERSIONS) else "A version ending in -arena is its tree read with `nodeStorage: 'arena'`; the others use object storage." if any(v.endswith('-arena') for v in VERSIONS) else 'Every version uses object storage.'),
    (out / 'build-path.md').read_text().strip(),
    f"Runner: {runner['os']} {runner['arch']} image {runner['image']} {runner['imageVersion']}, {machine['cpu']}, {machine['cores']} cores, {machine['memory'] / 2**30:.1f} GiB{caches_line(machine)}.",
    f"{len(receipts)} fresh processes, no idle gate; load1 mean {statistics.mean(load):.2f}, max {max(load):.2f}.", '',
    f'Each ratio is the median over {NUMBER_WORDS[ROUNDS]} rounds of the ratio of process medians, with a bootstrap 95% range. Every edit result and built root is released after its timed edit; release is its own time (ms only, since a version without counted release releases nothing) and edit+release is what a caller pays under explicit release. The 10-29 column is feature/master in object storage from docs/reviews/2026-10-29-paired-backends.md (a local macOS run against master 7471447a2).', '',
    *([f"Rows: {', '.join(ROWS)}, and no others (--rows). No long list, retained-memory or held-tree worker ran{'' if construction else ', nor the construction worker'}{'' if 'built' in RAN else ', nor the built-text worker'}" + (", and the corpus worker skipped the renders and edits none of these rows times, so those are not compared." if 'corpus' in RAN else ', nor the corpus worker, so no render or edit is compared.'), ''] if ROWS else []),
    f"Pipeline (parse + render) against {BASE} above ×{BAR:.2f}: {', '.join(over) if over else 'none'}." if 'pipelineMs' in CORPUS_PHASES else 'Pipeline (parse + render): not timed in this run.',
    f"Renders and edits that differ from the identity tree, {IDENTITY}: {'; '.join(mismatches) if mismatches else 'none'}.",
    *([f"Entries where {IDENTITY} differs from {BASE}: {len(fromBase)}" + (f" ({', '.join(f'{g} {sum(k[0] == g for k in fromBase)}' for g in GRAMMARS + ['construction', 'long list'] if any(k[0] == g for k in fromBase))})." if fromBase else '.')] if IDENTITY != BASE else []), '',
    '### Corpus', '',
    f'| grammar | phase | 10-29 f/m | {heads} | {msHeads} |',
    '|' + '---|' * (3 + len(PAIRS) + len(VERSIONS)),
]
NAMES = {'editReleaseMs': 'edit+release', 'queryMs': 'descendants query','matchedPipelineMs': 'pipeline after GC', 'wholeReadMs': 'whole-tree read', 'textReadMs': 'leaf text read', 'textRereadMs': 'leaf text read again', 'nonAsciiTextReadMs': 'non-ASCII leaf text read', 'nonAsciiTextRereadMs': 'non-ASCII leaf text read again', 'builtTextReadMs': 'built text read', 'builtTextRereadMs': 'built text read again', 'builtNonAsciiTextReadMs': 'non-ASCII built text read', 'builtNonAsciiTextRereadMs': 'non-ASCII built text read again'}
earlierCell = lambda timings, ph: f"{timings[ph]['featureOverMaster']:.3f}" if ph in timings else '-'
for row in corpus:
    for ph in CORPUS_PHASES:
        lines.append(f"| {row['grammar']} | {NAMES.get(ph, ph[:-2])} | {earlierCell(old[row['grammar']], ph)} | {ratios(ph, row)} | {ms(ph, row)} |")
if 'corpus' in RAN:
    lines += ['', '### Peak RSS per corpus worker (MiB, median over rounds)', '', '| grammar | ' + ' | '.join(VERSIONS) + ' |', '|' + '---|' * (1 + len(VERSIONS))]
    for row in corpus:
        lines.append(f"| {row['grammar']} | " + ' | '.join(f"{row['peakRssMB'][v]:.0f}" for v in VERSIONS) + ' |')
if construction:
    lines += ['', '### Rust construction (function items)', '',
              f'| roots | naming | phase | 10-29 f/m | {heads} | {msHeads} |',
              '|' + '---|' * (4 + len(PAIRS) + len(VERSIONS))]
    for row in construction:
        o = {} if row['manyNames'] or row['commented'] else oldConstruction[(row['functionRoots'], row['reusedName'])]
        for ph in CONSTRUCTION_PHASES:
            lines.append(f"| {row['functionRoots']} | {NAMING[row['reusedName'], row['manyNames'], row['commented']]} | {NAMES.get(ph, ph[:-2])} | {earlierCell(o, ph)} | {ratios(ph, row)} | {ms(ph, row)} |")
if not ROWS:
    listHeads = ' | '.join(f'{a}/{b}' + (' (cross-storage)' if storageOf(a) != storageOf(b) else '') for a, b in LONG_LIST_PAIRS)
    for title, rows in [('after the construction batches, in their process', longList), ('alone in its own process', longListAlone)]:
        lines += ['', f'### Rust parsed long list ({listItems} items, edited to hold them and one more, then rendered), {title}', '',
                  f'| phase | {listHeads} | {msHeads} |',
                  '|' + '---|' * (1 + len(LONG_LIST_PAIRS) + len(VERSIONS))]
        for ph in LONG_LIST_PHASES:
            listCells = ' | '.join(cell(f'{a}/{b}', ph, rows) for a, b in LONG_LIST_PAIRS)
            listMs = ' | '.join(f"{rows['ms'][v][ph]:.3f}" for v in VERSIONS)
            lines.append(f"| {NAMES.get(ph, ph[:-2])} | {listCells} | {listMs} |")
    lines += ['', '### Retained memory (32,000 function roots, forced GC)', '','| version | heap + external MiB | rss MiB | 10-29 heap + external MiB |', '|---|---|---|---|']
    for v in VERSIONS:
        before = earlier['memory'].get(v)
        lines.append(f"| {v} | {memory[v]['medianDeltaHeapPlusExternalBytes'] / 2**20:.3f} | {memory[v]['medianDeltaBytes']['rss'] / 2**20:.3f} | " + (f"{before['medianDeltaHeapPlusExternalBytes'] / 2**20:.3f}" if before else '-') + ' |')
    for mode, title in HELD_MODES.items():
        lines += ['', f'### Every corpus entry parsed, {title} (forced GC; heap + external / rss MiB, median over rounds)', '', '| grammar | entries | ' + ' | '.join(VERSIONS) + ' |', '|' + '---|' * (2 + len(VERSIONS))]
        for g in GRAMMARS:
            row = heldTrees[mode][g]
            lines.append(f"| {g} | {row[VERSIONS[0]]['entries']} | " + ' | '.join(f"{row[v]['medianDeltaHeapPlusExternalBytes'] / 2**20:.3f} / {row[v]['medianDeltaRssBytes'] / 2**20:.3f}" for v in VERSIONS) + ' |')
if fromBase:
    lines += ['', f'### Entries where {IDENTITY} differs from {BASE}', '', '| version | at ' + IDENTITY + f' | at {BASE} |', '|---|---|---|']
    for v in VERSIONS:
        lines.append(f"| {v} | {heldOnFromBase[v]['atIdentity']} / {len(fromBase)} | {heldOnFromBase[v]['atBase']} / {len(fromBase)} |")
    lines += ['', '| grammar | entry | key |', '|---|---|---|']
    for key in fromBase:
        lines.append(f'| {key[0]} | {entryOf(key)} | {key[3] or "render and edit"} |')
lines += ['', '### Tree fingerprints (sha256, first 12)', '', '| tree | commit | runtime source | compiled runtime | native and wasm | working-tree diff |', '|---|---|---|---|---|---|']
for t in TREES:
    s = trees[t]['sections']
    lines.append(f"| {t} | `{trees[t]['commit'][:9]}` | {s['runtimeSource']['sha256'][:12]} ({s['runtimeSource']['files']}) | {s['compiledRuntime']['sha256'][:12]} ({s['compiledRuntime']['files']}) | {s['nativeAndWasm']['sha256'][:12]} ({s['nativeAndWasm']['files']}) | {'clean' if trees[t]['workingTreeDiffSha256'] == EMPTY_DIFF else trees[t]['workingTreeDiffSha256'][:12]} |")
markdown = '\n'.join(lines) + '\n'
(out / 'summary.md').write_text(markdown)
if os.environ.get('GITHUB_STEP_SUMMARY'):
    with open(os.environ['GITHUB_STEP_SUMMARY'], 'a') as f:
        f.write(markdown)
sys.stdout.write(markdown)
if mismatches:
    raise SystemExit(1)
