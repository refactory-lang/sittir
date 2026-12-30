/**
 * What a callback's draft of a node reads and takes: a property for each
 * accessor of the node, a list as an array of its items, a leaf by its text,
 * and wherever a node goes, a part of the draft or what `build` returns.
 * Each marked line is refused for the reason it gives.
 *
 * Compile-time only: `pnpm run type-check:cross-language`.
 */

import type { Draft, DraftArray, DraftBuilders, DraftCallback, DraftNode, Engine } from '@sittir/types';
import python, { type Call, type FunctionDefinition, type PythonAPI, type ReturnStatement } from '@sittir/python';
import rust, { type Block, type CallExpression, type FunctionItem, type Identifier, type LetDeclaration, type MacroInvocation, type Parameter, type RustAPI, type SourceFile } from '@sittir/rust';
import typescript, { type Array as ArrayLiteral, type FormalParametersElements, type FunctionDeclaration, type Program, type TypescriptAPI } from '@sittir/typescript';

declare function editRust<N>(edit: DraftCallback<N, DraftBuilders<Engine<RustAPI>['build']>>): void;
declare function editTypescript<N>(edit: DraftCallback<N, DraftBuilders<Engine<TypescriptAPI>['build']>>): void;
declare function editPython<N>(edit: DraftCallback<N, DraftBuilders<Engine<PythonAPI>['build']>>): void;
declare const live: Identifier.Bound;
declare const parsed: Identifier.Parsed;
declare const text: string;

type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
declare function same<T extends true>(): T;

editTypescript<FunctionDeclaration>((draft, build) => {
	if (Array.isArray(draft.parameters)) return draft.parameters.push(build.requiredParameter({ name: 'count', type: typescript.kinds.NumberKeyword }));
	return draft.parameters.receiver;
});
editTypescript<FormalParametersElements>((draft) => draft.unshift(...draft.splice(1, 1)));
editTypescript<FunctionDeclaration>((draft) => {
	draft.name = 'current';
	if (Array.isArray(draft.parameters)) draft.parameters.reverse();
});

editRust<FunctionItem>((draft, build) => {
	same<Same<typeof draft, Draft<FunctionItem>>>();
	draft.name = 'renamed';
	draft.name = text;
	draft.name = build.identifier('class');
	draft.name = live;
	draft.name = parsed;
	const { name } = draft;
	draft.name = name;
	const spelled: string = draft.name.text;
	const asynchronous: boolean = draft.async;
	draft.async = !asynchronous;
	draft.returnType = undefined;
	draft.returnType = rust.kinds.BoolKeyword;
	draft.returnType = 'X';
	draft.returnType = { $type: rust.kinds.TupleType, elements: ['A', 'B'] };
	draft.parameters = ['self', { $type: rust.kinds.Parameter, name: 'x', type: 'X' }];
	draft.body.statements.pop();
	draft.$trivia.with({ leading: ['// first'], trailing: [] });
	draft.name.$trivia.with({ leading: draft.$trivia.leading() });
	return spelled;
});

editRust<FunctionItem>((draft, build) => {
	if (!Array.isArray(draft.parameters)) return draft.parameters.receiver;
	const { parameters } = draft;
	[parameters[0], parameters[1]] = [parameters[1]!, parameters[0]!];
	for (const part of parameters) {
		if (part.content.$type !== rust.kinds.Parameter) continue;
		const parameter: Draft<Parameter> = part.content;
		parameter.name = build.identifier('y');
		parameter.type = rust.kinds.U8Keyword;
	}
	parameters.push(build.parameter({ name: 'x', type: 'X' }), parameters[0]!);
	draft.parameters = parameters.filter((part) => part.content.$type !== rust.kinds.Parameter);
	return parameters.sort();
});

editRust<SourceFile>((draft, build) => {
	for (const statement of draft.statements) if (statement.$type === rust.kinds.FunctionItem) statement.name = 'z';
	draft.statements.push(build.functionItem({ name: 'made', parameters: [], body: build.block() }));
	const first = draft.statements[0]!;
	draft.statements = [first, first];
	draft.statements.length = 0;
});

editRust<LetDeclaration>((draft, build) => {
	const value = draft.value;
	if (value === undefined) return;
	if (value.$type === rust.kinds.TrueKeyword) draft.value = rust.kinds.FalseKeyword;
	if (value.$type === rust.kinds.UnitExpression) value.$trivia.with({ leading: ['/* nothing */'] });
	draft.value = build.callExpression({ function: 'f', arguments: [value, build.identifier('x'), rust.kinds.TrueKeyword] });
	draft.value = build.block({ statements: [build.expressionStatement.terminated(value)] });
});

editRust<CallExpression>((draft, build) => {
	draft.arguments = [draft.arguments[0]!, live, build.identifier('x'), rust.kinds.TrueKeyword];
	const first = draft.arguments[0]!;
	if ('text' in first) {
		first.text = 'y';
		// @ts-expect-error A forwarded leaf keeps its text type.
		first.text = 3;
	}
	draft.arguments.push(draft.function, build.callExpression({ function: 'f', arguments: [] }));
	draft.arguments = draft.arguments.map((argument) => argument);
	draft.function = build.callExpression({ function: draft.function, arguments: draft.arguments });
});

