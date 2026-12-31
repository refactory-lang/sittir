#!/usr/bin/env python3
"""Link the runtime and two grammar side modules from the static build's inputs."""
from pathlib import Path
import os
import shutil
import subprocess as sp
import sys

HERE = Path(__file__).resolve().parent
SDK = Path(os.environ["WASI_SDK_PATH"]).resolve() / "bin"
OUT = Path(os.environ["SITTIR_SHARED_OUT"]).resolve()
TARGET = Path(os.environ["CARGO_TARGET_DIR"]).resolve() / "wasm32-wasip1/gate"
MIB = 1 << 20
SLOT = 72 * MIB
GRAMMARS = {"typescript": 0, "python": 1}
ALLOC = ["malloc", "calloc", "realloc", "free", "aligned_alloc", "posix_memalign"]


def one(files):
    (path,) = files
    return path


def artifact(name):
    return one(TARGET.rglob(name))


def tool(name, *args):
    sp.run([SDK / name, *args], check=True)


def exports():
    public = artifact("runtime-exports.txt").read_text().splitlines()
    symbols = sp.check_output([SDK / "llvm-nm", "--defined-only", artifact("libsittir_engine.rlib")],
                              text=True, stderr=sp.DEVNULL).splitlines()
    # These Rust symbols deliberately use the exact same .rlib on both sides.
    for suffix in ("8tree_ids13claim_tree_id", "5stamp6loaded"):
        public.append(one(line.split()[-1] for line in symbols if line.endswith(suffix)))
    return public + ALLOC


def glue(name, *args):
    path = OUT / (name + ".o")
    tool("clang", "--target=wasm32-wasip1", "-O3", *args, "-c", HERE / "abi.c", "-o", path)
    return path


def imports(layout):
    # Keep the native export list as the control. Also let section GC discard
    # functions neither grammar actually imports in this pair.
    script = """
    const keys = new Set();
    for (const file of process.argv.slice(1)) {
      const mod = new WebAssembly.Module(require('node:fs').readFileSync(file));
      for (const { name } of WebAssembly.Module.imports(mod)) {
        if (name.startsWith('__wrap_')) keys.add(name.slice(7));
      }
    }
    console.log([...keys].sort().join('\\n'));
    """
    files = [OUT / f"{lang}.{layout}.wasm" for lang in GRAMMARS]
    return sp.check_output(["node", "-e", script, *files], text=True).splitlines()


def runtime(layout, slots, symbols):
    lib = Path(sp.check_output(["rustc", "--print", "target-libdir", "--target", "wasm32-wasip1"],
                               text=True).strip())
    crt = lib / "self-contained"
    tool("wasm-ld", "--no-entry", "--import-memory", "--export-memory", "--import-table",
         "--no-stack-first", f"--global-base={slots * SLOT}", "--table-base=1",
         "-z", "stack-size=1048576", "--export=__heap_base", "--export=_initialize",
         *["--export=" + name for name in symbols], crt / "crt1-reactor.o", glue("engine"),
         artifact("libsittir_engine.rlib"), artifact("libtree-sitter.a"), crt / "libc.a",
         one(lib.glob("libcompiler_builtins-*.rlib")), "-o", OUT / f"engine.{layout}.wasm")


def grammar(lang, args):
    skip = {"--export-table", "--stack-first", "--export=malloc", "--export=free"}
    side = []
    flags = iter(args)
    for arg in flags:
        if arg == "--export":
            arg += "=" + next(flags)
        if arg not in skip:
            side.append(arg)
    # The tree-sitter rlib bundles the C implementation. Retain its Rust adapter only.
    tree = one(a for a in side if Path(a).name.startswith("libtree_sitter-") and a.endswith(".rlib"))
    local = OUT / (lang + ".rlib")
    shutil.copyfile(tree, local)
    members = sp.check_output([SDK / "llvm-ar", "t", artifact("libtree-sitter.a")], text=True).splitlines()
    tool("llvm-ar", "d", local, *members)
    side[side.index(tree)] = str(local)
    # Reuse the two addons' own 64,000,000-byte stacks. Only the runtime allocates.
    forwarding = [n for n in exports() if not n.startswith("ts_current_")]
    adapter = glue(lang, "-DGRAMMAR")
    for layout, slot in [("private", 0), ("shared", GRAMMARS[lang])]:
        side[side.index("-o") + 1] = str(OUT / f"{lang}.{layout}.wasm")
        tool("wasm-ld", adapter, *side, "--import-table", "--no-stack-first",
             f"--global-base={slot * SLOT + 1024}", f"--table-base={4096 + slot * 16384}",
             "--export=__heap_base", *["--wrap=" + name for name in forwarding])
    local.unlink()


if __name__ == "__main__":
    args = sys.argv[1:]
    if args[:2] == ["-flavor", "wasm"]:
        args = args[2:]
    if not args:
        for layout, count in [("private", 1), ("shared", len(GRAMMARS))]:
            runtime(layout, count, exports())
            runtime(layout + ".trim", count, imports(layout))
    else:
        tool("wasm-ld", *args)
        if "-o" in args:
            output = Path(args[args.index("-o") + 1])
            for lang in GRAMMARS:
                if output.name == f"sittir_{lang}.wasm":
                    grammar(lang, args)
