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

## One literal suite

Exercise every path above against every target in the same change. The 330 cells are test obligations, including negative controls. The index alone never determines a result. For abstract paths use a portable structure. Test parts such as escapes in their containing slot. Include a parsed example wherever the source grammar admits it.

**Read each row after the normal direct attempt.** “direct” keeps the existing builder and its normal refusal. “refuse” calls out a dangerous substitution when the direct form fails. A path in the third column proposes a call to the corresponding target `build.literal` entry. It may lower again. The preceding table gives the declaring features. The shortest missing prefix identifies the actual feature. A base spelling gap uses existing binding rules or a refusal until a feature distinction is established.

The candidate's name is the final component of the called path. Its mandatory call must be available under [the wiring rules](../specs/2026-12-30-lowerings-design.md#nested-calls-and-cycles). A candidate requires the indicated value and type semantics at the destination. A call to a byte, C, arbitrary-precision, imaginary, deferred or interpolated form requires those semantics to survive through the terminal builder. A missing fact, rejected destination slot, unsupported suffix or lost comment blocks that candidate. These are proposed cases for verification, not implemented conversions.

| Input path under `literal` | Fixture | Next call or decision | Condition or negative control |
| --- | --- | --- | --- |
| `boolean` | Boolean value true | direct | Choose the matching Boolean form. No truthiness conversion. |
| `boolean.false` | false | direct | Retain false even where an option defaults to absence. |
| `boolean.true` | true | direct | Python True and TypeScript true share a value. |
| `character` | A single character A | refuse | A character, rune and one-character string may have different types. Test a non-BMP value too. |
| `class` | A class literal | refuse | Require the same type object. Never replace with its name. |
| `default` | A contextual default | refuse | No invented zero or null without the destination type. |
| `ellipsis` | Ellipsis | refuse | Keep the singleton distinct from a hole. |
| `null` | Null literal | refuse | No substitution of a list hole or absent slot. |
| `null.undefined` | Undefined literal | refuse | Never coalesce with null or omission. |
| `number` | 42 and 1.5 | direct | Resolve by value to a permitted numeric form. No lossy conversion through a host number. |
| `number.float` | 6.0 and negative zero | direct | Keep float semantics, precision, sign, suffix and imaginary status. |
| `number.float.hex` | 0x1.8p2 | `number.float` | Write exactly 6.0 when precision and all other attributes survive. |
| `number.float.leading_point` | .5 | `number.float` | After direct form selection fails, allow 0.5 with the same value and type. |
| `number.float.scientific` | 15e2 | `number.float` | Allow an exact float representation of 1500, never an implicit integer. |
| `number.integer` | 42 and a suffixed 42 | direct | Do not erase a suffix that carries type or width. |
| `number.integer.big` | 9007199254740993 as a big integer | refuse | No fallback to machine integer or float. |
| `number.integer.big.binary` | Big binary 101 | `number.integer.big` | Preserve arbitrary precision and magnitude 5. Change only the radix. |
| `number.integer.big.hex` | Big hex FF | `number.integer.big` | Preserve arbitrary precision and magnitude 255. |
| `number.integer.big.octal` | Big octal 17 | `number.integer.big` | Preserve arbitrary precision and magnitude 15. |
| `number.integer.binary` | 0b101 | `number.integer` | Allow magnitude 5 only with identical integer semantics. |
| `number.integer.hex` | 0xFF | `number.integer` | Require compatible signedness and width. Preserve suffix meaning. |
| `number.integer.imaginary` | Imaginary 3 | refuse | Never drop the imaginary unit. |
| `number.integer.imaginary.binary` | Imaginary binary 101 | `number.integer.imaginary` | Require the same imaginary value, magnitude 5. |
| `number.integer.imaginary.hex` | Imaginary hex FF | `number.integer.imaginary` | Require the same imaginary value, magnitude 255. |
| `number.integer.imaginary.octal` | Imaginary octal 17 | `number.integer.imaginary` | Require the same imaginary value, magnitude 15. |
| `number.integer.octal` | 0o17 | `number.integer` | Allow 15 only if the base-path gap can be expressed by the target builder. Never invent a feature. |
| `number.negative` | Negative literal containing 1 | refuse | Do not introduce an expression in a type position. Preserve the child. |
| `regex` | Pattern with flags | refuse | Treat pattern, engine semantics and flags as a unit. |
| `regex.flags` | Case-insensitive flag | refuse | Never drop or silently reinterpret a flag. |
| `regex.pattern` | Escaped pattern text | refuse | No rewrite as an ordinary string. |
| `string` | Quoted text with a quote | direct | Build individual parts in order. Check decoded content. |
| `string.bytes` | Bytes 00 and FF | refuse | Require byte semantics and exact octets. |
| `string.bytes.multiline` | Two lines of bytes | `string.bytes` | Preserve line endings and every byte. |
| `string.bytes.raw` | Raw bytes with a backslash | `string.bytes` | Re-encode once without interpreting text escapes. |
| `string.bytes.raw.multiline` | Two lines of raw bytes | `string.bytes.multiline` | Remove raw syntax while preserving octets. Allow nested byte lowering. |
| `string.bytes.verbatim` | Verbatim bytes with doubled quotes | `string.bytes` | Require the same encoded bytes and byte type. |
| `string.c` | Nul-terminated C string | refuse | Require compatible termination and interior-zero constraints. |
| `string.c.raw` | Raw C string | `string.c` | Preserve bytes and the terminator exactly. |
| `string.concatenated` | Adjacent a and b | `string` | Join decoded constants as ab. Preserve boundary trivia or refuse. |
| `string.escape` | Escape for a line feed | direct | Encode the same value in context. Refuse an unknown escape. |
| `string.interpolated` | One replacement field | refuse | No implicit formatting, conversion or evaluation change. |
| `string.interpolated.deferred` | Deferred field | refuse | Retain deferred evaluation and metadata. |
| `string.interpolated.deferred.multiline` | Multiline deferred field | `string.interpolated.deferred` | Only re-encode constant text. Keep the deferred field. |
| `string.interpolated.deferred.raw` | Raw deferred field | `string.interpolated.deferred` | Preserve fields, conversions and timing. |
| `string.interpolated.deferred.raw.multiline` | Raw multiline deferred field | `string.interpolated.deferred.multiline` | Remove raw syntax first. Preserve deferred semantics at every step. |
| `string.interpolated.multiline` | Multiline field | `string.interpolated` | Preserve expressions, formatting, order and line endings. |
| `string.interpolated.raw` | Raw interpolation | `string.interpolated` | Escape only constant text. Preserve brace semantics. |
| `string.interpolated.raw.multiline` | Raw multiline interpolation | `string.interpolated.multiline` | Preserve field routes and allow nested multiline lowering. |
| `string.interpolated.verbatim` | Verbatim interpolation | `string.interpolated` | Decode quotes once, preserve replacements. |
| `string.multiline` | Two lines of text | `string` | Resolve indentation and final newline before encoding. |
| `string.raw` | Raw backslash followed by b | `string` | Encode a literal backslash and b, never backspace. |
| `string.raw.multiline` | Two raw lines with a backslash | `string.multiline` | Retain the line break, then let the multiline entry build or lower. |
| `string.text` | An ordinary text part | direct | Check it in its containing literal. No opaque parent span. |
| `string.unicode` | Unicode prefix and non-ASCII text | `string` | Require identical text semantics. Never discard a meaningful encoding. |
| `string.verbatim` | Verbatim doubled quote | `string` | Re-encode the quote and preserve literal backslashes. |

