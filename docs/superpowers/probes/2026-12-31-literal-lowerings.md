# Literal paths before expression lowerings

This static inventory measures which literal paths appear in generated indexes. Runtime build acceptance still needs tests. [Lowerings](../specs/2026-12-30-lowerings-design.md#8-lowerings-for-code) governs the proposals. Test [complete materialization](../specs/2026-12-25-portable-api-design.md#moving-between-engines) first. A literal whose meaning depends on source bytes must be resolved before it moves.

## Coverage

The [portable vocabulary](../../../packages/common/src/portable/vocabulary-paths.ts) at [the inspected revision](https://github.com/refactory-lang/sittir/tree/c643967737102fa70456ae1016d591ffb3bd4321) has 55 paths below `literal`. For each language read the quoted keys of `PortableIds` in `packages/<language>/src/portable/index.ts` and intersect them with those paths. Check the captures in `packages/<language>/bindings.scm` and the `Under` declarations in the [vocabulary](../../../packages/types/src/vocabulary/literal.ts) and its feature folders. Normalize `char`, `none` and `template` to `character`, `null` and `interpolated`. Count parent paths once, including generated parents. The table omits the common `literal.` prefix.

✓ means the generated index lists that path. A dash means no such key. Neither predicts whether a specific value builds in a particular slot. A parent can accept a value without preserving a more specific spelling. Feature columns include declarations that add a slot to an existing path. Use the actual missing feature at dispatch.

| Path | Declarations | TS | Python | Rust | Go | Java | C# | Check |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `boolean` | base | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | direct |
| `boolean.false` | base | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | direct |
| `boolean.true` | base | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | direct |
| `character` | `characters` | – | – | ✓ | ✓ | ✓ | ✓ | character |
| `class` | `class-literals` | – | – | – | – | ✓ | ✓ | type |
| `default` | `csharp-expressions` | – | – | – | – | – | ✓ | type |
| `ellipsis` | `ellipsis-literal` | – | ✓ | – | – | – | – | singleton |
| `null` | `literal-facets` | ✓ | ✓ | – | ✓ | ✓ | ✓ | null |
| `null.undefined` | `undefined-value` | ✓ | – | – | – | – | – | null |
| `number` | base | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | direct |
| `number.float` | `literal-suffixes`, `complex-numbers`, base | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | direct |
| `number.float.hex` | `hexadecimal-floats`, `complex-numbers` | – | – | – | ✓ | ✓ | – | float |
| `number.float.leading_point` | `literal-facets`, `complex-numbers` | ✓ | ✓ | – | ✓ | ✓ | ✓ | float form |
| `number.float.scientific` | `literal-facets`, `complex-numbers` | ✓ | ✓ | – | ✓ | ✓ | ✓ | float form |
| `number.integer` | `literal-suffixes`, base | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | direct |
| `number.integer.big` | `arbitrary-precision-integers` | ✓ | ✓ | – | – | – | – | big |
| `number.integer.big.binary` | `big-integer-radixes` | ✓ | ✓ | – | – | – | – | big |
| `number.integer.big.hex` | `big-integer-radixes` | ✓ | ✓ | – | – | – | – | big |
| `number.integer.big.octal` | `big-integer-radixes` | ✓ | ✓ | – | – | – | – | big |
| `number.integer.binary` | `literal-suffixes`, base | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | direct |
| `number.integer.hex` | `literal-suffixes`, base | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | direct |
| `number.integer.imaginary` | `complex-numbers` | – | ✓ | – | ✓ | – | – | imaginary |
| `number.integer.imaginary.binary` | `imaginary-integer-radixes` | – | – | – | ✓ | – | – | imaginary |
| `number.integer.imaginary.hex` | `imaginary-integer-radixes` | – | – | – | ✓ | – | – | imaginary |
| `number.integer.imaginary.octal` | `imaginary-integer-radixes` | – | – | – | ✓ | – | – | imaginary |
| `number.integer.octal` | `octal-suffixes`, base | ✓ | ✓ | ✓ | ✓ | ✓ | – | octal |
| `number.negative` | base | ✓ | ✓ | ✓ | – | – | – | negative |
| `regex` | `regular-expressions` | ✓ | – | – | – | – | – | pattern |
| `regex.flags` | `regular-expressions` | ✓ | – | – | – | – | – | pattern |
| `regex.pattern` | `regular-expressions` | ✓ | – | – | – | – | – | pattern |
| `string` | base | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | direct |
| `string.bytes` | `byte-strings` | – | ✓ | ✓ | – | – | ✓ | bytes |
| `string.bytes.multiline` | `multiline-byte-strings` | – | ✓ | – | – | – | – | bytes |
| `string.bytes.raw` | `raw-strings` | – | ✓ | ✓ | – | – | ✓ | bytes |
| `string.bytes.raw.multiline` | `raw-string-forms` | – | ✓ | – | – | – | – | bytes |
| `string.bytes.verbatim` | `verbatim-strings` | – | – | – | – | – | ✓ | bytes |
| `string.c` | `c-strings` | – | – | ✓ | – | – | – | C string |
| `string.c.raw` | `c-strings` | – | – | ✓ | – | – | – | C string |
| `string.concatenated` | `implicit-concatenation` | – | ✓ | – | – | – | – | join |
| `string.escape` | base | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | escape |
| `string.interpolated` | `interpolated-strings` | ✓ | ✓ | – | – | – | ✓ | interpolation |
| `string.interpolated.deferred` | `format-strings` | – | ✓ | – | – | – | – | deferred |
| `string.interpolated.deferred.multiline` | `format-strings` | – | ✓ | – | – | – | – | deferred |
| `string.interpolated.deferred.raw` | `raw-string-forms` | – | ✓ | – | – | – | – | deferred |
| `string.interpolated.deferred.raw.multiline` | `raw-string-forms` | – | ✓ | – | – | – | – | deferred |
| `string.interpolated.multiline` | `format-strings` | – | ✓ | – | – | – | – | interpolation |
| `string.interpolated.raw` | `raw-interpolated-strings` | – | ✓ | – | – | – | ✓ | interpolation |
| `string.interpolated.raw.multiline` | `raw-string-forms` | – | ✓ | – | – | – | – | interpolation |
| `string.interpolated.verbatim` | `verbatim-strings` | – | – | – | – | – | ✓ | interpolation |
| `string.multiline` | `multiline-strings` | – | ✓ | – | – | ✓ | – | lines |
| `string.raw` | `raw-strings` | – | ✓ | ✓ | ✓ | – | ✓ | raw |
| `string.raw.multiline` | `raw-string-forms` | – | ✓ | – | – | – | – | combined |
| `string.text` | base | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | text |
| `string.unicode` | `unicode-strings` | – | ✓ | – | – | – | – | Unicode |
| `string.verbatim` | `verbatim-strings` | – | – | – | – | – | ✓ | verbatim |
| **Paths indexed** | **55 possible** | 25 | 39 | 19 | 22 | 19 | 25 | |

## Direct controls

- **direct** — Build the compatible path in its destination slot. Try `True` → `true`, `0X1F` → `0x1f` and an ordinary quoted string. Check values after reparse. Never silently drop a suffix, precision, sign or imaginary component.
- **text, escape** — Ordinary string elements are separate. Preserve the decoded value, including backslashes and non-ASCII characters. A target spelling must decode to the same value. Test an escape unsupported by the target. Refuse if the value cannot be established.
- **float form, octal** — Try the target's existing numeric builder first. A missing spelling is insufficient proof of a missing feature. Rust indexes `float` without separate scientific and leading-point paths. C# lacks an octal key even though octal is declared in the base. Record a builder refusal separately from feature selection. Test `.5`, `15e2` and `0o17`.

## First proposed cases

Each row uses only base forms in the result. The target builder supplies the spelling. Test the actual output and the refusal in object and arena storage. These examples assume a compatible destination type and slot.

| Check | Example input | Intended result | Refuse or defer |
| --- | --- | --- | --- |
| float | Go `0x1.8p2` | `6.0` with the same value | The projected number lost precision, the target rounds differently, or an imaginary component would vanish |
| raw | Rust `r"a\b"` | `"a\\b"`, three characters | An escape would change the backslash into a control character |
| lines | Python triple-quoted text containing a line feed | One ordinary string with an escaped line feed | Indentation, line endings or the final newline remain ambiguous |
| join | Python `"a" "b"` | `"ab"` | Comments between tokens have nowhere to go, or a part interpolates an expression |

For **raw**, compare the three-character value with a backspace. For **join**, decode the two strings separately before joining their values. Re-encode using the target builder so a trailing escape cannot absorb characters from the next part. Map both original routes to the one result.

## Cases to withhold when direct construction fails

| Check | Why a general fallback would be unsafe |
| --- | --- |
| character | A character may be a numeric code, a code unit or a scalar. A string can change type and operations. |
| type | A class literal denotes a type. A default literal depends on the context. Neither is an identifier substitution. |
| singleton, null | Ellipsis, null, undefined and a missing list item are distinct. Never invent another sentinel. |
| big, imaginary | Changing precision or discarding the imaginary component changes the value or operations. Check radixes separately. |
| negative | Preserve the contained value and its context. A negative type literal cannot become an arbitrary expression. |
| pattern | Reconcile pattern syntax, flags and matching behavior as a unit before rewriting any part. |
| bytes, C string | Validate encoding, embedded zeros, termination and type. A text literal alone provides no such guarantee. |
| interpolation, deferred | Preserve evaluation, order, conversion and deferred formatting. A string with expressions is a compound input. |
| combined | A raw multiline string requires one row that handles both constraints directly. Never chain the two single-form proposals. |
| Unicode, verbatim | Check prefix semantics and quote escaping before treating either as ordinary text. |

## Next expressions

After the literal cases, examine unary plus on a known numeric operand and a negated comparison with proven complementary operators. Use coercion, overloads and repeated evaluation as negative cases. Enumerate the actual feature differences before proposing a row. Optional chaining and object-to-map conversion remain later examples.
