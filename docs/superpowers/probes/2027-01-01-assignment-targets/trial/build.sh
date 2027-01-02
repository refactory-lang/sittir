#!/bin/zsh
# build.sh <lang> <trial dir or "old">
root=/Users/pmouli/GitHub.nosync/refactory-lang/sittir; T=$root/scratchpad/keep-design/target; l=$1; d=$2
src=$T/$d/src; [ $d = old ] && { mkdir -p $T/old-$l; src=$root/packages/$l/.smtree/src; out=$T/old-$l; } || out=$T/$d
name=$(node -p 'JSON.parse(require("fs").readFileSync(process.argv[1])).name' $root/packages/$l/.smtree/src/grammar.json)
s=$SECONDS; cc -O0 -shared -fPIC -undefined dynamic_lookup -I $src -I $root/packages/$l/.smtree/src -o $out/$name.dylib $src/parser.c $root/packages/$l/.smtree/src/scanner.c 2> $out/cc.log && echo "$l $d built $((SECONDS-s))s" || { echo "$l $d FAILED"; head -5 $out/cc.log; }
