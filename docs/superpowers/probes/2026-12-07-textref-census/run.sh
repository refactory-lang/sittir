#!/usr/bin/env bash
# Usage: run.sh <out.jsonl> [<corpora dir>...]
# Runs the read census (rust/crates/sittir-parity-tests/tests/read_census.rs)
# over every paired-run corpus, then over each corpus a corpora dir holds:
# what fetch-corpora.py (scripts/ci/paired-refs/reference/fetch-corpora.py)
# or halve.mjs wrote, a <name>.json manifest beside a <name>/ directory.
# Appends one JSON line per grammar and corpus to <out.jsonl>; analyze.mjs
# and admitted.mjs turn the lines into the report.
set -euo pipefail
out=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
root=$(cd "$(dirname "${BASH_SOURCE[0]}")/../../../.." && pwd)
census() {
	(cd "$root/rust" && SITTIR_CENSUS_GRAMMAR=$1 SITTIR_CENSUS_CORPUS=$2 SITTIR_CENSUS_SOURCES=$3 SITTIR_CENSUS_OUT=$out \
		cargo test -q -p sittir-parity-tests --no-default-features --features arena --test read_census -- --ignored --exact read_census)
}
for grammar in python regex rust scm typescript; do
	census "$grammar" paired "json:$root/scripts/ci/paired-refs/corpus-$grammar.json"
done
shift
for dir in "$@"; do
	corpora=$(cd "$dir" && pwd)
	for manifest in "$corpora"/*.json; do
		name=$(basename "$manifest" .json)
		list=$(mktemp)
		node -e 'const m = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")); for (const f of m.files) console.log(`${process.argv[2]}/${f.path}`)' "$manifest" "$corpora/$name" > "$list"
		census typescript "$name@$(node -p 'JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).commit.slice(0, 8)' "$manifest")" "list:$list"
		rm -f "$list"
	done
done
