/**
 * Type-level pins for what a builder admits where a slot names a node: a
 * node of the slot's kinds, built, parsed or a draft, checked by kind; never
 * a node of another kind, and never the storage shape.
 *
 * Compile-time only: `pnpm --filter @semmetree/typescript type-check`.
 */

import type * as T from '../src/types.ts';
import typescript from '../src/index.ts';
import { createEngine } from '@semmetree/common';

const ts = await createEngine(typescript);
const tsStrict = await createEngine(typescript, { api: 'strict' });

export function draftsIntoBuilders(): string[] {
	const fn = ts.parse('function f(a) { a; }\n').statements()[0]!;
	if (!ts.is.functionDeclaration(fn)) return [];
	const body = fn.body();
	const draftBody = body.$with.statements(...body.statements());
	const elements = fn.parameters();
	if (elements === undefined || !('$type' in elements) || !ts.is.formalParametersElements(elements)) return [];
	const [first, ...rest] = elements;
	if (first === undefined) return [];
	const draftParams = ts.build.formalParametersElements(first, ...rest);
	return [
		ts.build.functionDeclaration({ name: 'g', parameters: ts.build.formalParameters(), body: draftBody }).$render(),
		ts.build.functionDeclaration({ name: 'g', parameters: draftParams, body: ts.build.statementBlock() }).$render(),
		tsStrict.build.functionDeclaration({ name: ts.build.identifier('g'), parameters: draftParams, body: draftBody }).$render(),
		ts.build.statementBlock({ statements: [body.statements()[0]!] }).$render()
	];
}

export function wrongKindRefused(): void {
	// @ts-expect-error a FormalParameters node is not a StatementBlock
	ts.build.functionDeclaration({ name: 'g', parameters: ts.build.formalParameters(), body: ts.build.formalParameters() });
	// @ts-expect-error a FormalParameters node is not a StatementBlock
	tsStrict.build.functionDeclaration({ name: ts.build.identifier('g'), parameters: ts.build.formalParameters(), body: ts.build.formalParameters() });
}

export function wordsRefusedWhereNoKindTakesThem(): void {
	const body = ts.build.identifier('y');
	ts.build.arrowFunction({ content: ts.build.identifier('x'), body });
	// @ts-expect-error a signature's parameter takes the word, but the slot also holds a lone parameter, and neither is chosen for a word
	ts.build.arrowFunction({ content: ts.kinds.Undefined, body });
	ts.build.importStatement({ moduleSpecifier: ts.build.stringDouble('a') });
	// @ts-expect-error the word alone would write empty attributes after it
	ts.build.importStatement({ moduleSpecifier: ts.build.stringDouble('a'), attributes: ts.kinds.WithKeyword });
}

export function listBuilderOptionsRefuseNodes(): void {
	const fn = ts.parse('function f(a) {}\n').statements()[0]!;
	if (!ts.is.functionDeclaration(fn)) return;
	// @ts-expect-error a FormalParameters list is not the options bag of type arguments
	ts.build.typeArguments(fn.parameters(), ts.build.identifier('T'));
}

export function storageShapeRefused(storage: T.StatementBlock): void {
	const fn = ts.build.functionDeclaration({ name: 'g', parameters: ts.build.formalParameters(), body: ts.build.statementBlock() });
	// @ts-expect-error the storage interface is not a node
	tsStrict.build.functionDeclaration({ name: ts.build.identifier('g'), parameters: ts.build.formalParameters(), body: storage });
	// @ts-expect-error a storage-shaped literal is not a node
	tsStrict.build.functionDeclaration({ name: ts.build.identifier('g'), parameters: ts.build.formalParameters(), body: { $type: ts.kinds.StatementBlock } });
	// @ts-expect-error the storage interface is not a node
	fn.$with.body(storage);
	// @ts-expect-error a storage-shaped literal is not a node
	fn.$with.body({ $type: ts.kinds.StatementBlock });
}

export function optionsAndValueKeepTheirPlaces(): void {
	const statement = tsStrict.build.expressionStatement(ts.build.identifier('x'));
	// @ts-expect-error the static block takes its body first; a terminator object is not a StatementBlock
	tsStrict.build.classStaticBlock({ terminator: ts.kinds.AutomaticSemicolon }, statement);
	// @ts-expect-error a statement is not the static block's options
	tsStrict.build.classStaticBlock(tsStrict.build.statementBlock(statement), statement);
	tsStrict.build.classStaticBlock(tsStrict.build.statementBlock(statement), { terminator: ts.kinds.AutomaticSemicolon });
}

export function thisTypeInATypePosition(): void {
	ts.build.typeAnnotation(ts.build.thisType);
	ts.build.typeAnnotation('this');
}

export function anOptionalSlotTakesItsArgumentListOrUndefined(receiver: T.ReceiverParameterDeclaration.Parsed, group: T.FormalParametersElementsReceiverGroup.BuildArgs | undefined): string {
	return tsStrict.build.formalParametersElementsReceiver({ receiver, formalParametersElementsReceiverGroup: group }).$render();
}

export function aConstructorTakesNoReceiverAndAnEmptyConfigIsAnEmptyList(plain: T.FormalParametersElements.Bound, receiver: T.FormalParametersElementsReceiver.Bound): void {
	const { constructorDeclaration, constructorSignature, formalParameters, statementBlock } = ts.build;
	const body = statementBlock({});
	constructorDeclaration({ parameters: formalParameters(plain), body });
	constructorDeclaration({ parameters: formalParameters({}), body });
	constructorSignature({ parameters: formalParameters(plain) });
	// @ts-expect-error a constructor declares no receiver
	constructorDeclaration({ parameters: formalParameters(receiver), body });
	// @ts-expect-error a constructor declares no receiver
	constructorSignature({ parameters: formalParameters(receiver) });
}

export function anArrowFunctionAConstructSignatureAndAConstructorTypeTakeNoReceiver(plain: T.FormalParametersElements.Bound, receiver: T.FormalParametersElementsReceiver.Bound, parameter: T.RequiredParameter.Bound): void {
	const { arrowFunction, callSignature, formalParameters, constructSignature, constructorType, functionType } = ts.build;
	arrowFunction({ content: formalParameters(plain), body: 'x' });
	arrowFunction({ content: formalParameters([parameter]), body: 'x' });
	arrowFunction({ content: formalParameters(), body: 'x' });
	arrowFunction({ content: callSignature({ parameters: formalParameters(plain) }), body: 'x' });
	arrowFunction({ content: callSignature({ parameters: [parameter] }), body: 'x' });
	constructSignature({ parameters: formalParameters(plain) });
	constructorType({ parameters: [parameter], type: 'T' });
	functionType({ parameters: formalParameters(receiver), returnType: 'T' });
	// @ts-expect-error an arrow function declares no receiver
	arrowFunction({ content: formalParameters(receiver), body: 'x' });
	// @ts-expect-error an arrow function declares no receiver
	arrowFunction({ content: callSignature({ parameters: formalParameters(receiver) }), body: 'x' });
	// @ts-expect-error a construct signature declares no receiver
	constructSignature({ parameters: formalParameters(receiver) });
	// @ts-expect-error a constructor type declares no receiver
	constructorType({ parameters: formalParameters(receiver), type: 'T' });
}
