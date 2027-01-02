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

import type { DraftBuilders, Engine } from '@semmetree/types';
import type rust from '@semmetree/rust';
import type { RustAPI } from '@semmetree/rust';
import type { PythonAPI } from '@semmetree/python';
import type typescript from '@semmetree/typescript';
import type { TypescriptAPI } from '@semmetree/typescript';
import type { CsharpAPI } from '@semmetree/csharp';

declare const rs: Engine<RustAPI>;
declare const rsStrict: Engine<RustAPI, 'strict'>;
declare const py: Engine<PythonAPI>;
declare const ts: Engine<TypescriptAPI>;
declare const cs: Engine<CsharpAPI>;
declare const tsDraft: DraftBuilders<Engine<TypescriptAPI>['build']>;
declare const rsStrictDraft: DraftBuilders<Engine<RustAPI, 'strict'>['build']>;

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
rs.build.expressionStatement.terminated(misspelled);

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

// Where a place takes several untagged configs, one of them has to take the whole value: its keys and what they hold.
// TypeScript alone admits a value that fits one config while its other keys belong to another.
// @ts-expect-error `value` is a key of a with item, which stands in the same place as the list's config
py.build.withClauseBare({ items: ['a'], value: 'b' });
declare const maybeBoth: { readonly value: string; readonly items?: readonly string[] };
// @ts-expect-error a value whose type may hold the keys of both, as with an optional key no config names
py.build.withClauseBare(maybeBoth);
declare const program: typescript.Program.Bound;
declare const broken: typescript.BreakStatement.Bound;
// @ts-expect-error a block's options beside its config's key, with a value the config refuses
ts.build.statementBlock({ terminator: null, statements: program });
// @ts-expect-error the same before the statements
ts.build.statementBlock({ terminator: null, statements: program }, broken);
// @ts-expect-error a static block's key beside the option of the block it holds
ts.build.classStaticBlock({ terminator: null, body: program });
// @ts-expect-error a module block takes no program
ts.build.moduleBlock({ terminator: null, statements: program });
// @ts-expect-error the same in a nested config
ts.build.functionDeclaration({ name: 'f', parameters: ts.build.formalParameters(), body: { terminator: null, statements: program } });
declare const source: rust.SourceFile.Bound;
declare const parameter: rust.Parameter.Bound;
// @ts-expect-error an option beside a key of an item's config
rs.build.parametersElements({ delimiter: 0, content: source }, parameter);
// @ts-expect-error an option beside a key of an item's config, in the strict builder
rsStrict.build.parametersElements({ delimiter: 0, content: source }, parameter);
// The builders of an edit callback refuse the same.
// @ts-expect-error a block's options beside its config's key, with a value the config refuses
tsDraft.statementBlock({ terminator: null, statements: program });
// @ts-expect-error a static block's key beside the option of the block it holds
tsDraft.classStaticBlock({ terminator: null, body: program });
// @ts-expect-error an option beside a key of an item's config, in the strict builder
rsStrictDraft.parametersElements({ delimiter: 0, content: source }, parameter);
export const draftOptionsAndItems = [tsDraft.statementBlock({ terminator: null, statements: [broken] }), rsStrictDraft.parametersElements({ delimiter: 0 }, parameter)];
export const optionsAndItems = [
	ts.build.statementBlock({ terminator: null, statements: [broken] }),
	ts.build.statementBlock({ terminator: null }, broken),
	ts.build.statementBlock({ terminator: null }),
	ts.build.statementBlock({ statements: [broken] }),
	ts.build.classStaticBlock({ terminator: null, body: [broken] }),
	ts.build.classStaticBlock({ terminator: null, statements: [broken] }),
	ts.build.functionDeclaration({ name: 'f', parameters: ts.build.formalParameters(), body: { terminator: null, statements: [broken] } }),
	rs.build.parametersElements({ delimiter: 0 }, parameter),
	rsStrict.build.parametersElements({ delimiter: 0 }, parameter),
	rs.build.parametersElements({ content: parameter }, parameter),
	py.build.withClauseBare({ items: ['a'] }),
	py.build.withClauseBare({ value: 'b' })
];
declare const anything: any;
// @ts-expect-error a value typed any is refused inside a config, by its key
export const refusedAny = rs.build.block({ trailingExpression: anything });


// A slot that refuses words (`function` refuses `self`) carries its refused words on its loose string; the string is no
// config shape, so its method names and its numeric index declare no key of a config there.
// @ts-expect-error a numeric key in a tagged config at a slot that refuses words
rs.build.callExpression({ function: { $type: rs.kinds.Block, 123: 'dropped' }, arguments: [] });
// @ts-expect-error a string method name in a tagged config at a slot that refuses words
rs.build.callExpression({ function: { $type: rs.kinds.Block, charAt: 1 }, arguments: [] });
// @ts-expect-error a string property name in a tagged config at a slot that refuses words
rs.build.callExpression({ function: { $type: rs.kinds.Block, length: 1 }, arguments: [] });
export const wordSlotKeys = rs.build.callExpression({ function: { $type: rs.kinds.Block, statements: [] }, arguments: [] });
// @ts-expect-error a config without its tag, where the slot takes several kinds
rs.build.callExpression({ function: { statements: [] }, arguments: [] });

// A builder of one slot takes that slot's configs too, told apart by their `$type`. A config without one is the
// builder's own, so a key that only the slot's kinds declare refuses it.
// @ts-expect-error `operator` is a unary expression's key
ts.build.awaitExpression({ expression: 'x', operator: '-' });
// @ts-expect-error the same in C#
cs.build.awaitExpression({ expression: 'x', operator: '-' });
// @ts-expect-error `left` is a binary expression's key
rs.build.returnExpression({ expression: 'x', left: 'y' });
// @ts-expect-error a slice type has no length
rs.build.sliceType({ element: 'T', length: '3' });
// @ts-expect-error `!a` has no left side
cs.build.prefixUnaryExpression.operator.bang({ argument: 'x', left: 'y' });
// @ts-expect-error `bounded` is a where predicate's key, and predicates are of several kinds
rs.build.whereClause({ wherePredicates: [], bounded: 'T' });
export const ownKeys = [ts.build.awaitExpression({ expression: 'x' }), rs.build.returnExpression({ expression: 'x' }), rs.build.sliceType({ element: 'T' }), rs.build.arrayType({ element: 'T', length: '3' }), cs.build.prefixUnaryExpression.operator.bang({ argument: 'x' })];
export const heldKeys = ts.build.awaitExpression({ $type: ts.kinds.UnaryExpression, operator: '-', argument: 'x' });
