/**
 * A builder whose input is generic refuses a key its kind does not declare:
 * a loose builder at every depth (the input's own config, a config nested in a
 * field, a list item's config, a config nested past any fixed depth), and a
 * strict builder whose config is generic, one with numeric text slots.
 * TypeScript's own excess-property check does not reach a generic parameter, so
 * the refusal walks the input beside its declared shape instead.
 *
 * Compile-time only: `pnpm run type-check:cross-language`.
 */

import type { Engine } from '@sittir/types';
import type { RustAPI } from '@sittir/rust';
import type { PythonAPI } from '@sittir/python';

declare const rs: Engine<RustAPI>;
declare const rsStrict: Engine<RustAPI, 'strict'>;
declare const py: Engine<PythonAPI>;

// @ts-expect-error a misspelled key refuses the call
rs.build.block({ statements: [], statments: [] });
// @ts-expect-error a misspelled key in a nested config refuses the call
rs.build.functionItem({ name: 'f', parameters: rs.build.parameters(), body: { statments: [] } });
// @ts-expect-error a misspelled key in a tagged nested config refuses the call
rs.build.block({ trailingExpression: { $type: rs.kinds.Block, statments: [] } });
// @ts-expect-error a misspelled key in a list item's config refuses the call
rs.build.block({ statements: [{ $type: rs.kinds.ExpressionStatement, content: 'a', contnt: 'b' }] });
// @ts-expect-error a misspelled key at depth three refuses the call
rs.build.block({ trailingExpression: { $type: rs.kinds.Block, trailingExpression: { $type: rs.kinds.Block, trailingExpression: { $type: rs.kinds.Block, statments: [] } } } });
// @ts-expect-error a python builder refuses a misspelled key as well
py.build.ifStatement({ condition: 'x', consequence: py.build.block(), altrnative: [] });

// @ts-expect-error a numeric builder refuses a misspelled key
rs.build.integerLiteralDecimal({ content: 1, sufix: 'u8' });
// @ts-expect-error a strict numeric builder, whose config is generic as well, refuses a misspelled key
rsStrict.build.integerLiteralDecimal({ content: 1, sufix: 'u8' });

// @ts-expect-error a polymorph form builder refuses a misspelled key
rs.build.attribute.input({ path: 'x', valu: 'y' });
declare const misspelled: { readonly $type: typeof rs.kinds.Block; readonly statments: readonly [] };
// @ts-expect-error a polymorph form builder refuses a misspelled key inside a declared value
rs.build.expressionStatement.withSemi(misspelled);

// @ts-expect-error a numeric key refuses the call
rs.build.block({ statements: [], 123: 'dropped' });
// @ts-expect-error a numeric key in a tagged nested config refuses the call
rs.build.block({ trailingExpression: { $type: rs.kinds.Block, statements: [], 123: 'dropped' } });
// @ts-expect-error a list spread into a config lands under numeric keys, which refuse the call
rs.build.block({ statements: [], ...[rs.build.expressionStatement('a')] });
declare const symbolKey: unique symbol;
// @ts-expect-error a symbol key refuses the call
rs.build.block({ statements: [], [symbolKey]: 1 });
// @ts-expect-error a polymorph form builder refuses a numeric key
rs.build.attribute.input({ path: 'x', 0: 'y' });
// @ts-expect-error a function carrying config fields refuses a misspelled key among them
rs.build.block(Object.assign(() => {}, { statements: [], statments: [] }));
// @ts-expect-error a list carrying config fields refuses a misspelled key among them
rs.build.block(Object.assign([], { statements: [], statments: [] }));

// A node is an object holding a source stamp or a tree token, which no literal carries, so a literal with node members
// is a config and those members are undeclared keys.
// @ts-expect-error a config carrying a render method is a config, and the render method an undeclared key
rs.build.block({ trailingExpression: { $type: rs.kinds.Block, $render: () => '', statements: [] } });
// @ts-expect-error a config naming a source is a config, and `$source` an undeclared key
rs.build.block({ trailingExpression: { $type: rs.kinds.Block, $source: 2, statements: [] } });

export const declaredKeys = rs.build.block({ statements: [], trailingExpression: 'a' });
export const nestedKeys = rs.build.functionItem({ name: 'f', parameters: rs.build.parameters(), body: { statements: [] } });
export const listItemKeys = rs.build.block({ statements: [{ $type: rs.kinds.ExpressionStatement, content: 'a' }] });
export const deepKeys = rs.build.block({ trailingExpression: { $type: rs.kinds.Block, trailingExpression: { $type: rs.kinds.Block, trailingExpression: { $type: rs.kinds.Block, statements: [] } } } });
export const numericKeys = rs.build.integerLiteralDecimal({ content: 1 });
export const strictNumericKeys = rsStrict.build.integerLiteralDecimal({ content: 1 });
export const pythonKeys = py.build.ifStatement({ condition: 'x', consequence: py.build.block() });

// The two shapes whose keys stay unchecked, each admitted:
// an untagged config where the place declares several untagged configs (a kind's own and its bare slot's) is checked
// against the keys of all of them together, so `bounded`, a where predicate's key, passes in a where clause's config;
export const uncheckedSeveralConfigs = rs.build.whereClause({ wherePredicates: [], bounded: 'T' });
// a value typed `any` proves nothing;
declare const anything: any;
export const uncheckedAny = rs.build.block({ trailingExpression: anything });


// A slot that refuses words (`function` refuses `self`) carries its refused words on its loose string; the string is no
// config shape, so its method names and its numeric index declare no key of a config there.
// @ts-expect-error a numeric key in a tagged config at a slot that refuses words
rs.build.callExpression({ function: { $type: rs.kinds.Block, 123: 'dropped' }, arguments: [] });
// @ts-expect-error a numeric key in an untagged config at a slot that refuses words
rs.build.callExpression({ function: { statements: [], 123: 'dropped' }, arguments: [] });
// @ts-expect-error a string method name in an untagged config at a slot that refuses words
rs.build.callExpression({ function: { statements: [], charAt: 1 }, arguments: [] });
// @ts-expect-error a string method name in a tagged config at a slot that refuses words
rs.build.callExpression({ function: { $type: rs.kinds.Block, charAt: 1 }, arguments: [] });
// @ts-expect-error a string property name in a tagged config at a slot that refuses words
rs.build.callExpression({ function: { $type: rs.kinds.Block, length: 1 }, arguments: [] });
export const wordSlotKeys = rs.build.callExpression({ function: { $type: rs.kinds.Block, statements: [] }, arguments: [] });
export const wordSlotUntaggedKeys = rs.build.callExpression({ function: { statements: [] }, arguments: [] });
