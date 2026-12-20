"""Cross-check structural bytes and model multiple edits sharing each list copy."""
from array import array
from collections import Counter
import csv
import math
from pathlib import Path
import sys

LIST = 1 << 30
REF = 1 << 31
MASK = LIST - 1


def files(lang):
    data = array('I')
    data.frombytes(Path(lang + '.bin').read_bytes())
    if sys.byteorder != 'little':
        data.byteswap()
    pos = 0
    while pos < len(data):
        index, count, refs, records, items, runs, slots = data[pos:pos+7]
        pos += 7
        yield index, data[pos:pos+count]
        pos += count
    assert pos == len(data)


def check(data, lists):
    # Each walk between list boundaries owns the same fixed descendants.
    def owned_words(ptr):
        start = ptr & MASK
        end = start + data[start]
        return data[start] + sum(owned_words(p) for p in data[start+2:end] if 0 < p < LIST)

    def walk(ptr, all_words, root_words, counts, roots, boundary):
        start = ptr & MASK
        width = data[start]
        is_list = bool(ptr & LIST)
        if boundary or is_list:
            root_words += width if is_list else owned_words(ptr)
            roots += 1
        all_words += width
        counts += 1
        edits = 0
        for child in data[start+1:start+width]:
            if not child or child >= REF + LIST:
                continue
            if child >= REF:
                edits += 1
                assert root_words >= all_words and roots <= counts
                yield (4 * all_words + counts, 4 * root_words + roots,
                       4 * (root_words - all_words), counts - roots)
            else:
                edits += yield from walk(child, all_words, root_words, counts, roots, is_list)
        if is_list and edits:
            lists.append((4 * width, edits))
        return edits

    return walk(2, 0, 0, 0, 0, True)


def quant(histogram):
    n = sum(histogram.values())
    total = 0
    result = []
    for value, frequency in sorted(histogram.items()):
        total += frequency
        for q in (.5, .95, .99, 1):
            if total - frequency < math.ceil(n * q) <= total:
                result.append(value)
    return [round(sum(k*v for k, v in histogram.items()) / n, 2)] + result


def main():
    histograms = [Counter() for _ in range(5)]
    with open('trial0.csv', newline='') as source:
        verify = {(v['lang'], int(v['file'])): v for v in csv.DictReader(source) if v['round'] == '0'}
    batches = {size: Counter() for size in (1, 2, 8)}
    for name in ('rust', 'typescript', 'python'):
        for index, data in files(name):
            a = b = n = 0
            lists = []
            for left, right, extra, removed in check(data, lists):
                a += left
                b += right
                n += 1
                for h, v in zip(histograms, (left, right, extra, removed, right - left)):
                    h[v] += 1
            row = verify.pop((name, index))
            assert n == int(row['edits'])
            assert a == 4 * int(row['words1']) + int(row['counts1'])
            assert b == 4 * int(row['words2']) + int(row['counts2'])
            for size, sums in batches.items():
                if size > n:
                    continue
                # Sample distinct positions. Weight files by eligible position count.
                sums['edits'] += size * n
                for width, covered in lists:
                    miss = math.comb(n - covered, size) / math.comb(n, size)
                    sums['once'] += n * width * (1 - miss)
                    sums['separate'] += size * covered * width
    assert not verify
    print('Bytes per edit. Mean, median, p95, p99, max')
    labels = ('all', 'roots', 'additional payload', 'count bytes saved', 'net delta')
    for label, histogram in zip(labels, histograms):
        print(label, quant(histogram))
    delta = histograms[-1]
    print('more', sum(v for k, v in delta.items() if k > 0))
    print('equal', delta[0])
    print('less', sum(v for k, v in delta.items() if k < 0))
    print('Batch size, separately copied and once-per-list bytes per edit')
    for size, sums in batches.items():
        print(size, *(round(sums[key] / sums['edits'], 2) for key in ('separate', 'once')))


if __name__ == '__main__':
    main()
