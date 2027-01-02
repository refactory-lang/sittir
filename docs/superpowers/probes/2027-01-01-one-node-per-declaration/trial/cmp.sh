#!/bin/zsh
root=/Users/pmouli/GitHub.nosync/refactory-lang/sittir; D=$root/scratchpad/keep-design/1980; l=$1; t=$2
name=$(node -p 'JSON.parse(require("fs").readFileSync(process.argv[1])).name' $root/packages/$l/.smtree/src/grammar.json)
for x in old new; do [ $x = old ] && { s=$root/packages/$l/.smtree/src; o=$D/old-$l; } || { s=$D/$t/src; o=$D/$t; }; mkdir -p $o; cc -O0 -shared -fPIC -undefined dynamic_lookup -I $s -I $root/packages/$l/.smtree/src -o $o/$name.dylib $s/parser.c $root/packages/$l/.smtree/src/scanner.c 2>/dev/null & done; wait; ls $D/old-$l/*.dylib $D/$t/*.dylib | wc -l
