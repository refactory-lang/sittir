"""Estimate logical bytes to publish one independent receiver per edit position."""

from collections import Counter
import csv

from logical import LIST, MASK, REF, files, quant


METRICS = ("records", "runs", "list slots", "record bytes", "run bytes", "total bytes")


def measure(data, row, results, totals):
    seen = set()
    path_bytes = 0
    compound_items = 0

    def publish(label, values, weight):
        if weight:
            totals[label] += weight
            for metric, value in zip(METRICS, values):
                results[label, metric][value] += weight

    def walk(ptr, item=False):
        nonlocal path_bytes, compound_items
        start = ptr & MASK
        assert start not in seen
        seen.add(start)
        width = data[start]
        run = bool(ptr & LIST)
        records, runs = int(not run), int(run)
        slots = width - 1 if run else 0
        record_bytes = 0 if run else 4 * width
        edits = unassigned = 0
        for child in data[start+1:start+width]:
            if not child or child >= REF + LIST:
                continue
            if child >= REF:
                edits += 1
                unassigned += 1
                if run:
                    totals["inline list positions"] += 1
                continue
            nodes, lists, entries, size, positions, pending = walk(child, run)
            records += nodes
            runs += lists
            slots += entries
            record_bytes += size
            edits += positions
            unassigned += pending

        # Every changed path passes this allocation once per position below it.
        path_bytes += 4 * width * edits
        run_bytes = 4 * (slots + runs)
        payload = records, runs, slots, record_bytes, run_bytes, record_bytes + run_bytes
        # Nested items already accounted for their edits. Their payload stays in this subtree.
        if item:
            compound_items += 1
            publish("item", payload, unassigned)
            unassigned = 0
        if start == 2:
            publish("file", payload, edits)
            totals["outside items"] += unassigned
            assert payload[:3] == tuple(int(row[k]) for k in ("n", "runs", "slots"))
            assert record_bytes == int(row["words"]) * 4
            assert run_bytes == int(row["rwords"]) * 4
            assert payload[-1] == (len(data) - 2) * 4
            assert edits == int(row["leaves"])
            assert compound_items == int(row["items"])
        return records, runs, slots, record_bytes, edits, unassigned

    walk(2)
    totals["path bytes"] += path_bytes
    totals["files"] += 1


def main():
    results = {(label, metric): Counter()
               for label in ("file", "item") for metric in METRICS}
    totals = Counter()
    for language in ("rust", "typescript", "python"):
        with open(language + ".csv", newline="") as source:
            rows = {int(row["id"]): row for row in csv.DictReader(source) if int(row["diag"]) == 0}
        for index, data in files(language):
            measure(data, rows.pop(index), results, totals)
        assert not rows
    assert totals["file"] == totals["item"] + totals["outside items"]
    print(dict(totals))
    print("Mean bytes on the path to the file root", round(totals["path bytes"] / totals["file"], 2))
    print("Receiver, metric, mean, median, p95, p99, maximum")
    for metric in METRICS:
        for label in ("file", "item"):
            hist = results[label, metric]
            assert sum(hist.values()) == totals[label]
            if hist:
                print(label, metric, quant(hist))


if __name__ == "__main__":
    main()
