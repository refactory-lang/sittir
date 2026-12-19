# Structural payload of an independent `$with` result

The [exclusive ownership design](../../../specs/2026-12-16-textref-rendered-text-design.md#exclusive-structural-ownership) gives a changed `$with(callback)` or `$with.slot(value)` result its own copy of the complete surviving receiver. The original and its read capabilities stay intact. A callback without writes keeps the same receiver and needs no new structure. The estimates below apply to a changed result. [`$update`](../../../specs/2026-12-16-textref-rendered-text-design.md#updating-an-existing-owner) changes slots in the existing tree and immediately releases displaced records on successful commit. This model does not measure its cost.

On the [ownership replay corpus](README.md#inputs-and-assumptions), copying a complete file would require **143,614 bytes** of record and list payload on average. Copying only the nearest enclosing compound list item would require **240 bytes** on average. These operations produce different results.

## What the model counts

[exclusive.py](exclusive.py) models a single spelling change that preserves the captured tree shape. It considers every one of the same 1,216,780 text positions in 1,411 accepted files exactly once. Larger files contribute more positions. A record costs its captured width in 32-bit words. Each nonempty list costs one word plus one word per item. These are the replay's logical widths.

For the file, count the complete tree. For the item, walk outward from the position to the first record that is itself a list element. Count that record and **all** its descendants, including nested lists and their contents. Exclude the containing list, siblings and ancestors. An inline text cell in a list has no record of its own, so the search continues outward for those 259,405 positions. Every position in this capture had a qualifying record.

| Receiver | Measure | Mean | Median | p95 | p99 | Maximum |
|---|---|---:|---:|---:|---:|---:|
| File | Records | 7,859.68 | 4,784 | 24,599 | 30,981 | 30,981 |
| File | Runs | 2,096.33 | 1,309 | 6,079 | 8,289 | 8,296 |
| File | List slots | 3,806.19 | 2,234 | 12,278 | 13,618 | 13,618 |
| File | Record bytes | 120,004.15 | 75,160 | 371,264 | 474,116 | 474,116 |
| File | Run bytes | 23,610.07 | 14,676 | 70,364 | 80,820 | 86,640 |
| File | **Total bytes** | **143,614.22** | **90,068** | **431,720** | **534,848** | **534,848** |
| Item | Records | 13.24 | 4 | 43 | 138 | 16,254 |
| Item | Runs | 3.40 | 1 | 11 | 39 | 8,292 |
| Item | List slots | 5.27 | 1 | 18 | 64 | 13,358 |
| Item | Record bytes | 205.15 | 68 | 676 | 2,136 | 273,396 |
| Item | Run bytes | 34.66 | 8 | 116 | 416 | 86,600 |
| Item | **Total bytes** | **239.81** | **80** | **788** | **2,512** | **321,364** |

Each percentile is the nearest rank for that measure. Individual component percentiles need not add up to the total percentile.

## Implications for the design

- The earlier replay copied the path to the file root and shared unchanged structure, averaging 858.77 payload bytes. A full copy would require **167.23 times** that mean payload. Record bodies account for 83.56% of the exclusive file average. Optimizing list allocation alone cannot remove most of this cost.
- A fixed-width `$update` can reuse the list run and leave its siblings untouched. A resize can transfer surviving item records into a new run. Neither operation requires a second file.
- A small item can be inexpensive to copy out of a large list. A single item can also contain most of the file. The largest selected item required 321,364 bytes.

These figures exclude backing bytes, side payloads, replacement tables, ownership metadata, allocation rounding, scratch space and JavaScript objects. They measure the additional logical payload of a second result. Actual peak memory, edit time and release time require separate measurements for `$with` and `$update` on an integrated implementation.

## Reproduce

Run the [capture commands](README.md#reproduce) through the three language captures. From the same shell, with `probe` and `OUT` still set, run

```sh
cd "$OUT"
python3 -B "$probe/exclusive.py"
```

The script checks record, run, slot, item and edit counts plus payload widths against each capture CSV. It also sums path payload independently. The original snapshots match the three [published hashes](README.md#reproduce) and yield 1,044,937,276 path bytes, matching four times the sum of `words1` in the first pass of the Rust replay.