### Acceptance

For each cell record the direct result, each nested call in order, the terminal target path or located refusal, and the reason. Check a successful result against the original value independently of both engines. Then render, reparse and compare the target form, including trivia. Compare both storages and worker versus native results. Never infer a successful conversion solely from matching renderings.

For a proposed call test the eligible case and a failure of its stated condition. Include a target with the intermediate builder, one requiring another lowering and one with no permissible result. Test the same input as a root where allowed, in a compatible parent and in an incompatible slot. Verify the generated input and return types. Compare cold and warm runs with changed values and preferences.

A single source occurrence can have several ordered lowering steps. A concatenation that consumes two occurrences must record both. Decode each literal before joining its value so a trailing escape cannot absorb characters from the next part. Re-encode only at the terminal form.

### Scalar formatting controls

Run the same 330 cells with [`coerceScalarFormatting`](../specs/2026-12-25-portable-api-design.md#non-structural-formatting) off and on. Use the applicable [target preferences](../specs/2026-12-25-formatting-design.md#literal-preferences) in the enabled run. Expect the same paths, ordered lowering decisions and refusals. Check exact stored spelling before rendering, then independently compare the reparsed value and type. For any unsupported preference, test option validation separately from the build.

| Witness | Expected result |
| --- | --- |
| `0Xdeadbeef`, lowercase prefix, upper digits, groups of four | `0xDEAD_BEEF` where the grammar admits it. Change each preference independently too. |
| `9007199254740993n`, groups of three | `9_007_199_254_740_993n` in a target admitting this spelling. Keep the bigint suffix and all digits. |
| `15e-2`, upper marker | `15E-2`. No change to an ordinary decimal form. Preserve signed zero and extreme exponents in separate cases. |
| `'getUserID'`, double quotes and snake case identifiers | `"getUserID"`. Also check a string key, embedded quotes, a backslash and a newline. Verify decoded text and escape boundaries. |
| Explicit escape parts or interpolations | Keep every supplied child, its route and order. Skip preferences incompatible with the parts. |
| Hex integer lowered to an integer | Apply only final integer preferences, with no leftover hex prefix. Without an eligible lowering the original refusal stands. |
| Fixed tokens, character, byte, raw and verbatim forms | No new conversions. Test the existing direct and lowered outcomes separately. |

Check both a loose spelling and a projected value that lost its source spelling. Exercise standalone builds, parent slots and foreign attachment. A second placement or render never repeats formatting. Use strict inputs as byte-exact controls.

## Next expressions

After the literal cases, examine unary plus on a known numeric operand and a negated comparison with proven complementary operators. Use coercion, overloads and repeated evaluation as negative cases. Enumerate the actual feature differences before proposing a row. Optional chaining and object-to-map conversion remain later examples.
