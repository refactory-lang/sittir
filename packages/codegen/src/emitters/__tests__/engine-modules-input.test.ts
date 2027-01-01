import { describe, expect, it } from 'vitest';
import { apiEmitInput, renderEngineEmitInput } from '../engine.ts';
import { backendEmitInput } from '../grammar-runtime.ts';
import { NATIVE_RENDER_NODE_ABI } from '../native-crate.ts';

const api = { grammar: 'python', rootTypeName: 'Module', rootTreeTypeName: 'ModuleTree', rootKinds: [108] };

describe('renderEngineEmitInput', () => {
	it('states the grammar and its root type', () => {
		expect(renderEngineEmitInput({ grammar: 'rust', rootTypeName: 'SourceFile', rootTreeTypeName: 'SourceFileTree' })).toEqual({ grammar: 'rust', rootTypeName: 'SourceFile' });
	});
});

describe('apiEmitInput', () => {
	it('states the type names, the root kinds and the builder modes of the grammar', () => {
		expect(apiEmitInput(api)).toEqual({
			grammar: 'python',
			api: 'PythonAPI',
			nodeType: 'PythonNode',
			typeMap: 'PythonTypeMap',
			rootTypeName: 'Module',
			rootTreeTypeName: 'ModuleTree',
			rootKinds: [108],
			builderModes: [
				{ mode: 'default', module: 'ir', alias: 'looseIr' },
				{ mode: 'strict', module: 'ir-strict', alias: 'strictIr' }
			],
			spelledTrivia: []
		});
	});

	it('states the comment coercer and the spelled trivia builders', () => {
		const spelled = [{ open: '/*', close: '*/', module: 'comments' as const, builder: 'coerceToBlockComment' }];
		const input = apiEmitInput({ ...api, commentCoercer: 'coerceToComment', spelledTrivia: spelled });
		expect(input.commentCoercer).toBe('coerceToComment');
		expect(input.spelledTrivia).toEqual(spelled);
	});

	it("names the portable surface's, queries', build's, projection's and map's modules for a bound grammar", () => {
		expect(apiEmitInput({ ...api, portable: true }).portable).toEqual({
			surface: './portable/index.js',
			query: './portable/query.js',
			build: './portable/build.js',
			project: './portable/project.js',
			structures: './portable/structures.js',
			map: { module: './portable/map.js', name: 'PythonMap' }
		});
	});
});

describe('backendEmitInput', () => {
	it("states the grammar's native build and the node ABI it must match", () => {
		expect(backendEmitInput({ grammar: 'rust' })).toEqual({
			grammar: 'rust',
			loader: 'index.cjs',
			binaryName: 'semmetree-rust',
			platformPackage: expect.stringContaining('rust'),
			renderNodeAbi: NATIVE_RENDER_NODE_ABI
		});
	});
});
