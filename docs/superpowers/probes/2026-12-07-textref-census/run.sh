#!/usr/bin/env bash
# Usage: run.sh <out.jsonl> [<corpora dir>...]
# Runs the read census (rust/crates/semmetree-parity-tests/tests/read_census.rs)
# over every paired-run corpus, then over each corpus a corpora dir holds:
# what fetch-corpora.mts (scripts/ci/paired-refs/reference/fetch-corpora.mts)
# or halve.mjs wrote, a <name>.json manifest beside a <name>/ directory, read
# with the grammar its manifest names.
# Appends one JSON line per grammar and corpus to <out.jsonl>; analyze.mjs
# and admitted.mjs turn the lines into the report. Each run's peak resident
# set, from /usr/bin/time -l, goes to <out>.rss.jsonl beside it; the test
# binary is built first, so no compile counts toward it.
set -euo pipefail
out=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
root=$(cd "$(dirname "${BASH_SOURCE[0]}")/../../../.." && pwd)
rss=${out%.jsonl}.rss.jsonl
(cd "$root/rust" && cargo test -q -p semmetree-parity-tests --no-default-features --features arena --test read_census --no-run)
census() {
	local times
	times=$(mktemp)
	(cd "$root/rust" && SMTREE_CENSUS_GRAMMAR=$1 SMTREE_CENSUS_CORPUS=$2 SMTREE_CENSUS_SOURCES=$3 SMTREE_CENSUS_OUT=$out \
		/usr/bin/time -l -o "$times" cargo test -q -p semmetree-parity-tests --no-default-features --features arena --test read_census -- --ignored --exact read_census)
	printf '{"grammar":"%s","corpus":"%s","max_rss":%s}\n' "$1" "$2" "$(awk '/maximum resident set size/ {print $1}' "$times")" >> "$rss"
	rm -f "$times"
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
		grammar=$(node -p 'JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).grammar' "$manifest")
		census "$grammar" "$name@$(node -p 'JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).commit.slice(0, 8)' "$manifest")" "list:$list"
		rm -f "$list"
	done
done
