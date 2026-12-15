import { describe, expect, it } from 'vitest';
import { apiEmitInput, apiText, renderEngineEmitInput, renderEngineText } from '../engine.ts';
import { languageApiName } from '@sittir/model/grammars';

describe('renderEngineText', () => {
	const output = renderEngineText(renderEngineEmitInput({ grammar: 'rust', rootTypeName: 'SourceFile', rootTreeTypeName: 'SourceFileTree' }));

	it('imports from @sittir/common/engine', () => {
		expect(output).toContain("from '@sittir/common/engine'");
	});

	it('throws when native engine is unavailable (no JS-engine fallback)', () => {
		const ts = renderEngineText(renderEngineEmitInput({ grammar: 'typescript', rootTypeName: 'Program', rootTreeTypeName: 'ProgramTree' }));
		expect(ts).not.toContain('createJsEngine');
		expect(ts).toContain('createNativeEngine<');
		expect(ts).toContain('throw new Error');
	});

	it('does not thread deprecated native node projection through createNativeEngine', () => {
		expect(output).not.toContain("import { toNativeRenderNode } from './utils.js'");
		expect(output).not.toContain('toNativeRenderNode,');
	});

	it('types the diagnostics root as the data projection of the root kind', () => {
		expect(output).toContain('export type SourceFileRoot = UntypedNodeOf<SourceFile>;');
		expect(output).toContain("import type { IndentOption, NativeEngineOptions, UntypedNodeOf } from '@sittir/types';");
		expect(output).not.toContain('AnyUntypedNode &');
	});

	// Constructed nodes carry `$render()`, so `factories -> utils -> boundary`
	// reaches the render engine; a `wrap.js` import here would close a cycle
	// back onto `factories.js` and leave module init reading half-built exports.
	it('imports no wrapper', () => {
		expect(output).not.toContain("from './wrap.js'");
		expect(output).not.toContain('wrapNode');
		expect(output).not.toContain('parseAndRead');
	});
});

describe('apiText', () => {
	const output = apiText(apiEmitInput({ grammar: 'python', rootTypeName: 'Module', rootTreeTypeName: 'ModuleTree', rootKinds: [108] }));

	it('names the language API after the grammar', () => {
		expect(languageApiName('python')).toBe('PythonAPI');
		expect(output).toContain('export interface PythonAPI extends LanguageAPI {');
		expect(output).toContain("readonly name: 'python';");
		expect(output).toContain('readonly node: PythonNode;');
		expect(output).toContain('readonly root: ModuleTree;');
	});

	it("types the API's empty forms from the grammar's type map", () => {
		expect(output).toContain("readonly empty: PythonTypeMap['empty'];");
		expect(output).toMatch(/import type \{[^}]*\bPythonTypeMap\b[^}]*\} from '\.\/types\.js';/);
	});

	it('keys the kind-to-type map on the stamped ir keys', () => {
		expect(output).toContain('readonly types: KindTypes<TypeKeyOf, NamespaceMap>;');
	});

	it('wires the hooks through the shared native adapter and the wrapper', () => {
		expect(output).toContain('export const hooks: LanguageHooks<PythonAPI> = Object.freeze<LanguageHooks<PythonAPI>>({');
		expect(output).toContain('createNative: (options) => nativeLanguageEngine<PythonAPI, IndentChar>(createRenderEngine(options)),');
		expect(output).toContain('wrap: (root, tree) => wrapNode(root as ModuleRoot & ParsedRoot, tree as TreeHandle)');
		expect(output).toContain('trivia: triviaFacts,');
		expect(output).not.toContain('buildByKind');
		expect(output).not.toContain('factories/coerce.js');
	});

	it('carries the comment builder in the trivia hook when the grammar has a comment coercer', () => {
		const withComment = apiText(apiEmitInput({
			grammar: 'python',
			rootTypeName: 'Module',
			rootTreeTypeName: 'ModuleTree',
			rootKinds: [108],
			commentCoercer: 'coerceToComment'
		}));
		expect(withComment).toContain('trivia: Object.freeze({ ...triviaFacts, comment: coerceToComment }),');
		expect(withComment).toContain("import { coerceToComment } from './factories/coerce.js';");
	});

	it('types the language API\'s kind ids by the grammar\'s kind enum', () => {
		expect(output).toContain('\treadonly kindId: TSKindId;');
	});

	it('declares the portable views and hands over the portable rows, the build table and the flag table only for a grammar with bindings', () => {
		expect(output).not.toContain('portable');
		expect(output).not.toContain('queryFlags');
		const bound = apiText(apiEmitInput({ grammar: 'python', rootTypeName: 'Module', rootTreeTypeName: 'ModuleTree', rootKinds: [108], portable: true }));
		expect(bound).toContain("import { rows, queryFlags, querySlotFlags, type PortableIs, type PortableKinds } from './portable/index.js';");
		expect(bound).toContain('readonly portable: { readonly kinds: PortableKinds; readonly is: PortableIs };');
		expect(bound).toContain("\tportable: rows,\n\tportableBuild: () => import('./portable/table.js').then((m) => m.build),\n\tqueryFlags,\n\tquerySlotFlags\n});");
	});

	it("stamps the grammar's root kinds on the hooks", () => {
		expect(output).toContain('\trootKinds: Object.freeze([108]),\n');
	});

	it("hands the engine the package's render module hash", () => {
		expect(output).toContain("import { RENDER_MODULE_HASH } from './hash.js';");
		expect(output).toContain('renderModuleHash: RENDER_MODULE_HASH,');
	});
});
