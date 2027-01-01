// A slot that holds a list beside other kinds takes that list as an array of
// its items. The items may sit in a wrapper of their own, as go's type
// arguments do, or be trees of the same sort, as a rust macro's tokens are.
import { createEngine } from '@semmetree/common';
import csharp from '@semmetree/csharp';
import go from '@semmetree/go';
import python from '@semmetree/python';
import rust from '@semmetree/rust';

export async function csharpArrays() {
	const { build } = await createEngine(csharp);
	const parameter = build.parameter({ name: 'p' });
	return [
		build.lambdaExpression({ parameters: [parameter, parameter], body: 'x' }),
		build.variableDeclarator({ content: ['a', 'b'] }),
		build.varPattern(['a', 'b']),
		// @ts-expect-error -- a number is no name
		build.varPattern(['a', 1])
	];
}

export async function goArrays() {
	const { build } = await createEngine(go);
	const slice = build.sliceType('E');
	return [
		build.genericType({ type: 'T', typeArguments: slice }),
		build.genericType({ type: 'T', typeArguments: [slice] }),
		build.genericType({ type: 'T', typeArguments: ['E', slice] }),
		build.typeArguments({ typeElems: [slice] }),
		build.functionType({ parameters: [], results: ['E', slice] }),
		// @ts-expect-error -- a number is no type
		build.genericType({ type: 'T', typeArguments: [1] })
	];
}

export async function pythonArrays() {
	const { build } = await createEngine(python);
	return [build.defaultParameter({ name: ['a', 'b'], default: 'c' })];
}

export async function rustArrays() {
	const { build } = await createEngine(rust);
	const name = build.identifier('a');
	return [
		build.macroInvocation({ callee: 'm', arguments: [name] }),
		build.macroInvocation({ callee: 'm', arguments: ['a'] }),
		build.macroInvocation({ callee: 'm', arguments: [name, [name]] })
	];
}
