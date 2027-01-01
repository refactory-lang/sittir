/**
 * Type-level pins for a method's receiver and results: both are copies of
 * `parameter_list` that hold no variadic parameter, and one result with no
 * name also stands without parentheses.
 *
 * Compile-time only: `pnpm --filter @semmetree/go type-check`.
 */

import go from '../src/index.ts';
import { createEngine } from '@semmetree/common';

const { build: ir, kinds } = await createEngine(go);
const direct = (await createEngine(go, { api: 'strict' })).build;

const parameter = direct.parameterDeclaration({ names: [direct.identifier('r')], type: direct.identifier('T') });
const variadic = direct.variadicParameterDeclaration({ name: direct.identifier('r'), type: direct.identifier('T') });
const base = { name: direct.identifier('m'), parameters: direct.parameterList() };

export function aListOfWhatItWasGivenFitsTheReceiverAndTheResults(): void {
	direct.methodDeclaration({ ...base, receiver: direct.parameterList(parameter) });
	direct.methodDeclaration({ ...base, receiver: direct.parameterList(direct.parameterListElements(parameter)) });
	direct.methodDeclaration({ ...base, receiver: [parameter], results: direct.parameterList(parameter) });
	ir.methodDeclaration({ name: 'm', parameters: [], receiver: ir.parameterList(parameter) });
	ir.methodDeclaration({ name: 'm', parameters: [], receiver: ir.parameterList({ $type: kinds.ParameterDeclaration, names: ['r'], type: 'T' }) });
	// @ts-expect-error a list of parameters also holds a variadic one, so a config says which it is
	ir.parameterList({ names: ['r'], type: 'T' });
	ir.functionDeclaration({ name: 'm', parameters: [{ $type: kinds.ParameterDeclaration, names: ['r'], type: 'T' }] });
	// @ts-expect-error the same list as a function's parameters
	ir.functionDeclaration({ name: 'm', parameters: [{ names: ['r'], type: 'T' }] });
	ir.methodDeclaration({ name: 'm', parameters: [], receiver: [parameter], results: ir.parameterList(parameter) });
}

export function oneResultWithNoNameIsATypeAlone(): void {
	direct.methodDeclaration({ ...base, receiver: [parameter], results: direct.parameterDeclaration({ type: direct.identifier('int') }) });
	ir.methodDeclaration({ name: 'm', parameters: [], receiver: [parameter], results: kinds.IntKeyword });
	ir.methodDeclaration({ name: 'm', parameters: [], receiver: [parameter], results: [kinds.IntKeyword, 'error'] });
	// @ts-expect-error a result with a name needs its parentheses
	direct.methodDeclaration({ ...base, receiver: [parameter], results: parameter });
}

export function neitherHoldsAVariadicParameter(): void {
	// @ts-expect-error a variadic receiver
	direct.methodDeclaration({ ...base, receiver: direct.parameterList(variadic) });
	// @ts-expect-error a variadic result
	direct.methodDeclaration({ ...base, receiver: [parameter], results: direct.parameterList(parameter, variadic) });
	direct.methodDeclaration({ ...base, receiver: [parameter], parameters: direct.parameterList(parameter, variadic) });
}
