#!/usr/bin/env bash
# Usage: run.sh <out.jsonl> [<matter.js checkout> [<next.js checkout>]]
# Runs the read census (rust/crates/sittir-parity-tests/tests/read_census.rs)
# over every paired-run corpus, then over the TypeScript files of each
# checkout named, appending one JSON line per grammar and corpus to
# <out.jsonl>. analyze.mjs turns the lines into the report.
set -euo pipefail
out=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
root=$(cd "$(dirname "${BASH_SOURCE[0]}")/../../../.." && pwd)
census() {
	(cd "$root/rust" && SITTIR_CENSUS_GRAMMAR=$1 SITTIR_CENSUS_CORPUS=$2 SITTIR_CENSUS_SOURCES=$3 SITTIR_CENSUS_OUT=$out \
		cargo test -q -p sittir-parity-tests --no-default-features --features arena --test read_census -- --ignored)
}
for grammar in python regex rust scm typescript; do
	census "$grammar" paired "json:$root/scripts/ci/paired-refs/corpus-$grammar.json"
done
shift
for checkout in "$@"; do
	list=$(mktemp)
	git -C "$checkout" ls-files -- '*.ts' '*.mts' '*.cts' | sed "s|^|$checkout/|" > "$list"
	census typescript "$(basename "$checkout")@$(git -C "$checkout" rev-parse --short=8 HEAD)" "list:$list"
	rm -f "$list"
done
