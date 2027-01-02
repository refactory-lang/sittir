# Portable modules that write each function and type once

A trial for [the portable API's generated code](../../specs/2026-12-25-portable-api-design.md#9-the-generated-code), run on `a2bd1af8f`. The scripts rewrite generated files; the generator isn't changed. [The plan's Task 13](../../plans/2026-11-13-portable-generated-builders.md) builds it.

| script | what it rewrites |
| --- | --- |
| [`functions.cjs`](functions.cjs) | `build.ts`: slot functions with the same code become one, with the slot's name as an argument |
| [`inputs.cjs`](inputs.cjs) | `build.ts`, after `functions.cjs`: the shared slot types `_I0`, `_I1`, … become members of an interface |
| [`reader.cjs`](reader.cjs) | `project.ts`: functions with the same code become one |
| [`types.cjs`](types.cjs) | `map.ts`: each repeated union and object type stands once, as a member of an interface |
| [`same.mjs`](same.mjs) | compares two built packages: reads, builds, and what they refuse |

Run them from the repo root. Each names its arguments in its first lines. A rewritten module goes into a copy of the package, never into `packages/`.

## Sizes

Source in MB, before → after.

| | slot functions | `build.ts` | `map.ts` | `project.ts` |
| --- | --- | --- | --- | --- |
| typescript | 908 → 136 | 7.6 → 1.9 | 3.7 → 0.4 | 0.98 → 0.86 |
| rust | 1,258 → 127 | 8.4 → 2.2 | 3.8 → 0.4 | 1.32 → 1.03 |
| c# | 2,240 → 127 | 14.9 → 3.5 | 10.3 → 0.6 | 1.96 → 1.81 |
| python | 419 → 90 | 4.0 → 1.3 | 2.2 → 0.3 | 0.53 → 0.48 |
| java | 798 → 110 | 3.8 → 1.4 | 1.7 → 0.2 | 0.83 → 0.77 |
| go | 422 → 86 | 3.3 → 0.9 | 1.3 → 0.2 | 0.44 → 0.37 |

`build.js` as shipped: typescript 7.7 → 1.2 MB, c# 15.4 → 2.3 MB.

## Times

The least of 11 runs each, on a laptop that was busy with other work, so only the direction counts.

| | before | after |
| --- | --- | --- |
| typescript, start of a portable engine | 124 ms | 68 ms |
| typescript, first build of two files | 94 ms | 68 ms |
| typescript, the same, warm | 13.6 ms | 12.9 ms |
| c#, start, in a run of its own | 607 ms | 311 ms |

## Checked

- **Types:** typescript and c# compile with their tests, those of what must not compile included, with no new error.
- **Behaviour, typescript, object and arena storage:** 77 files with 80,845 structures read and build the same. Seven odd values in each of 297 slots: the same 1,685 are refused, with the same text.
- **An importer of the built package,** with `skipLibCheck: false`: the same number of errors for the same wrong code, and none from the shipped declarations.
- **Hovers** over `expression` of a read `return` and `callee` of a read call are the same text. With `type` aliases in place of the interface they showed `_M1` and `_M70`.
- **Compile errors** name the types. Today a wrong value in a build is reported against `'_I1 | undefined'`.

**Not checked:** behaviour in the other five languages, ARM64, and the functions that say what a path lacks (`…$lacked`), which the scripts leave as they are.
