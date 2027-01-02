#!/bin/zsh
# generate.sh <grammar>: from the root of a checkout with a patch applied, everything `gen` writes
# but the native build. The first pass builds the parser, which the bindings layer needs; the second
# reads that layer.
cd $(git rev-parse --show-toplevel) || exit 1
l=$1; log=$(mktemp -d)
gen() { pnpm exec tsx packages/cli/src/cli.ts gen --grammar $l --all --output packages/$l/src --no-build-native --no-workspace-check --no-emit-diff > $log/gen.log 2>&1 }
gen; pnpm exec tsx packages/cli/src/cli.ts tool bindings-inventory --write --grammar $l > $log/bindings.log 2>&1
gen; c=$?
echo "$l: gen exit $c, $(grep -m1 'define STATE_COUNT' packages/$l/.smtree/src/parser.c | awk '{print $3}') states, logs in $log"
[ $c = 0 ] || grep -hE "^[A-Za-z]*Error:|^[a-z-]+: " $log/bindings.log $log/gen.log | cut -c1-400 | head -12
exit $c