editTypescript<ArrayLiteral>((draft, build) => {
	for (const element of draft.elements) if (element !== null && element.$type === typescript.kinds.True) element.$trivia.with({ leading: [] });
	draft.elements.push(null, build.array([]), typescript.kinds.True, draft.elements[0]!);
	draft.elements.fill(null, 1);
});

editTypescript<Program>((draft) => void draft.statements.splice(0));

editPython<ReturnStatement>((draft, build) => {
	draft.expressions = build.call({ callee: 'f', arguments: [] });
	draft.expressions = undefined;
});
editPython<Call>((draft) => {
	for (const argument of Array.isArray(draft.arguments) ? draft.arguments : []) {
		if (argument.$type !== python.kinds.Lambda) continue;
		const { body } = argument;
		argument.body = body;
	}
});

editRust<FunctionItem>((draft, build) => {
	// @ts-expect-error a required slot is not cleared
	draft.body = undefined;
	// @ts-expect-error a block is no name
	draft.name = draft.body;
	// @ts-expect-error a block is no name, built in the callback either
	draft.name = build.block();
	// @ts-expect-error a function item has no such slot
	void draft.nothing;
	// @ts-expect-error a list takes an array of its items
	draft.parameters = draft.body;
	draft.name.text = 'x';
	// @ts-expect-error a leaf's text is a string
	draft.name.text = 7;
	// @ts-expect-error a leaf's text is not cleared
	draft.name.text = undefined;
	// @ts-expect-error the kind of a part does not change
	draft.$type = rust.kinds.Block;
});
editRust<Block>((draft, build) => {
	// @ts-expect-error a parameter is no statement, in the config of a block either
	build.block({ statements: [build.parameter({ name: 'x', type: 'X' })] });
	// @ts-expect-error a parameter is no statement
	draft.statements.push(build.parameter({ name: 'x', type: 'X' }));
	// @ts-expect-error an array has no move
	draft.statements.move(0, 1);
	// @ts-expect-error a list that may be empty is emptied by an empty array
	draft.statements = undefined;
});
editTypescript<FormalParametersElements>((draft) => {
	// @ts-expect-error a hole goes only where a list may have one
	draft.push(null);
});
// @ts-expect-error a callback has finished when it returns
editRust<FunctionItem>(async (draft) => void (draft.name = 'x'));
// @ts-expect-error a callback has finished when it returns
editRust<FunctionItem>((draft) => Promise.resolve(draft));

editRust<FunctionItem>((draft) => draft);
editRust<FunctionItem>((draft) => (draft.name = 'x'));
editRust<FunctionItem>((draft) => draft.body.statements.splice(0, 1));

declare function rename(draft: Draft<FunctionItem>): void;
declare function either(draft: Draft<FunctionItem | FunctionDefinition>): void;
editRust<FunctionItem>(rename);
editRust<FunctionItem>(either);

declare const builders: DraftBuilders<Engine<RustAPI>['build']>;
declare const engine: Engine<RustAPI>;
declare const part: Draft<Parameter>;
declare const flag: Draft<typeof rust.kinds.TrueKeyword>;
export const made: DraftNode<typeof rust.kinds.Parameters> = builders.parameters([part, part]);
export const items: DraftArray<Parameter> = [part];
builders.returnExpression(flag);
builders.arguments([flag, part.name.$type === rust.kinds.Identifier ? part.name : flag]);
// @ts-expect-error a part goes only to the build of its own callback
engine.build.parameters([part]);
// @ts-expect-error a part goes only to the build of its own callback
engine.render(part);

editRust<FunctionItem>((draft) => {
	for (const statement of draft.body.statements) {
		if (engine.is.expressionStatement.terminated(statement)) statement.$type satisfies typeof rust.kinds.ExpressionStatement;
		if (engine.is.letDeclaration(statement)) statement.type = undefined;
	}
});

editRust<MacroInvocation>((draft) => {
	const last = draft.callee.$type === rust.kinds.Identifier ? draft.callee : draft.callee.name;
	if (engine.is.identifier(draft.callee)) draft.callee.text.trim();
	else void draft.callee.name;
	// @ts-expect-error a guard tells one part of a union from the others
	if (engine.is.identifier(draft.callee)) void draft.callee.name;
	return last;
});

editRust<rust.ParametersElements>((draft, build) => {
	// @ts-expect-error The draft is the array of groups.
	void draft.items;
	for (const group of draft) {
		const kind: typeof rust.kinds.AttributedParameter = group.$type;
		group.attributes.push(build.attributeItem(build.attribute({ path: 'test' })));
		if ('name' in group) group.name = build.identifier('renamed');
		// @ts-expect-error No content kind has this slot.
		group.noSuchField = kind;
	}
});

editRust<rust.ArgumentsElements>((draft) => {
	const argument = draft[0]!;
	const expression: Draft<rust.Expression> = argument.expression;
	if (expression.$type === rust.kinds.ParenthesizedExpression) {
		expression.expression = 'renamed';
	}
});

editTypescript<typescript.ImportSpecifiers>((draft) => {
	for (const specifier of draft) {
		specifier.text = 'local';
		specifier.typeOnly = true;
		// @ts-expect-error The text of an identifier is a string.
		specifier.text = 1;
	}
});
