"""Recalculate ownership metrics from the captured arena and timing CSVs."""
import csv
import sys
from collections import Counter, defaultdict
from pathlib import Path
from statistics import median

LANGUAGES = ('rust', 'typescript', 'python')


def rows(path):
    with open(path, newline='') as f:
        yield from csv.DictReader(f)


def memory():
    combined = Counter()
    deltas = []
    for lang in LANGUAGES:
        info = Counter()
        for record in rows(lang + '.csv'):
            if int(record['diag']):
                info['excluded'] += 1
                continue
            info['files'] += 1
            for key in ('arena', 'counts', 'n', 'items', 'runs', 'slots', 'leaves'):
                info[key] += int(record[key])
            deltas.append(int(record['n']) - int(record['items']) - 1)
        info['removable'] = info['n'] - info['items'] - info['files']
        combined.update(info)
        print(lang, dict(info))
    print('combined', dict(combined))
    print('Maximum one-byte saving as percentage of measured capacity',
          round(100 * sum(deltas) / combined['arena'], 4))
    print('Median removable counter bytes per file', median(deltas))
    return combined


def timings(paths, expected):
    totals = defaultdict(Counter)
    for name in paths:
        seen = set()
        for r in rows(name):
            lang = r.pop('lang')
            v = {k: int(x) for k, x in r.items()}
            key = (lang, v['file'], v['round'])
            assert key not in seen, key
            seen.add(key)
            for i in '12':
                v['cycle' + i] = v['build' + i] + v['discard' + i]
                v['payload' + i] = 4 * v['words' + i]
                v['logical' + i] = v['payload' + i] + v['counts' + i]
            v['files'] = 1
            for group in (lang, 'total'):
                totals[group, name, v['round']].update(v)
    for (group, name, rnd), v in totals.items():
        if group == 'total':
            assert (v['files'], v['edits']) == (expected['files'], expected['leaves']), (name, rnd)
    for group in (*LANGUAGES, 'total'):
        passes = [v for (g, path, idx), v in totals.items() if g == group]
        print()
        print(group, len(passes), 'passes, each with', passes[0]['edits'], 'edits,',
              passes[0]['nold'], 'original drops and', passes[0]['files'], 'final drops')
        print('                all      roots   paired change    min       max')
        for key in ('build', 'discard', 'cycle', 'old', 'final', 'payload', 'counts', 'logical'):
            unit = {'final': 'files', 'old': 'nold'}.get(key, 'edits')
            a, b = ([v[key + idx] / v[unit] for v in passes] for idx in '12')
            pct = [100 * (y / x - 1) for x, y in zip(a, b)]
            print(f'{key:>9} {median(a):9.2f} {median(b):9.2f}   {median(pct):+8.2f}%'
                  f'  {min(pct):+8.2f}% {max(pct):+8.2f}%')


if __name__ == '__main__':
    measured = memory()
    groups = [sys.argv[1:]] if len(sys.argv) > 1 else [
        ['trial0.csv', 'trial1.csv', 'trial2.csv'], ['single.csv'], ['replace.csv']]
    for group in groups:
        if not all(Path(p).is_file() for p in group):
            raise FileNotFoundError(group)
        print('\n', group)
        timings(group, measured)
