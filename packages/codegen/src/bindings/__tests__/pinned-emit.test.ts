import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { PortableBuildArm, PortableBuildTable, PortableContainer, PortableReadTexts, PortableSeat, PortableSlotRoute, PortableSlotStep, PortableSpelledFact } from '@semmetree/model/portable-table';
import { describe, expect, it } from 'vitest';
import { runPinned } from '../read.ts';
import type { EmitInputs } from '../../emitters/inputs/index.ts';
import { GENERATED_HEADER } from '../../util/generated-source.ts';

const emitBuild = async (input: EmitInputs['src/portable/build.ts']) => {
	const { text, diagnostics } = await runPinned('emit', { module: 'src/portable/build.ts', input });
	return { text: text!, diagnostics: diagnostics.map(({ module: _module, ...diagnostic }) => diagnostic) };
};

const declaredIn = (text: string, name: string): string => text.match(new RegExp(`type ${name.replace(/\$/g, '\\$')} = ([^;]*);`))?.[1] ?? '';
const aliasIn = (text: string, name: string): string => declaredIn(text, name).replace(/\b_I\d+\b/g, (union) => declaredIn(text, union));

const PROXY_BUILDERS = 'export const ir = new Proxy({}, { get: (_, name) => (...args) => ({ [name]: args.length === 1 ? args[0] : args }) });\n';

const imported = async (module: string, builders: string = PROXY_BUILDERS): Promise<Record<string, unknown>> => {
	const dir = mkdtempSync(join(tmpdir(), 'portable-module-'));
	writeFileSync(join(dir, 'builders.js'), builders);
	writeFileSync(join(dir, 'nodes.js'), 'export const isNode = () => false;\n');
	writeFileSync(join(dir, 'utils.ts'), `export * from ${JSON.stringify(join(import.meta.dirname, '../../../../common/src/portable/utils.ts'))};\n`);
	writeFileSync(join(dir, 'build.ts'), module);
	return ((await import(join(dir, 'build.ts'))) as { readonly portableBuild: Record<string, unknown> }).portableBuild;
};

describe('the pinned child emits a portable build module', () => {
	it('writes the module through the pinned builders and returns its text and diagnostics', async () => {
		const { text, diagnostics } = await emitBuild({
			grammar: 'python',
			node: 'PythonNode',
			map: 'PythonMap',
			imports: { vocabulary: '@semmetree/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: '@semmetree/common/utils', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
			table: {
				builders: { passStatement: 'nullary' },
				paths: { 'statement.pass': { root: true, arms: [{ kind: 1, builder: 'passStatement', when: [], slots: [], presets: [], modifiers: {} }] } }
			},
			slots: {},
			viewed: [],
			textPaths: [],
			textInputs: [],
			textValues: [],
			textKinds: [],
			vocabularyPaths: [],
			words: {},
			wordTexts: {},
			holes: [],
				decided: {},
			narrowings: {}
		});
		expect(diagnostics).toEqual([]);
		expect(text.startsWith(`${GENERATED_HEADER}\n`)).toBe(true);
		expect(text).toContain("import { ir as b } from '../ir-strict.js';");
		expect(text).toContain('export const portableBuild = { statement: { pass: statement_pass } };');
		expect(text).not.toContain('engine');
		expect(text).toContain('b.passStatement()');
		expect(text).toContain('const statement_pass$1 = (input: PathInput<');
		expect(text).toContain('pass: statement_pass');
		expect(text).not.toContain('unbuilt');
	}, 60_000);

	it("types a fold's build function as the kind's named built type, not the overloaded builder's last return", async () => {
		const { text, diagnostics } = await emitBuild({
			grammar: 'python',
			node: 'PythonNode',
			map: 'PythonMap',
			imports: { vocabulary: '@semmetree/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: '@semmetree/common/utils', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
			table: {
				builders: { andType: 'spread' },
				paths: { 'type.intersection': { root: true, arms: [{ kind: 9, builder: 'andType', when: [], slots: [], presets: [], modifiers: {} }] } }
			},
			slots: {},
			viewed: [],
			textPaths: [],
			textInputs: [],
			textValues: [],
			textKinds: [],
			vocabularyPaths: [],
			words: {},
			wordTexts: {},
			holes: [],
			decided: {},
			narrowings: {},
			folds: { 9: 'AndType' }
		});
		expect(diagnostics).toEqual([]);
		expect(text).toContain('Built$AndType.Bound');
		expect(text).toContain("import type { AndType as Built$AndType } from '../types.js';");
		expect(text).not.toContain('ReturnType<typeof b.andType>');
	}, 60_000);

	it("types every arm of a fold, one named like a vocabulary type, without a duplicate import", async () => {
		const { text, diagnostics } = await emitBuild({
			grammar: 'python',
			node: 'PythonNode',
			map: 'PythonMap',
			imports: { vocabulary: '@semmetree/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: '@semmetree/common/utils', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
			table: {
				builders: { andType: 'spread' },
				paths: { 'type.intersection': { root: true, arms: [{ kind: 9, builder: 'andType', when: [], slots: [], presets: [], modifiers: {} }] }, 'type.member': { root: true, arms: [{ kind: 10, builder: 'andType', when: [], slots: [], presets: [], modifiers: {} }] } }
			},
			slots: {},
			viewed: [],
			textPaths: [],
			textInputs: [],
			textValues: [],
			textKinds: [],
			vocabularyPaths: [],
			words: {},
			wordTexts: {},
			holes: [],
			decided: {},
			narrowings: {},
			folds: { 9: 'Text', 10: 'Text' }
		});
		expect(diagnostics).toEqual([]);
		expect(text.split('Built$Text.Bound').length - 1).toBeGreaterThanOrEqual(2);
		expect(text).toContain("import type { Text as Built$Text } from '../types.js';");
		expect(text).not.toContain('ReturnType<typeof b.andType>');
	}, 60_000);

	it('writes only the functions a generated path reaches', async () => {
		const { text, diagnostics } = await emitBuild({
			grammar: 'python',
			node: 'PythonNode',
			map: 'PythonMap',
			imports: { vocabulary: '@semmetree/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: '@semmetree/common/utils', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
			table: {
				builders: { passStatement: 'nullary', breakStatement: 'nullary' },
				paths: {
					'statement.pass': { root: true, arms: [{ kind: 1, builder: 'passStatement', when: [], slots: [], presets: [], modifiers: {} }] },
					'statement.jump': {
						root: true,
						arms: [
							{ kind: 2, builder: 'breakStatement', when: [{ modifier: 'loud', set: true }], slots: [], presets: [], modifiers: {} },
							{ kind: 3, seated: 'config', when: [], slots: [], presets: [], modifiers: {} }
						]
					}
				}
			},
			slots: {},
			viewed: [],
			textPaths: [],
			textInputs: [],
			textValues: [],
			textKinds: [],
			vocabularyPaths: [],
			words: {},
			wordTexts: {},
			holes: [],
				decided: {},
			narrowings: {}
		});
		expect(diagnostics.map(({ code, path }) => [code, path])).toEqual([['portable-emit-unfit-slot', 'statement.jump']]);
		expect(text).toContain('const statement_pass$1 = ');
		expect(text).not.toContain('statement_jump');
	}, 60_000);

	it('reports a slot no arm fits only from a function the module keeps', async () => {
		const { text, diagnostics } = await emitBuild({
			grammar: 'python',
			node: 'PythonNode',
			map: 'PythonMap',
			imports: { vocabulary: '@semmetree/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: '@semmetree/common/utils', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
			table: {
				builders: { exampleStatement: 'config', other: 'nullary' },
				paths: {
					'statement.expression': {
						root: true,
						arms: [
							{
								kind: 1,
								builder: 'exampleStatement',
								when: [{ absent: ['label'], required: [] }],
								slots: [{ name: 'expression', steps: [{ key: 'expression' }], multiple: false, seats: [{ at: [1, 'expression'], kinds: [7] }] }],
								presets: [],
								modifiers: {}
							},
							{
								kind: 2,
								builder: 'exampleStatement',
								when: [],
								slots: [{ name: 'label', steps: [{ key: 'label', builder: 'other' }, { key: 'name' }], multiple: false, seats: [{ at: [8, 'name'], kinds: [7] }] }],
								presets: [],
								modifiers: {}
							}
						]
					},
					'expression.await': { root: false, arms: [{ kind: 9, builder: 'other', when: [], slots: [], presets: [], modifiers: {} }] }
				}
			},
			slots: {
				'statement.expression': {
					expression: { paths: ['expression.await'], texts: [], unmapped: [], string: false, scalars: [], optional: false, narrowed: [] },
					label: { paths: [], texts: [], unmapped: [], string: false, scalars: [], optional: true, narrowed: [] }
				}
			},
			viewed: ['expression.await'],
			textPaths: [],
			textInputs: [],
			textValues: [],
			textKinds: [],
			vocabularyPaths: [],
			words: {},
			wordTexts: {},
			holes: [],
			decided: {},
			narrowings: {}
		});
		expect(diagnostics.map(({ code, path }) => [code, path])).toEqual([['portable-emit-unfit-slot', 'statement.expression']]);
		expect(text).not.toContain('statement_expression');
	}, 60_000);

	it('spells a text holding a backslash or a quote as escapes in the string it writes', async () => {
		const { text, diagnostics } = await emitBuild({
			grammar: 'python',
			node: 'PythonNode',
			map: 'PythonMap',
			imports: { vocabulary: '@semmetree/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: '@semmetree/common/utils', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
			table: {
				builders: { lineContinuation: 'config' },
				paths: { 'element.continuation': { root: true, arms: [{ kind: 2, builder: 'lineContinuation', when: [], slots: [], presets: [{ steps: [{ key: 'text' }], text: "\\'" }], modifiers: {} }] } }
			},
			slots: {},
			viewed: [],
			textPaths: [],
			textInputs: [],
			textValues: [],
			textKinds: [],
			vocabularyPaths: [],
			words: {},
			wordTexts: {},
			holes: [],
				decided: {},
			narrowings: {}
		});
		expect(diagnostics).toEqual([]);
		expect(text).toContain("b.lineContinuation({ text: '\\\\\\'' })");
	}, 60_000);

	it('sets a preset through a flattened step on the holder that takes the next key in its own input', async () => {
		const { text, diagnostics } = await emitBuild({
			grammar: 'python',
			node: 'PythonNode',
			map: 'PythonMap',
			imports: { vocabulary: '@semmetree/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: '@semmetree/common/utils', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
			table: {
				builders: { string: 'config' },
				paths: {
					'literal.string.interpolated': {
						root: true,
						arms: [{ kind: 3, builder: 'string', when: [], slots: [], presets: [{ steps: [{ key: 'stringStart', flatten: true }, { key: 'prefix', optional: true }], text: 'f' }], modifiers: {} }]
					}
				}
			},
			slots: {},
			viewed: [],
			textPaths: [],
			textInputs: [],
			textValues: [],
			textKinds: [],
			vocabularyPaths: [],
			words: {},
			wordTexts: {},
			holes: [],
				decided: {},
			narrowings: {}
		});
		expect(diagnostics).toEqual([]);
		expect(text).toContain("b.string({ prefix: 'f' })");
	}, 60_000);

	it('builds a preset through the mount its steps enter', async () => {
		const { text, diagnostics } = await emitBuild({
			grammar: 'python',
			node: 'PythonNode',
			map: 'PythonMap',
			imports: { vocabulary: '@semmetree/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: '@semmetree/common/utils', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
			table: {
				builders: { root: 'config', holder: 'config', leaf: 'text' },
				paths: {
					'element.mounted': {
						root: true,
						arms: [
							{
								kind: 3,
								builder: 'root',
								when: [],
								slots: [],
								presets: [{ steps: [{ key: 'child', builder: 'holder', mounted: { call: 'child', key: 'choice' } }, { key: 'flat', flatten: true }, { key: 'value' }], builder: 'leaf', text: 'abc' }],
								modifiers: {}
							}
						]
					}
				}
			},
			slots: {},
			viewed: [],
			textPaths: [],
			textInputs: [],
			textValues: [],
			textKinds: [],
			vocabularyPaths: [],
			words: {},
			wordTexts: {},
			holes: [],
				decided: {},
			narrowings: {}
		});
		expect(diagnostics).toEqual([]);
		expect(text).toContain("b.holder({ value: b.leaf('abc') })");
	}, 60_000);

	it('builds a preset in the one item of a list its steps pass through', async () => {
		const { text, diagnostics } = await emitBuild({
			grammar: 'python',
			node: 'PythonNode',
			map: 'PythonMap',
			imports: { vocabulary: '@semmetree/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: '@semmetree/common/utils', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
			table: {
				builders: { root: 'config', holder: 'config', leaf: 'text' },
				paths: {
					'element.listed': {
						root: true,
						arms: [
							{
								kind: 3,
								builder: 'root',
								when: [],
								slots: [],
								presets: [{ steps: [{ key: 'items', builder: 'holder', many: true }, { key: 'flat', flatten: true }, { key: 'value' }], builder: 'leaf', text: 'abc' }],
								modifiers: {}
							}
						]
					}
				}
			},
			slots: {},
			viewed: [],
			textPaths: [],
			textInputs: [],
			textValues: [],
			textKinds: [],
			vocabularyPaths: [],
			words: {},
			wordTexts: {},
			holes: [],
				decided: {},
			narrowings: {}
		});
		expect(diagnostics).toEqual([]);
		expect(text).toContain("b.root({ items: [b.holder({ value: b.leaf('abc') })] })");
	}, 60_000);

	it.each([
		[[], false],
		[[[1, 'elements']], true]
	] as const)('places a passed node by its seat kinds, and returns a hole only where the seat takes holes: %j', async (holes, holed) => {
		const { text, diagnostics } = await emitBuild({
			grammar: 'typescript',
			node: 'TypeScriptNode',
			map: 'TypeScriptMap',
			imports: { vocabulary: '@semmetree/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: '@semmetree/common/utils', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
			table: {
				builders: { array: 'spread' },
				paths: {
					'expression.collection.list': { root: true, arms: [{ kind: 1, builder: 'array', when: [], slots: [{ name: 'elements', steps: [{ key: 'elements' }], multiple: true, seats: [{ at: [1, 'elements'], kinds: [7, 9] }] }], presets: [], modifiers: {} }] }
				}
			},
			slots: { 'expression.collection.list': { elements: { paths: [], texts: [], unmapped: [], string: false, scalars: [], optional: true, narrowed: [] } } },
			viewed: [],
			textPaths: [],
			textInputs: [],
			textValues: [],
			textKinds: [],
			vocabularyPaths: [],
			words: {},
			wordTexts: {},
			holes,
			decided: {},
			narrowings: {}
		});
		expect(diagnostics).toEqual([]);
		expect(text).toContain("import type { TypeScriptNode } from '../types.js';");
		expect(text).toContain("import { isNode as isAnyNode } from '@semmetree/common/utils';");
		expect(text).toContain('const isNode = (value: unknown): value is TypeScriptNode => isAnyNode(value);');
		expect(text).toContain('if (isNode(value)) {');
		expect(text).toContain('if (seated(value, [7, 9])) return value;');
		expect(text.split('seated(value, [7, 9])')).toHaveLength(2);
		expect(text).toContain("return unnumbered('expression.collection.list.elements', Number.isSafeInteger(value) ? 'integer' : 'float');");
		expect(text).toContain("return unseated('expression.collection.list.elements', value);");
		expect(text.includes('if (value === null) return null;')).toBe(holed);
	}, 60_000);

	it('spells a guarded list as its first item and the rest, guards an optional slot, and types a token slot by its texts', async () => {
		const { text, diagnostics } = await emitBuild({
			grammar: 'python',
			node: 'PythonNode',
			map: 'PythonMap',
			imports: { vocabulary: '@semmetree/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: '@semmetree/common/utils', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
			table: {
				builders: { block: 'config', blockBody: 'spread' },
				paths: {
					'statement.block': {
						root: true,
						arms: [
							{
								kind: 1,
								builder: 'block',
								when: [],
								slots: [
									{ name: 'statements', steps: [{ key: 'body', optional: true }], multiple: false, list: true, seats: [{ at: [1, 'body'], kinds: [7], many: true, within: [{ key: 'body', builder: 'blockBody' }] }] },
									{ name: 'label', steps: [{ key: 'label' }], multiple: false, list: false, seats: [{ at: [1, 'label'], kinds: [8, 9], tokens: { a: 8, b: 9 } }] }
								],
								presets: [],
								modifiers: {}
							}
						]
					}
				}
			},
			slots: {
				'statement.block': {
					statements: { paths: [], texts: [], unmapped: [], string: false, scalars: [], optional: true, narrowed: [] },
					label: { paths: [], texts: ['a', 'b'], unmapped: [], string: false, scalars: [], optional: true, narrowed: [] }
				}
			},
			viewed: [],
			textPaths: [],
			textInputs: [],
			textValues: [],
			textKinds: [],
			vocabularyPaths: [],
			words: {},
			wordTexts: {},
			holes: [],
				decided: {},
			narrowings: {}
		});
		expect(diagnostics).toEqual([]);
		expect(text).toContain('const statements$first = (input.statements ?? [])[0];');
		expect(text).toContain('const statements$rest = (input.statements ?? []).slice(1);');
		expect(text).toContain("holdsNone('statement.block.statements', statements$first, (input.statements ?? [])) ? undefined : b.blockBody(statement_block$1_statements$item(statements$first), ...statements$rest.map(statement_block$1_statements$item))");
		expect(text).toContain("input.label === undefined ? missing('statement.block.label') : statement_block$1_label(input.label)");
		expect(aliasIn(text, 'statement_block$1_label$Item')).toBe("'a' | 'b'");
		expect(text).toContain('const statement_block$1_label = (value: statement_block$1_label$Item) =>');
		expect(text).toContain("return untexted('statement.block.label', value);");
		expect(text).not.toContain('const listed');
	}, 60_000);

	it('writes the first item an anchored route takes ahead of its list when the slot is given, and the list alone when it is not', async () => {
		const { text, diagnostics } = await emitBuild({
			grammar: 'python',
			node: 'PythonNode',
			map: 'PythonMap',
			imports: { vocabulary: '@semmetree/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: '@semmetree/common/utils', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
			table: {
				builders: { functionDefinition: 'config', block: 'elements', expressionStatement: 'direct' },
				paths: {
					'declaration.function': {
						root: true,
						arms: [
							{
								kind: 1,
								builder: 'functionDefinition',
								when: [],
								slots: [
									{ name: 'statements', steps: [{ key: 'body', builder: 'block' }, { key: 'statements' }], multiple: false, list: true, anchored: 'doc', seats: [{ at: [2, 'statements'], kinds: [7], many: true }] },
									{
										name: 'doc',
										steps: [{ key: 'body', builder: 'block' }, { key: 'statements', builder: 'expressionStatement', optional: true, many: true, kinds: [3], anchor: 'first' }, { key: 'content' }],
										multiple: false,
										list: false,
										seats: [{ at: [3, 'content'], kinds: [8] }]
									}
								],
								presets: [],
								modifiers: {}
							}
						]
					}
				}
			},
			slots: {
				'declaration.function': {
					statements: { paths: [], texts: [], unmapped: [], string: false, scalars: [], optional: true, narrowed: [] },
					doc: { paths: [], texts: [], unmapped: [], string: false, scalars: [], optional: true, narrowed: [] }
				}
			},
			viewed: [],
			textPaths: [],
			textInputs: [],
			textValues: [],
			textKinds: [],
			vocabularyPaths: [],
			words: {},
			wordTexts: {},
			holes: [],
			decided: {},
			narrowings: {}
		});
		expect(diagnostics).toEqual([]);
		expect(text).toContain(
			'body: input.doc === undefined ? b.block(...(input.statements ?? []).map(declaration_function$1_statements)) : b.block(b.expressionStatement(declaration_function$1_doc(input.doc)), ...(input.statements ?? []).map(declaration_function$1_statements))'
		);
		expect(text).toContain('if (seated(value, [8])) return value;');
	}, 60_000);

	it('places a token in its seat\'s containers, and refuses a text no token, leaf or text seat takes, whatever the slot\'s type admits', async () => {
		const { text, diagnostics } = await emitBuild({
			grammar: 'python',
			node: 'PythonNode',
			map: 'PythonMap',
			imports: { vocabulary: '@semmetree/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: '@semmetree/common/utils', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
			table: {
				builders: { dottedName: 'config', lambdaParameters: 'forwarded' },
				paths: {
					'identifier.qualified': {
						root: true,
						arms: [
							{
								kind: 5,
								builder: 'dottedName',
								when: [],
								slots: [
									{ name: 'qualifier', steps: [{ key: 'qualifier', optional: true }], multiple: false, seats: [{ at: [5, 'qualifier'], kinds: [5] }] },
									{ name: 'name', steps: [{ key: 'name' }], multiple: false, seats: [{ at: [5, 'name'], kinds: [1], leaf: 'identifier' }] },
									{ name: 'marker', steps: [{ key: 'marker', optional: true }], multiple: false, seats: [{ at: [6, 'marker'], kinds: [8], tokens: { '*': 8 }, within: [{ key: 'marker', builder: 'lambdaParameters' }] }] },
									{ name: 'note', steps: [{ key: 'note', optional: true }], multiple: false, seats: [{ at: [5, 'note'], kinds: [9] }] },
									{ name: 'tag', steps: [{ key: 'tag', optional: true }], multiple: false, seats: [{ at: [5, 'tag'], kinds: [9] }] }
								],
								presets: [],
								modifiers: {}
							}
						]
					}
				}
			},
			slots: {
				'identifier.qualified': {
					qualifier: { paths: ['identifier.qualified'], texts: [], unmapped: [], string: true, scalars: [], optional: true, narrowed: [] },
					name: { paths: [], texts: [], unmapped: [], string: true, scalars: [], optional: false, narrowed: [] },
					marker: { paths: [], texts: ['*'], unmapped: [], string: false, scalars: [], optional: true, narrowed: [] },
					note: { paths: [], texts: [], unmapped: [], string: true, scalars: [], optional: true, narrowed: [] },
					tag: { paths: [], texts: [], unmapped: [], string: false, scalars: [], optional: true, narrowed: [] }
				}
			},
			viewed: ['identifier.qualified'],
			textPaths: [],
			textInputs: [],
			textValues: [],
			textKinds: [],
			vocabularyPaths: [],
			words: {},
			wordTexts: {},
			holes: [],
			decided: {},
			narrowings: {}
		});
		expect(diagnostics).toEqual([]);
		expect(text).not.toContain('identifier_qualified$5({ name: value })');
		expect(text).toContain("return untexted('identifier.qualified.qualifier', value);");
		expect(text).toContain("return untexted('identifier.qualified.tag', value);");
		expect(text).toContain('return b.lambdaParameters(8);');
		expect(text).toContain("return untexted('identifier.qualified.marker', value);");
		expect(text).toContain("return untexted('identifier.qualified.note', value);");
		expect(text).toContain('const untexted = (owner: string, value: string): never => {');
		expect(text).not.toMatch(/if \(typeof value === 'string'\) return value;/);
	}, 60_000);

	it('types a slot\'s text by its tokens and its text paths\' own text types, never a bare string, in the slot function\'s named item type', async () => {
		const { text, diagnostics } = await emitBuild({
			grammar: 'rust',
			map: 'RustMap',
			node: 'RustNode',
			imports: { vocabulary: '@semmetree/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: '@semmetree/common/utils', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
			table: {
				builders: { tokenBinding: 'config' },
				paths: {
					'macro.group': {
						root: true,
						arms: [
							{
								kind: 3,
								builder: 'tokenBinding',
								when: [],
								slots: [{ name: 'fragment', steps: [{ key: 'fragment' }], multiple: false, seats: [{ at: [3, 'fragment'], kinds: [11, 12], tokens: { block: 11, expr: 12 } }] }],
								presets: [],
								modifiers: {}
							}
						]
					}
				}
			},
			slots: { 'macro.group': { fragment: { paths: ['identifier'], texts: ['block', 'expr'], unmapped: [], string: false, scalars: [], optional: false, narrowed: [] } } },
			viewed: [],
			textPaths: ['identifier'],
			textInputs: [],
			textValues: [],
			textKinds: [],
			vocabularyPaths: [],
			words: {},
			wordTexts: {},
			holes: [],
			decided: {},
			narrowings: {}
		});
		expect(diagnostics).toEqual([]);
		expect(aliasIn(text, 'macro_group$3_fragment$Item')).toBe("'block' | 'expr' | Text<RustMap, 'identifier'>");
		expect(text).toContain('const macro_group$3_fragment = (value: macro_group$3_fragment$Item) =>');
		expect(text).toContain("import type { PathInput, StatedBuild, Text } from '@semmetree/types/vocabulary';");
	}, 60_000);

	it('picks a value-built path\'s arm by its scalar, and passes the scalar to the arm\'s builder', async () => {
		const { text, diagnostics } = await emitBuild({
			grammar: 'typescript',
			node: 'TypeScriptNode',
			map: 'TypeScriptMap',
			imports: { vocabulary: '@semmetree/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: '@semmetree/common/utils', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
			table: {
				builders: { numberDecimal: 'text', numberBigint: 'direct' },
				paths: {
					'literal.number': {
						root: true,
						builds: { integer: 5, bigint: 6 },
						arms: [
							{ kind: 5, builder: 'numberDecimal', scalar: 'integer', when: [], slots: [], presets: [], modifiers: {} },
							{ kind: 6, builder: 'numberBigint', scalar: 'bigint', numeric: ['content'], when: [], slots: [], presets: [], modifiers: {} }
						]
					}
				}
			},
			slots: {},
			viewed: [],
			textPaths: [],
			textInputs: [],
			textValues: [],
			textKinds: [],
			vocabularyPaths: [],
			words: {},
			wordTexts: {},
			holes: [],
				decided: {},
			narrowings: {}
		});
		expect(diagnostics).toEqual([]);
		expect(text).toContain("if (typeof input.$value === 'bigint') return literal_number$6(input);");
		expect(text).toContain("if (typeof input.$value === 'number') return literal_number$5(input);");
		expect(text).toContain('const value = input.$value;');
		expect(text).toContain("return typeof value === 'bigint' ? b.numberDecimal(value) : b.numberDecimal(value);");
		expect(text).toContain('return b.numberBigint(input.$value);');
		expect(text).toContain("throw noFormBuildsError('typescript', 'literal.number', input, []);");
	}, 60_000);

	const emittedNumber = (table: unknown) =>
		emitBuild({
			grammar: 'typescript',
			node: 'TypeScriptNode',
			map: 'TypeScriptMap',
			imports: { vocabulary: '@semmetree/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: '@semmetree/common/utils', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
			table,
			slots: {},
			viewed: [],
			textPaths: [],
			textInputs: [],
			textValues: [],
			textKinds: [],
			vocabularyPaths: [],
			words: {},
			wordTexts: {},
			modifiers: {},
			facts: {},
			holes: [],
			decided: {},
			narrowings: {}
		} as never);

	it('writes a base prefix into its own slot beside the digits', async () => {
		const { text } = await emittedNumber({
			builders: { binary: 'config' },
			paths: { 'literal.number.integer': { root: true, builds: { integer: 4 }, arms: [{ kind: 4, builder: 'binary', scalar: 'integer', numeric: ['prefix', 'content'], digits: { base: 2, affix: '0b' }, when: [], slots: [], presets: [], modifiers: {} }] } }
		});
		expect(text).toContain("return b.binary({ prefix: '0b', content: input.$value });");
	}, 60_000);

	it('builds nothing through a number arm no slot spells', async () => {
		const { text } = await emittedNumber({
			builders: { float: 'config' },
			paths: { 'literal.number.float': { root: true, arms: [{ kind: 4, builder: 'float', scalar: 'float', numeric: [], when: [], slots: [], presets: [], modifiers: {} }] } }
		});
		expect(text).not.toContain('b.float(');
		expect(text).toContain('export const portableBuild = {};');
	}, 60_000);

	it('narrows text to the fixed choices of a direct builder\'s seat, and refuses any other', async () => {
		const route = { name: 'content', steps: [{ key: 'content' }], multiple: false, seats: [{ at: [4, 'content'], kinds: [], text: true }] };
		const table = { builders: { escape: 'direct' }, paths: { 'literal.character': { root: true, arms: [{ kind: 4, builder: 'escape', when: [], slots: [route], presets: [], modifiers: {} }] } } };
		const slots = { 'literal.character': { content: { paths: [], texts: [], unmapped: [], string: true, scalars: [], optional: false, narrowed: [] } } };
		const { text } = await emitBuild({
			grammar: 'typescript',
			node: 'TypeScriptNode',
			map: 'TypeScriptMap',
			imports: { vocabulary: '@semmetree/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: '@semmetree/common/utils', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
			table,
			slots,
			viewed: ['literal.character'],
			textPaths: [],
			textInputs: [],
			textValues: [],
			textKinds: [],
			vocabularyPaths: [],
			words: {},
			wordTexts: {},
			modifiers: {},
			facts: {},
			holes: [],
			decided: {},
			narrowings: {},
			textChoices: { '4 content': ['n', 't'] }
		} as never);
		expect(text).toContain("case 'n':");
		expect(text).toContain("case 't':");
		expect(text).toContain("untexted('literal.character.content', value)");
	}, 60_000);

	it('builds a bare number through its slot\'s takers, a safe integer by the integer arm and any other number by the float arm, and refuses a number type it takes no taker for', async () => {
		const { text, diagnostics } = await emitBuild({
			grammar: 'python',
			node: 'PythonNode',
			map: 'PythonMap',
			imports: { vocabulary: '@semmetree/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: '@semmetree/common/utils', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
			table: {
				builders: { returnStatement: 'config', integer: 'text', float: 'text' },
				paths: {
					'statement.return': {
						root: true,
						arms: [
							{
								kind: 1,
								builder: 'returnStatement',
								when: [],
								slots: [
									{
										name: 'expression',
										steps: [{ key: 'expression' }],
										multiple: false,
										seats: [{ at: [1, 'expression'], kinds: [5, 6] }],
										takers: { integer: 'literal.number.integer', float: 'literal.number.float' }
									}
								],
								presets: [],
								modifiers: {}
							}
						]
					},
					'literal.number.integer': { root: true, builds: { integer: 5 }, arms: [{ kind: 5, builder: 'integer', scalar: 'integer', when: [], slots: [], presets: [], modifiers: {} }] },
					'literal.number.float': { root: true, builds: { float: 6 }, arms: [{ kind: 6, builder: 'float', scalar: 'float', when: [], slots: [], presets: [], modifiers: {} }] }
				}
			},
			slots: {
				'statement.return': {
					expression: { paths: ['literal.number.float', 'literal.number.integer'], texts: [], unmapped: [], string: false, scalars: ['bigint', 'number'], optional: false, narrowed: [] }
				}
			},
			viewed: ['literal.number.float', 'literal.number.integer'],
			textPaths: [],
			textInputs: [],
			textValues: [],
			textKinds: [],
			vocabularyPaths: [],
			words: {},
			wordTexts: {},
			holes: [],
			decided: {},
			narrowings: {}
		});
		expect(diagnostics).toEqual([]);
		const lines = text.split('\n').map((line) => line.trim());
		expect(lines).toContain("if (typeof value === 'bigint') {");
		expect(lines).toContain("return unnumbered('statement.return.expression', 'bigint');");
		expect(lines).toContain('if (Number.isSafeInteger(value)) {');
		expect(lines).toContain("return literal_number_integer$5({ $path: 'literal.number.integer', $value: value });");
		expect(lines).toContain("return literal_number_float$6({ $path: 'literal.number.float', $value: value });");
		expect(text).toMatch(/\bbigint\s*\|\s*number\b/);
		expect(text.slice(text.indexOf("if (typeof value === 'number') {"), text.indexOf('if (isNode(value))'))).not.toContain('seated(');
	}, 60_000);

	it('places a number as a kind id in a slot with no takers, and refuses a bigint its type admits there', async () => {
		const { text, diagnostics } = await emitBuild({
			grammar: 'python',
			node: 'PythonNode',
			map: 'PythonMap',
			imports: { vocabulary: '@semmetree/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: '@semmetree/common/utils', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
			table: {
				builders: { unaryOperator: 'config', expressionStatement: 'config' },
				paths: {
					'expression.unary': {
						root: true,
						arms: [
							{
								kind: 1,
								builder: 'unaryOperator',
								when: [],
								slots: [{ name: 'operator', steps: [{ key: 'operator' }], multiple: false, seats: [{ at: [1, 'operator'], kinds: [7] }] }],
								presets: [],
								modifiers: {}
							}
						]
					}
				}
			},
			slots: { 'expression.unary': { operator: { paths: [], texts: [], unmapped: [], string: false, scalars: ['bigint', 'number'], optional: false, narrowed: [] } } },
			viewed: [],
			textPaths: [],
			textInputs: [],
			textValues: [],
			textKinds: [],
			vocabularyPaths: [],
			words: {},
			wordTexts: {},
			holes: [],
			decided: {},
			narrowings: {}
		});
		expect(diagnostics).toEqual([]);
		const lines = text.split('\n').map((line) => line.trim());
		expect(lines).toContain("return unnumbered('expression.unary.operator', 'bigint');");
		expect(lines).toContain('if (seated(value, [7])) return value;');
	}, 60_000);

	it('spells a float in its decimal parts through decimalSpelling, passes a part its builder takes as an option in the options, and throws where it spells none', async () => {
		const { text, diagnostics } = await emitBuild({
			grammar: 'typescript',
			node: 'TypeScriptNode',
			map: 'TypeScriptMap',
			imports: { vocabulary: '@semmetree/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: '@semmetree/common/utils', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
			table: {
				builders: { numberFloatPoint: 'config', numberFloatScientific: 'config' },
				options: { numberFloatScientific: ['marker'] },
				paths: {
					'literal.number.float': {
						root: true,
						builds: { float: 7 },
						arms: [{ kind: 7, builder: 'numberFloatPoint', scalar: 'float', numeric: { integer: 'integer', fraction: 'fraction' }, when: [], slots: [], presets: [], modifiers: {} }]
					},
					'literal.number.float.scientific': {
						root: true,
						builds: { float: 8 },
						arms: [
							{
								kind: 8,
								builder: 'numberFloatScientific',
								scalar: 'float',
								numeric: { integer: 'integer', exponent: 'exponent', marker: 'marker' },
								scientific: true,
								when: [],
								slots: [],
								presets: [],
								modifiers: {}
							}
						]
					}
				}
			},
			slots: {},
			viewed: [],
			textPaths: [],
			textInputs: [],
			textValues: [],
			textKinds: [],
			vocabularyPaths: [],
			words: {},
			wordTexts: {},
			holes: [],
			decided: {},
			narrowings: {}
		});
		expect(diagnostics).toEqual([]);
		expect(text).toContain("import { counted, decimalSpelling, noFormBuildsError, refuseOtherPath, refuseUnheld } from '@semmetree/common/portable/utils';");
		expect(text).toContain("const parts = decimalSpelling(input.$value, { integer: 'integer', fraction: 'fraction' }, false);");
		expect(text).toContain("const parts = decimalSpelling(input.$value, { integer: 'integer', exponent: 'exponent', marker: 'marker' }, true);");
		expect(text).toContain("if (parts === undefined) return unspelled('literal.number.float', input.$value);");
		expect(text).toContain('return b.numberFloatPoint({ integer: parts.integer, fraction: parts.fraction });');
		expect(text).toContain('return b.numberFloatScientific({ integer: parts.integer, exponent: parts.exponent }, { marker: parts.marker });');
		expect(text).toContain('const unspelled = (owner: string, value: number | bigint): never => {');
	}, 60_000);

	const emitted = (narrowings: Readonly<Record<number, string>>) =>
		emitBuild({
			grammar: 'python',
			node: 'PythonNode',
			map: 'PythonMap',
			imports: { vocabulary: '@semmetree/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: '@semmetree/common/utils', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
			table: { builders: { passStatement: 'nullary' }, paths: { 'statement.empty': { root: true, arms: [{ kind: 1, builder: 'passStatement', when: [], slots: [], presets: [], modifiers: {} }] } } },
			slots: {},
			viewed: ['statement.empty'],
			textPaths: [],
			textInputs: [],
			textValues: [],
			textKinds: [],
			vocabularyPaths: [],
			words: {},
			wordTexts: {},
			holes: [],
			decided: {},
			narrowings
		});

	it('imports the key a narrowed surface carries beside the surface, so a declaration of an inferred type that holds it can name it', async () => {
		const narrowed = await emitted({ 1: 'PassNarrowing' });
		expect(narrowed.diagnostics).toEqual([]);
		expect(narrowed.text).toContain("import type { NarrowingMember, SupertypeSurface } from '@semmetree/types';");
		expect((await emitted({})).text).not.toContain('NarrowingMember');
	}, 60_000);

	it("splits a float's builder call on the key its optional branch needs, and names the branch's keys undefined where the branch is absent", async () => {
		const { text, diagnostics } = await emitBuild({
			grammar: 'typescript',
			node: 'TypeScriptNode',
			map: 'TypeScriptMap',
			imports: { vocabulary: '@semmetree/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: '@semmetree/common/utils', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
			table: {
				builders: { numberFloatPoint: 'config' },
				options: { numberFloatPoint: ['marker'] },
				branches: { numberFloatPoint: { keys: ['sign', 'power'], needed: ['power'], options: ['marker'] } },
				paths: {
					'literal.number.float': {
						root: true,
						builds: { float: 7 },
						arms: [
							{
								kind: 7,
								builder: 'numberFloatPoint',
								scalar: 'float',
								numeric: { integer: 'integer', fraction: 'fraction', exponentSign: 'sign', exponent: 'power', marker: 'marker' },
								when: [],
								slots: [],
								presets: [],
								modifiers: {}
							}
						]
					}
				}
			},
			slots: {},
			viewed: [],
			textPaths: [],
			textInputs: [],
			textValues: [],
			textKinds: [],
			vocabularyPaths: [],
			words: {},
			wordTexts: {},
			holes: [],
			decided: {},
			narrowings: {}
		});
		expect(diagnostics).toEqual([]);
		expect(text).toContain(
			'if (parts.power === undefined) return b.numberFloatPoint({ integer: parts.integer, fraction: parts.fraction, sign: undefined, power: undefined }, { marker: undefined });'
		);
		expect(text).toContain('return b.numberFloatPoint({ integer: parts.integer, fraction: parts.fraction, sign: parts.sign, power: parts.power }, { marker: parts.marker });');
	}, 60_000);

	it('builds a slot that takes one value or a list by whether it holds a list, and wraps a single value in an elements container', async () => {
		const run = (seats: readonly PortableSeat[], paths: readonly string[] = []) =>
			emitBuild({
				grammar: 'python',
				node: 'PythonNode',
				map: 'PythonMap',
				imports: { vocabulary: '@semmetree/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: '@semmetree/common/utils', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
				table: {
					builders: { call: 'config', argumentList: 'config', argumentListElements: 'elements', generatorExpression: 'nullary' },
					paths: {
						'expression.call': { root: true, arms: [{ kind: 1, builder: 'call', when: [], slots: [{ name: 'arguments', steps: [{ key: 'arguments' }], multiple: false, seats }], presets: [], modifiers: {} }] },
						'expression.generator': { root: false, arms: [{ kind: 2, builder: 'generatorExpression', when: [], slots: [], presets: [], modifiers: {} }] }
					}
				},
				slots: { 'expression.call': { arguments: { paths: [...paths], texts: [], unmapped: [], string: false, scalars: [], optional: false, narrowed: [] } } },
				viewed: [...paths],
				textPaths: [],
				textInputs: [],
				textValues: [],
				textKinds: [],
				vocabularyPaths: [],
				words: {},
				wordTexts: {},
				holes: [],
				decided: {},
			narrowings: {}
			});
		const within: readonly PortableContainer[] = [{ builder: 'argumentList', key: 'arguments' }, { builder: 'argumentListElements', key: 'items' }];
		const listed = await run([{ at: [1, 'arguments'], kinds: [2] }, { at: [3, 'items'], kinds: [4], within, many: true }], ['expression.generator']);
		expect(listed.diagnostics).toEqual([]);
		expect(listed.text).toContain('return expression_generator$2(value);');
		expect(listed.text).toContain("return unbuilt('expression.call.arguments', value);");
		expect(listed.text).toContain(
			"arguments: listed(input.arguments) ? !(holdsNone('expression.call.arguments', arguments$first, (listed(input.arguments) ? input.arguments : []))) && arguments$rest.length === 0 && sitsIn(arguments$first, ['expression.generator'], [2]) ? expression_call$1_arguments(arguments$first) : b.argumentList({ arguments: b.argumentListElements(...input.arguments.map(expression_call$1_arguments$item)) }) : expression_call$1_arguments(input.arguments)"
		);
		expect(listed.text).toContain('if (seated(value, [4])) return value;');
		expect(listed.text).not.toContain('seated(value, [2, 4])');
		const single = await run([{ at: [3, 'items'], kinds: [4], within }]);
		expect(single.diagnostics).toEqual([]);
		expect(single.text).toContain('return b.argumentList({ arguments: b.argumentListElements(value) });');
	}, 60_000);

	it.each([
		[['literal.string.text'], true],
		[[], false]
	] as const)('builds a text-built arm from its text only where the path reads its $value as text: %j', async (textValues, built) => {
		const { text, diagnostics } = await emitBuild({
			grammar: 'python',
			node: 'PythonNode',
			map: 'PythonMap',
			imports: { vocabulary: '@semmetree/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: '@semmetree/common/utils', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
			table: { builders: { stringFragment: 'text' }, paths: { 'literal.string.text': { root: true, arms: [{ kind: 1, builder: 'stringFragment', when: [], slots: [], presets: [], modifiers: {} }] } } },
			slots: {},
			viewed: [],
			textPaths: [],
			textInputs: ['literal.string.text'],
			textValues,
			textKinds: [],
			vocabularyPaths: [],
			words: {},
			wordTexts: {},
			holes: [],
				decided: {},
			narrowings: {}
		});
		expect(text.includes("return b.stringFragment(typeof input === 'string' ? input : input.$value);")).toBe(built);
		expect(diagnostics.map(({ code }) => code)).toEqual(built ? [] : ['portable-emit-unfit-slot']);
	}, 60_000);

	it.each([
		[['statement.block']],
		[['identifier.qualified', 'statement.block']]
	] as const)('reads a structure without $path as the slot\'s decided path, and checks a stated one, whether the slot takes one path or several: %j', async (viewed) => {
		const { text, diagnostics } = await emitBuild({
			grammar: 'python',
			node: 'PythonNode',
			map: 'PythonMap',
			imports: { vocabulary: '@semmetree/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: '@semmetree/common/utils', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
			table: {
				builders: { functionDefinition: 'config', block: 'nullary', dottedName: 'nullary' },
				paths: {
					'declaration.function': { root: true, arms: [{ kind: 1, builder: 'functionDefinition', when: [], slots: [{ name: 'body', steps: [{ key: 'body' }], multiple: false, seats: [{ at: [1, 'body'], kinds: [7, 8] }] }], presets: [], modifiers: {} }] },
					'statement.block': { root: false, arms: [{ kind: 7, builder: 'block', when: [], slots: [], presets: [], modifiers: {} }] },
					'identifier.qualified': { root: false, arms: [{ kind: 8, builder: 'dottedName', when: [], slots: [], presets: [], modifiers: {} }] }
				}
			},
			slots: { 'declaration.function': { body: { paths: [...viewed], texts: [], unmapped: [], string: false, scalars: [], optional: false, narrowed: [] } } },
			viewed: [...viewed],
			textPaths: [],
			textInputs: [],
			textValues: [],
			textKinds: [],
			vocabularyPaths: [],
			words: {},
			wordTexts: {},
			holes: [],
			narrowings: {},
		decided: { 'declaration.function': { body: 'statement.block' } }
		});
		expect(diagnostics).toEqual([]);
		expect(text).toContain('const declaration_function$1_body = (');
		expect(text).toContain("PathInput<PythonMap, 'statement.block'>");
		expect(text).toContain('return statement_block$7(value);');
		expect(text).toContain('switch (value.$path)');
		expect(text).toContain('case undefined:');
	}, 60_000);

	const exact = (optional: boolean) => ({ paths: ['statement.block'], texts: [], unmapped: [], string: false, scalars: [], optional, narrowed: [] });
	const functionWithBody: EmitInputs['src/portable/build.ts'] = {
		grammar: 'python',
		node: 'PythonNode',
		map: 'PythonMap',
		imports: { vocabulary: '@semmetree/types/vocabulary', builders: './builders.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: './nodes.js', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
		table: {
			builders: { functionDefinition: 'config', block: 'nullary' },
			paths: {
				'declaration.function': {
					root: true,
					arms: [{ kind: 1, builder: 'functionDefinition', when: [{ empty: ['decorators'] }], slots: [{ name: 'body', steps: [{ key: 'body' }], multiple: false, seats: [{ at: [1, 'body'], kinds: [7] }] }], presets: [], modifiers: {} }]
				},
				'statement.block': { root: false, arms: [{ kind: 7, builder: 'block', when: [], slots: [], presets: [], modifiers: {} }] }
			}
		},
		slots: { 'declaration.function': { body: exact(false), doc: exact(true), decorators: exact(true), returnType: exact(true) } },
		viewed: ['statement.block'],
		textPaths: [],
		textInputs: [],
		textValues: [],
		textKinds: [],
		vocabularyPaths: [],
		words: {},
		wordTexts: {},
		holes: [],
		narrowings: {},
		decided: { 'declaration.function': { body: 'statement.block' } }
	};

	it('refuses a key the arm has no route for, whether or not the path admits it, as the interpreter does', async () => {
		const { text, diagnostics } = await emitBuild(functionWithBody);
		expect(diagnostics).toEqual([]);
		const built = ((await imported(text)) as { readonly declaration: { readonly function: (input: object) => unknown } }).declaration.function;
		const stated = { $path: 'declaration.function', body: { $path: 'statement.block' } };
		expect(built(stated)).toEqual({ functionDefinition: { body: { block: [] } } });
		expect(built({ ...stated, decorators: [], doc: undefined })).toEqual(built(stated));
		for (const slot of ['doc', 'returnType', 'unexpected']) expect(() => built({ ...stated, [slot]: 'x' })).toThrow(`declaration.function has no slot ${slot}`);
		expect(text).toContain("refuseUnheld('declaration.function', input, [");
	}, 60_000);

	it('refuses a list for a slot the vocabulary takes as one value or a list where the grammar holds one, as the interpreter does', async () => {
		const { text, diagnostics } = await emitBuild(functionWithBody);
		expect(diagnostics).toEqual([]);
		const built = ((await imported(text)) as { readonly declaration: { readonly function: (input: object) => unknown } }).declaration.function;
		const body = { $path: 'statement.block' };
		expect(built({ $path: 'declaration.function', body })).toEqual({ functionDefinition: { body: { block: [] } } });
		expect(() => built({ $path: 'declaration.function', body: [body] })).toThrow('declaration.function.body holds one value, not a list');
	}, 60_000);

	const formsOf = (slots: readonly PortableSlotRoute[], owners: readonly (readonly number[])[]) =>
		emitBuild({
			grammar: 'python',
			node: 'PythonNode',
			map: 'PythonMap',
			imports: { vocabulary: '@semmetree/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: '@semmetree/common/utils', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
			table: {
				builders: { functionDefinition: 'config', block: 'nullary', suiteBlock: 'forwarded', expressionStatement: 'direct', string: 'nullary', typeParams: 'forwarded', typeParamsItems: 'elements', typeVar: 'nullary', formalParameters: 'forwarded', formalParametersElements: 'elements', requiredParameter: 'nullary' },
				paths: {
					'declaration.function': { root: true, arms: [{ kind: 1, builder: 'functionDefinition', when: [], slots, owners, presets: [], modifiers: {} }] },
					'statement.block': { root: false, arms: [{ kind: 7, builder: 'block', when: [], slots: [], presets: [], modifiers: {} }] },
					'literal.string': { root: false, arms: [{ kind: 5, builder: 'string', when: [], slots: [], presets: [], modifiers: {} }] },
					'declaration.type_parameter': { root: false, arms: [{ kind: 6, builder: 'typeVar', when: [], slots: [], presets: [], modifiers: {} }] },
					'declaration.parameter': { root: false, arms: [{ kind: 8, builder: 'requiredParameter', when: [], slots: [], presets: [], modifiers: {} }] }
				}
			},
			slots: {
				'declaration.function': {
					body: { paths: ['statement.block'], texts: [], unmapped: [], string: false, scalars: [], optional: false, narrowed: [] },
					doc: { paths: ['literal.string'], texts: [], unmapped: [], string: false, scalars: [], optional: true, narrowed: [] },
					typeParameters: { paths: ['declaration.type_parameter'], texts: [], unmapped: [], string: false, scalars: [], optional: true, narrowed: [] },
					parameters: { paths: ['declaration.parameter'], texts: [], unmapped: [], string: false, scalars: [], optional: false, narrowed: [] }
				}
			},
			viewed: ['statement.block', 'literal.string', 'declaration.type_parameter', 'declaration.parameter'],
			textPaths: [],
			textInputs: [],
			textValues: [],
			textKinds: [],
			vocabularyPaths: [],
			words: {},
			wordTexts: {},
			holes: [],
			narrowings: {},
			decided: { 'declaration.function': { body: 'statement.block', doc: 'literal.string', typeParameters: 'declaration.type_parameter', parameters: 'declaration.parameter' } }
		});
	const body: PortableSlotRoute = { name: 'body', steps: [{ key: 'body' }], multiple: false, list: false, seats: [{ at: [1, 'body'], kinds: [7] }] };
	const doc: PortableSlotRoute = {
		name: 'doc',
		steps: [{ key: 'body', builder: 'suiteBlock' }, { key: 'block', builder: 'expressionStatement', many: true }, { key: 'content' }],
		multiple: false,
		list: false,
		reads: [5],
		seats: [{ at: [9, 'content'], kinds: [5] }]
	};
	const typeParameters: PortableSlotRoute = {
		name: 'typeParameters',
		steps: [{ key: 'typeParameters', builder: 'typeParams', optional: true }, { key: 'items' }],
		multiple: false,
		list: true,
		seats: [
			{ at: [2, 'items'], kinds: [] },
			{ at: [3, 'items'], kinds: [6], within: [{ builder: 'typeParamsItems', key: 'items' }], many: true }
		]
	};

	it('builds an arm with several forms through the form that holds every slot the input states, and refuses an input no one form holds', async () => {
		const { text, diagnostics } = await formsOf([body, doc], [[0], [1]]);
		expect(diagnostics).toEqual([]);
		expect(text).toContain('if (input.doc === undefined) return b.functionDefinition({ body: declaration_function$1_body(input.body) });');
		expect(text).toContain("if (input.body === undefined) return b.functionDefinition({ body: b.suiteBlock(b.expressionStatement(input.doc === undefined ? missing('declaration.function.doc') : declaration_function$1_doc(input.doc))) });");
		expect(text).toContain('return literal_string$5(value);');
		expect(text).toContain('if (seated(value, [5])) return value;');
		expect(text).toContain("throw noFormBuildsError('python', 'declaration.function', input, []);");
	}, 60_000);

	it.each([
		[1, 'one element'],
		[2, 'two elements']
	] as const)('hands a list that needs %i to its builder as a list of that many, and refuses one shorter, naming what it needs', async (minimum, needed) => {
		const set = { paths: ['literal.one'], texts: [], unmapped: [], string: false, scalars: [], optional: false, narrowed: [] };
		const { text, diagnostics } = await emitBuild({
			grammar: 'python',
			node: 'PythonNode',
			map: 'PythonMap',
			imports: { vocabulary: '@semmetree/types/vocabulary', builders: './builders.js', map: './map.js', utils: './utils.ts', nodes: './nodes.js', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
			table: {
				builders: { either: 'spread', one: 'nullary' },
				paths: {
					'pattern.either': { root: true, arms: [{ kind: 1, builder: 'either', when: [], slots: [{ name: 'patterns', steps: [{ key: 'patterns' }], multiple: true, minimum, list: true, seats: [{ at: [1, 'patterns'], kinds: [20], many: true }] }], presets: [], modifiers: {} }] },
					'literal.one': { root: false, arms: [{ kind: 20, builder: 'one', when: [], slots: [], presets: [], modifiers: {} }] }
				}
			},
			slots: { 'pattern.either': { patterns: set } },
			viewed: ['literal.one'],
			textPaths: [],
			textInputs: [],
			textValues: [],
			textKinds: [],
			vocabularyPaths: [],
			words: {},
			wordTexts: {},
			holes: [],
			decided: {},
			narrowings: {}
		});
		expect(diagnostics).toEqual([]);
		expect(text).toContain(`atLeast('pattern.either.patterns', ${minimum}, `);
		const { pattern } = (await imported(text)) as unknown as { readonly pattern: { readonly either: (input: object) => unknown } };
		const holding = (count: number) => () => pattern.either({ $path: 'pattern.either', patterns: Array.from({ length: count }, () => ({ $path: 'literal.one' })) });
		expect(holding(minimum - 1)).toThrow(`pattern.either.patterns requires at least ${needed}`);
		expect(holding(minimum)).not.toThrow();
	}, 60_000);

	it("builds a slot reached in several steps inside each step's builder, and leaves out the first step that may be left out when its list is empty", async () => {
		const parameters: PortableSlotRoute = {
			name: 'parameters',
			steps: [{ key: 'parameters', builder: 'formalParameters' }, { key: 'elements', builder: 'formalParametersElements', optional: true }, { key: 'items' }],
			multiple: true,
			list: true,
			seats: [{ at: [4, 'items'], kinds: [8], many: true }]
		};
		const { text, diagnostics } = await formsOf([body, typeParameters, parameters], [[0, 1, 2]]);
		expect(diagnostics).toEqual([]);
		expect(text).toContain(
			"parameters: b.formalParameters(holdsNone('declaration.function.parameters', parameters$first, (input.parameters ?? [])) ? undefined : b.formalParametersElements(declaration_function$1_parameters(parameters$first), ...parameters$rest.map(declaration_function$1_parameters)))"
		);
		expect(text).toContain('const typeParameters$first = (input.typeParameters ?? [])[0];');
		expect(text).toContain(
			"typeParameters: holdsNone('declaration.function.typeParameters', typeParameters$first, (input.typeParameters ?? [])) ? undefined : b.typeParams(b.typeParamsItems(declaration_function$1_typeParameters$item(typeParameters$first), ...typeParameters$rest.map(declaration_function$1_typeParameters$item)))"
		);
	}, 60_000);

	it('builds an arm whose forms seat one slot apart through the form its value seats in, each by its own route', async () => {
		const { text, diagnostics } = await formsOf([body, { ...body, seats: [{ at: [1, 'body'], kinds: [5] }] }], [[0], [1]]);
		expect(diagnostics).toEqual([]);
		expect(text).toContain("sitsIn(input.body, ['statement.block', undefined], [7]))))) return b.functionDefinition({ body: declaration_function$1_body(input.body) });");
		expect(text).toContain("sitsIn(input.body, ['literal.string'], [5]))))) return b.functionDefinition({ body: declaration_function$1_body$1(input.body) });");
		expect(text).toContain('if (seated(value, [5])) return value;');
	}, 60_000);

	const heldBuild = (owner: PortableBuildArm, held: readonly PortableBuildArm[], ownerSlots: readonly string[]) => {
		const set = (paths: readonly string[]) => ({ paths: [...paths], texts: [], unmapped: [], string: false, scalars: [], optional: false, narrowed: [] });
		const leaf = (kind: number, builder: string): PortableBuildArm => ({ kind, builder, when: [], slots: [], presets: [], modifiers: {} });
		return emitBuild({
			grammar: 'python',
			node: 'PythonNode',
			map: 'PythonMap',
			imports: { vocabulary: '@semmetree/types/vocabulary', builders: './builders.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: './nodes.js', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
			table: {
				builders: { owner: 'config', heldOne: 'config', heldTwo: 'config', one: 'nullary', two: 'nullary' },
				paths: {
					'declaration.owner': { root: true, arms: [owner] },
					'expression.held': { root: false, arms: [...held] },
					'literal.one': { root: false, arms: [leaf(20, 'one')] },
					'literal.two': { root: false, arms: [leaf(21, 'two')] }
				}
			},
			slots: { 'declaration.owner': Object.fromEntries(ownerSlots.map((slot) => [slot, set(['expression.held'])])), 'expression.held': { item: set(['literal.one', 'literal.two']) } },
			viewed: ['expression.held', 'literal.one', 'literal.two'],
			textPaths: [],
			textInputs: [],
			textValues: [],
			textKinds: [],
			vocabularyPaths: [],
			words: {},
			wordTexts: {},
			holes: [],
			narrowings: {},
			decided: { 'declaration.owner': Object.fromEntries(ownerSlots.map((slot) => [slot, 'expression.held'])) }
		});
	};
	const heldArm = (kind: number, holder: string, builder: string, item: number, when: PortableBuildArm['when'] = []): PortableBuildArm => ({
		kind,
		builder,
		when,
		holders: [[1, holder]],
		slots: [{ name: 'item', steps: [{ key: 'item' }], multiple: false, seats: [{ at: [kind, 'item'], kinds: [item] }] }],
		presets: [],
		modifiers: {}
	});
	const ownerArm = (slots: readonly (readonly [name: string, kinds: readonly number[]])[]): PortableBuildArm => ({
		kind: 1,
		builder: 'owner',
		when: [],
		slots: slots.map(([name, kinds]) => ({ name, steps: [{ key: name }], multiple: false, seats: [{ at: [1, name], kinds: [...kinds] }] })),
		presets: [],
		modifiers: {}
	});
	const ownerOf = async (text: string) => ((await imported(text)) as { readonly declaration: { readonly owner: (input: object) => unknown } }).declaration.owner;
	const [one, two] = [{ $path: 'literal.one' }, { $path: 'literal.two' }];

	it('cases a holder arm only on the paths its seats place, and narrows each holder slot to its own family of the held path', async () => {
		const { text, diagnostics } = await heldBuild(
			ownerArm([
				['left', [10]],
				['right', [11]]
			]),
			[heldArm(10, 'left', 'heldOne', 20), heldArm(11, 'right', 'heldTwo', 21)],
			['left', 'right']
		);
		expect(diagnostics).toEqual([]);
		for (const [kind, placed, dropped] of [
			[10, 'literal.one', 'literal.two'],
			[11, 'literal.two', 'literal.one']
		] as const) {
			expect(aliasIn(text, `expression_held$${kind}_item$Item`)).toContain(`'${placed}'`);
			expect(aliasIn(text, `expression_held$${kind}_item$Item`)).not.toContain(`'${dropped}'`);
			expect(aliasIn(text, `expression_held$${kind}$Slots`)).toContain(`item: expression_held$${kind}_item$Item`);
			expect(text).toContain(`const expression_held$${kind} = (input: ArmInput<PathInput<PythonMap, 'expression.held'>, expression_held$${kind}$Slots>)`);
		}
		expect(aliasIn(text, 'declaration_owner$1_left$Item')).toContain("ArmInput<PathInput<PythonMap, 'expression.held'>, expression_held$10$Slots>");
		expect(aliasIn(text, 'declaration_owner$1_right$Item')).toContain("ArmInput<PathInput<PythonMap, 'expression.held'>, expression_held$11$Slots>");
		expect(text).toContain("const declaration_owner = (input: ArmInput<PathInput<PythonMap, 'declaration.owner'>, declaration_owner$Slots>)");
		const owner = await ownerOf(text);
		expect(owner({ $path: 'declaration.owner', left: { $path: 'expression.held', item: one }, right: { $path: 'expression.held', item: two } })).toEqual({
			owner: { left: { heldOne: { item: { one: [] } } }, right: { heldTwo: { item: { two: [] } } } }
		});
		expect(() => owner({ $path: 'declaration.owner', left: { $path: 'expression.held', item: two }, right: { $path: 'expression.held', item: two } })).toThrow('expression.held.item');
	}, 60_000);

	it('gives the arms one seat picks between a shared parameter, the union of their narrowings, and keeps the seat\'s own item the union of those arms alone', async () => {
		const { text, diagnostics } = await heldBuild(
			ownerArm([['left', [10, 11]]]),
			[heldArm(10, 'left', 'heldOne', 20, [{ slot: 'item', kinds: [20] }]), heldArm(11, 'left', 'heldTwo', 21, [{ slot: 'item', kinds: [21] }])],
			['left']
		);
		expect(diagnostics).toEqual([]);
		for (const kind of [10, 11]) expect(text).toContain(`const expression_held$${kind} = (input: ArmInput<PathInput<PythonMap, 'expression.held'>, expression_held$10_11$Slots>)`);
		for (const kind of [10, 11]) expect(aliasIn(text, 'expression_held$10_11$Slots')).toContain(`expression_held$${kind}_item$Item`);
		expect(aliasIn(text, 'declaration_owner$1_left$Item')).toContain("ArmInput<PathInput<PythonMap, 'expression.held'>, expression_held$10$Slots>");
		expect(aliasIn(text, 'declaration_owner$1_left$Item')).toContain("ArmInput<PathInput<PythonMap, 'expression.held'>, expression_held$11$Slots>");
		const owner = await ownerOf(text);
		expect(owner({ $path: 'declaration.owner', left: { $path: 'expression.held', item: one } })).toEqual({ owner: { left: { heldOne: { item: { one: [] } } } } });
		expect(owner({ $path: 'declaration.owner', left: { $path: 'expression.held', item: two } })).toEqual({ owner: { left: { heldTwo: { item: { two: [] } } } } });
	}, 60_000);

	it('calls a builder whose config holds an optional branch with the branch present as a whole or absent as a whole, and refuses a branch slot stated without the slot the branch needs', async () => {
		const set = (optional: boolean) => ({ paths: [], texts: [], unmapped: [], string: true, scalars: [], optional, narrowed: [] });
		const slot = (name: string, optional: boolean): PortableSlotRoute => ({
			name,
			steps: [{ key: name, ...(optional ? { optional: true as const } : {}) }],
			multiple: false,
			seats: [{ at: [1, name], kinds: [2], leaf: 'identifier' }]
		});
		const { text, diagnostics } = await emitBuild({
			grammar: 'python',
			node: 'PythonNode',
			map: 'PythonMap',
			imports: { vocabulary: '@semmetree/types/vocabulary', builders: './builders.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: './nodes.js', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
			table: {
				builders: { execStatement: 'config', identifier: 'text' },
				branches: { execStatement: { keys: ['globals', 'locals'], needed: ['globals'], options: [] } },
				paths: {
					'statement.exec': { root: true, arms: [{ kind: 1, builder: 'execStatement', when: [], slots: [slot('code', false), slot('globals', true), slot('locals', true)], presets: [], modifiers: {} }] }
				}
			},
			slots: { 'statement.exec': { code: set(false), globals: set(true), locals: set(true) } },
			viewed: ['statement.exec'],
			textPaths: [],
			textInputs: [],
			textValues: [],
			textKinds: [],
			vocabularyPaths: [],
			words: {},
			wordTexts: {},
			holes: [],
			decided: {},
			narrowings: {}
		});
		expect(diagnostics).toEqual([]);
		const { statement } = (await imported(text)) as { readonly statement: { readonly exec: (input: object) => unknown } };
		const exec = (slots: object) => statement.exec({ $path: 'statement.exec', code: 'c', ...slots });
		expect(exec({})).toStrictEqual({ execStatement: { code: { identifier: 'c' }, globals: undefined, locals: undefined } });
		expect(exec({ globals: 'g' })).toStrictEqual({ execStatement: { code: { identifier: 'c' }, globals: { identifier: 'g' }, locals: undefined } });
		expect(exec({ globals: 'g', locals: 'l' })).toStrictEqual({ execStatement: { code: { identifier: 'c' }, globals: { identifier: 'g' }, locals: { identifier: 'l' } } });
		expect(() => exec({ locals: 'l' })).toThrow('statement.exec: locals needs globals');
	}, 60_000);

	it("picks an arm by the render options' variant as the interpreter does: by whether the texts its slots hold are ones the arm's seats spell", async () => {
		const statements = (seats: readonly PortableSeat[]): PortableSlotRoute => ({ name: 'statements', steps: [{ key: 'statements' }], multiple: true, list: true, seats });
		const set = (paths: readonly string[], string: boolean) => ({ paths, texts: [], unmapped: [], string, scalars: [], optional: false, narrowed: [] });
		const { text, diagnostics } = await emitBuild({
			grammar: 'python',
			node: 'PythonNode',
			map: 'PythonMap',
			imports: { vocabulary: '@semmetree/types/vocabulary', builders: './builders.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: './nodes.js', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
			table: {
				builders: { functionDefinition: 'config', suiteInline: 'config', block: 'config', identifier: 'text' },
				paths: {
					'declaration.function': {
						root: true,
						arms: [{ kind: 1, builder: 'functionDefinition', when: [], slots: [{ name: 'body', steps: [{ key: 'body' }], multiple: false, seats: [{ at: [1, 'body'], kinds: [308, 185] }] }], presets: [], modifiers: {} }]
					},
					'statement.block': {
						root: false,
						arms: [
							{ kind: 308, builder: 'suiteInline', when: [{ variant: '_suite', value: 308 }], slots: [statements([{ at: [308, 'statements'], kinds: [5], tokens: { pass: 5 } }])], presets: [], modifiers: {} },
							{
								kind: 185,
								builder: 'block',
								when: [{ variant: '_suite', value: 185, default: true }],
								slots: [statements([{ at: [185, 'statements'], kinds: [5, 6], tokens: { pass: 5 }, leaf: 'identifier', pattern: { source: '^[a-z]+$', flags: 'u' } }])],
								presets: [],
								modifiers: {}
							}
						]
					}
				}
			},
			slots: { 'declaration.function': { body: set(['statement.block'], false) }, 'statement.block': { statements: set([], true) } },
			viewed: ['declaration.function', 'statement.block'],
			textPaths: [],
			textInputs: [],
			textValues: [],
			textKinds: [],
			vocabularyPaths: [],
			words: {},
			wordTexts: {},
			holes: [],
			decided: {},
			narrowings: {}
		});
		expect(diagnostics).toEqual([]);
		expect(text).toContain("if ((value.statements ?? []).every((item) => typeof item !== 'string' || ['pass'].includes(item))) return statement_block$308(value);");
		const { declaration } = (await imported(text)) as { readonly declaration: { readonly function: (input: object) => unknown } };
		const body = (statements: readonly string[]) => declaration.function({ $path: 'declaration.function', body: { $path: 'statement.block', statements } });
		expect(body(['pass'])).toEqual({ functionDefinition: { body: { suiteInline: { statements: [5] } } } });
		expect(body(['pass', 'x'])).toEqual({ functionDefinition: { body: { block: { statements: [5, { identifier: 'x' }] } } } });
	}, 60_000);

	it('places an arm whose seats set modifiers on it in the seat that sets the modifiers the input states, and builds it without them, as the interpreter does', async () => {
		const set = (paths: readonly string[], string = false) => ({ paths, texts: [], unmapped: [], string, scalars: [], optional: false, narrowed: [] });
		const statements: PortableSlotRoute = {
			name: 'statements',
			steps: [{ key: 'statements' }],
			multiple: true,
			list: true,
			seats: [
				{ at: [313, 'statements'], kinds: [259] },
				{ at: [394, 'expression'], kinds: [259], refined: [259], within: [{ builder: 'expressionStatement', key: 'expression', through: ['content'], sets: { kind: 394, modifiers: ['terminated'], elements: [259] } }] }
			]
		};
		const { text, diagnostics } = await emitBuild({
			grammar: 'rust',
			node: 'RustNode',
			map: 'RustMap',
			imports: { vocabulary: '@semmetree/types/vocabulary', builders: './builders.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: './nodes.js', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
			table: {
				builders: { block: 'config', expressionStatement: 'config', macroInvocation: 'config', identifier: 'text' },
				paths: {
					'statement.block': { root: true, arms: [{ kind: 313, builder: 'block', when: [], slots: [statements], presets: [], modifiers: {} }] },
					'expression.call.macro': {
						root: true,
						arms: [{ kind: 259, builder: 'macroInvocation', when: [], slots: [{ name: 'name', steps: [{ key: 'name' }], multiple: false, seats: [{ at: [259, 'name'], kinds: [1], leaf: 'identifier' }] }], presets: [], modifiers: {} }]
					}
				}
			},
			slots: { 'statement.block': { statements: set(['expression.call.macro']) }, 'expression.call.macro': { name: set([], true) } },
			viewed: ['statement.block', 'expression.call.macro'],
			textPaths: [],
			textInputs: [],
			textValues: [],
			textKinds: [],
			vocabularyPaths: [],
			words: {},
			wordTexts: {},
			holes: [],
			decided: {},
			narrowings: {}
		});
		expect(diagnostics).toEqual([]);
		const { statement, expression } = (await imported(text)) as {
			readonly statement: { readonly block: (input: object) => unknown };
			readonly expression: { readonly call: { readonly macro: (input: object) => unknown } };
		};
		const macro = (flags?: readonly string[]) => ({ $path: 'expression.call.macro', name: 'foo', ...(flags === undefined ? {} : { $modifiers: flags }) });
		const invocation = { macroInvocation: { name: { identifier: 'foo' } } };
		expect(statement.block({ $path: 'statement.block', statements: [macro(['terminated']), macro()] })).toEqual({ block: { statements: [{ expressionStatement: { expression: invocation } }, invocation] } });
		expect(expression.call.macro(macro(['terminated']))).toEqual({ expressionStatement: { expression: invocation } });
		expect(expression.call.macro(macro())).toEqual(invocation);
	}, 60_000);

	it("picks an arm by the kinds a slot builds, sends a path the arm's kinds test excludes to another arm, and reports no unplaced arm for that path", async () => {
		const set = (paths: readonly string[]) => ({ paths, texts: [], unmapped: [], string: false, scalars: [], optional: false, narrowed: [] });
		const expression = (kind: number, kinds: readonly number[]): PortableSlotRoute => ({ name: 'expression', steps: [{ key: 'expression' }], multiple: false, list: false, seats: [{ at: [kind, 'expression'], kinds }] });
		const nullary = (kind: number, builder: string) => ({ root: true, arms: [{ kind, builder, when: [], slots: [], presets: [], modifiers: {} }] });
		const { text, diagnostics } = await emitBuild({
			grammar: 'typescript',
			node: 'TypescriptNode',
			map: 'TypeScriptMap',
			imports: { vocabulary: '@semmetree/types/vocabulary', builders: './builders.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: './nodes.js', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
			table: {
				builders: { parenthesizedSequence: 'config', parenthesizedExpression: 'config', sequenceExpression: 'nullary', awaitExpression: 'nullary' },
				paths: {
					'expression.parenthesized': {
						root: true,
						arms: [
							{ kind: 417, builder: 'parenthesizedSequence', when: [{ slot: 'expression', kinds: [272] }], slots: [expression(417, [272])], presets: [], modifiers: {} },
							{ kind: 416, builder: 'parenthesizedExpression', when: [], slots: [expression(416, [5, 272])], presets: [], modifiers: {} }
						]
					},
					'expression.sequence': nullary(272, 'sequenceExpression'),
					'expression.await': nullary(5, 'awaitExpression')
				}
			},
			slots: { 'expression.parenthesized': { expression: set(['expression.await', 'expression.sequence']) } },
			viewed: ['expression.parenthesized', 'expression.sequence', 'expression.await'],
			textPaths: [],
			textInputs: [],
			textValues: [],
			textKinds: [],
			vocabularyPaths: [],
			words: {},
			wordTexts: {},
			holes: [],
			decided: {},
			narrowings: {}
		});
		expect(diagnostics).toEqual([]);
		expect(text).toContain('[272].includes(expression_parenthesized$417_expression$kind(input.expression) ?? -1)');
		const { expression: built } = (await imported(text)) as { readonly expression: { readonly parenthesized: (input: object) => unknown } };
		const parenthesized = (inner: string) => built.parenthesized({ $path: 'expression.parenthesized', expression: { $path: inner } });
		expect(parenthesized('expression.sequence')).toEqual({ parenthesizedSequence: { expression: { sequenceExpression: [] } } });
		expect(parenthesized('expression.await')).toEqual({ parenthesizedExpression: { expression: { awaitExpression: [] } } });
	}, 60_000);

	it("places a number path in a slot by its value's scalar, as the root build does, and a float arm refuses a bigint", async () => {
		const valued = { absent: [], required: ['$value'] };
		const { text, diagnostics } = await emitBuild({
			grammar: 'typescript',
			node: 'TypescriptNode',
			map: 'TypeScriptMap',
			imports: { vocabulary: '@semmetree/types/vocabulary', builders: './builders.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: './nodes.js', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
			table: {
				builders: { unaryExpression: 'config', intLiteral: 'direct', floatLiteral: 'direct' },
				paths: {
					'expression.unary': {
						root: true,
						arms: [{ kind: 10, builder: 'unaryExpression', when: [], slots: [{ name: 'operand', steps: [{ key: 'operand' }], multiple: false, list: false, seats: [{ at: [10, 'operand'], kinds: [20, 21] }] }], presets: [], modifiers: {} }]
					},
					'literal.number': {
						root: true,
						builds: { integer: 20, float: 21 },
						arms: [
							{ kind: 20, builder: 'intLiteral', scalar: 'integer', when: [valued], slots: [], presets: [], modifiers: {} },
							{ kind: 21, builder: 'floatLiteral', scalar: 'float', when: [valued], slots: [], presets: [], modifiers: {} }
						]
					}
				}
			},
			slots: { 'expression.unary': { operand: { paths: ['literal.number'], texts: [], unmapped: [], string: false, scalars: [], optional: false, narrowed: [] } } },
			viewed: ['expression.unary', 'literal.number'],
			textPaths: [],
			textInputs: [],
			textValues: [],
			textKinds: [],
			vocabularyPaths: [],
			words: {},
			wordTexts: {},
			holes: [],
			decided: {},
			narrowings: {}
		});
		expect(diagnostics).toEqual([]);
		expect(text).toContain("if (typeof input.$value === 'bigint') return unnumbered('literal.number', 'bigint');");
		const { expression, literal } = (await imported(text)) as {
			readonly expression: { readonly unary: (input: object) => unknown };
			readonly literal: { readonly number: (input: object) => unknown };
		};
		const operand = ($value: number | bigint) => expression.unary({ $path: 'expression.unary', operand: { $path: 'literal.number', $value } });
		expect(operand(2)).toEqual({ unaryExpression: { operand: { intLiteral: 2 } } });
		expect(operand(1.5)).toEqual({ unaryExpression: { operand: { floatLiteral: 1.5 } } });
		expect(operand(3n)).toEqual({ unaryExpression: { operand: { intLiteral: 3n } } });
		expect(literal.number({ $path: 'literal.number', $value: 1.5 })).toEqual({ floatLiteral: 1.5 });
	}, 60_000);

	it('gives a path the vocabulary declares a text kind no structure case, and types it as its text', async () => {
		const { text, diagnostics } = await emitBuild({
			grammar: 'typescript',
			node: 'TypescriptNode',
			map: 'TypeScriptMap',
			imports: { vocabulary: '@semmetree/types/vocabulary', builders: './builders.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: './nodes.js', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
			table: {
				builders: { parameterDeclaration: 'config', qualifiedType: 'nullary', typeIdentifier: 'nullary' },
				paths: {
					'declaration.parameter': {
						root: true,
						arms: [{ kind: 30, builder: 'parameterDeclaration', when: [], slots: [{ name: 'type', steps: [{ key: 'type' }], multiple: false, list: false, seats: [{ at: [30, 'type'], kinds: [40, 41] }] }], presets: [], modifiers: {} }]
					},
					'identifier.qualified': { root: true, arms: [{ kind: 40, builder: 'qualifiedType', when: [], slots: [], presets: [], modifiers: {} }] },
					'type.primitive.boolean': { root: false, arms: [{ kind: 41, builder: 'typeIdentifier', when: [], slots: [], presets: [], modifiers: {} }] }
				}
			},
			slots: { 'declaration.parameter': { type: { paths: ['identifier.qualified', 'type.primitive.boolean'], texts: [], unmapped: [], string: false, scalars: [], optional: false, narrowed: [] } } },
			viewed: ['declaration.parameter', 'identifier.qualified', 'type.primitive.boolean'],
			textPaths: [],
			textInputs: [],
			textValues: [],
			textKinds: ['type.primitive.boolean'],
			vocabularyPaths: [],
			words: {},
			wordTexts: {},
			holes: [],
			decided: {},
			narrowings: {}
		});
		expect(diagnostics).toEqual([]);
		expect(text).toContain("case 'identifier.qualified':");
		expect(text).not.toContain("case 'type.primitive.boolean':");
		expect(aliasIn(text, 'declaration_parameter$30_type$Item')).toMatch(/Text<TypeScriptMap, 'type\.primitive\.boolean'>.*NodeInput<TypeScriptMap, 'type\.primitive\.boolean'>/s);
	}, 60_000);

	it("places facts in the container that spells them, at the index and in the spelling $at records, and builds the container at the root when a fact is set or a slot it holds is stated", async () => {
		const text = (slot: string): PortableSlotRoute => ({ name: slot, steps: [{ key: slot }], multiple: false, seats: [{ at: [2, slot], kinds: [1], leaf: 'identifier' }] });
		const decorators: PortableSlotRoute = {
			name: 'decorators',
			steps: [{ key: 'decorators' }],
			multiple: true,
			minimum: 1,
			list: true,
			seats: [
				{ at: [320, 'decorators'], kinds: [], many: true },
				{ at: [184, 'expression'], kinds: [1, 2], leaf: 'identifier', within: [{ builder: 'decorator', key: 'expression' }] }
			]
		};
		const decorated: PortableContainer = { builder: 'decoratedDefinition', key: 'definition', slots: [decorators] };
		const override: PortableSpelledFact = {
			name: 'override',
			modifier: 'override',
			slot: 'decorators',
			spellings: [
				{ item: { $path: 'identifier', $value: 'override' }, text: ['override'] },
				{ item: { $path: 'expression.member', object: 'typing', property: 'override' }, text: ['typing.override'] }
			]
		};
		const method = (facts: readonly PortableSpelledFact[], slots: readonly PortableSlotRoute[] = []) => [{ kind: 361, builder: 'functionDefinition', when: [], slots, presets: [], modifiers: {}, facts }];
		const set = (paths: readonly string[], optional = true, string = false) => ({ paths, texts: [], unmapped: [], string, scalars: [], optional, narrowed: [] });
		const { text: module, diagnostics } = await emitBuild({
			grammar: 'python',
			node: 'PythonNode',
			map: 'PythonMap',
			imports: { vocabulary: '@semmetree/types/vocabulary', builders: './builders.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: './nodes.js', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
			table: {
				builders: { functionDefinition: 'config', decoratedDefinition: 'config', decorator: 'config', identifier: 'text', attribute: 'config', block: 'config' },
				paths: {
					'declaration.method': { root: true, arms: method([{ name: 'static', modifier: 'static', slot: 'decorators', spellings: [{ item: { $path: 'identifier', $value: 'staticmethod' }, text: ['staticmethod'] }] }, override]) },
					'declaration.property.getter': { root: true, arms: method([{ name: 'getter', slot: 'decorators', spellings: [{ item: { $path: 'identifier', $value: 'property' }, text: ['property'] }] }, override]) },
					'declaration.property.setter': {
						root: true,
						arms: method([{ name: 'setter', slot: 'decorators', spellings: [{ item: { $path: 'expression.member', property: 'setter' }, holes: { name: ['object'] }, text: ['', '.setter'] }] }], [text('name')])
					},
					'statement.block': {
						root: true,
						arms: [
							{
								kind: 318,
								builder: 'block',
								when: [],
								slots: [{ name: 'statements', steps: [{ key: 'statements' }], multiple: true, seats: [{ at: [318, 'statements'], kinds: [361] }, { at: [320, 'definition'], kinds: [361], within: [decorated] }] }],
								presets: [],
								modifiers: {}
							}
						]
					},
					identifier: { root: true, arms: [{ kind: 1, builder: 'identifier', when: [], slots: [], presets: [], modifiers: {} }] },
					'expression.member': { root: true, arms: [{ kind: 2, builder: 'attribute', when: [], slots: [text('object'), text('property')], presets: [], modifiers: {} }] }
				}
			},
			slots: {
				'declaration.method': { decorators: set(['expression.member', 'identifier']) },
				'declaration.property.getter': {},
				'declaration.property.setter': { name: set([], false, true) },
				'statement.block': { statements: set(['declaration.method', 'declaration.property.getter'], false) },
				'expression.member': { object: set([], false, true), property: set([], false, true) }
			},
			viewed: ['declaration.method', 'declaration.property.getter', 'declaration.property.setter', 'statement.block', 'expression.member', 'identifier'],
			textPaths: [],
			textInputs: [],
			textValues: ['identifier'],
			textKinds: [],
			vocabularyPaths: [],
			words: {},
			wordTexts: {},
			holes: [],
			decided: {},
			narrowings: {}
		});
		expect(diagnostics).toEqual([]);
		type Build = (input: object) => unknown;
		const portableBuild = (await imported(module)) as {
			readonly declaration: { readonly method: Build; readonly property: { readonly getter: Build; readonly setter: Build } };
			readonly statement: { readonly block: Build };
		};
		const name = (value: string) => ({ identifier: value });
		const decorator = (expression: object) => ({ decorator: { expression } });
		const bare = { functionDefinition: {} };
		const { method: built, property } = portableBuild.declaration;
		expect(built({ $path: 'declaration.method' })).toEqual(bare);
		expect(built({ $path: 'declaration.method', $modifiers: ['static'] })).toEqual({ decoratedDefinition: { definition: bare, decorators: [decorator(name('staticmethod'))] } });
		expect(built({ $path: 'declaration.method', decorators: ['cache'] })).toEqual({ decoratedDefinition: { definition: bare, decorators: [decorator(name('cache'))] } });
		expect(property.getter({ $path: 'declaration.property.getter' })).toEqual({ decoratedDefinition: { definition: bare, decorators: [decorator(name('property'))] } });
		expect(
			property.getter({ $path: 'declaration.property.getter', $modifiers: ['override'], $at: { getter: { index: 1 }, override: { index: 0, spelling: 'typing.override' } } })
		).toEqual({ decoratedDefinition: { definition: bare, decorators: [decorator({ attribute: { object: name('typing'), property: name('override') } }), decorator(name('property'))] } });
		expect(
			built({ $path: 'declaration.method', $modifiers: ['override', 'static'], decorators: ['cache'], $at: { static: { index: 2 }, override: { index: 0, spelling: 'override' } } })
		).toEqual({ decoratedDefinition: { definition: bare, decorators: [decorator(name('override')), decorator(name('cache')), decorator(name('staticmethod'))] } });
		expect(property.setter({ $path: 'declaration.property.setter', name: 'x' })).toEqual({
			decoratedDefinition: { definition: { functionDefinition: { name: name('x') } }, decorators: [decorator({ attribute: { object: name('x'), property: name('setter') } })] }
		});
		expect(() => built({ $path: 'declaration.method', $modifiers: ['override'], $at: { override: { index: 0, spelling: 'overrides' } } })).toThrow('declaration.method.override has no spelling "overrides"');
		expect(property.setter({ $path: 'declaration.property.setter', name: 'x', $at: { setter: { index: 0, spelling: 'x.setter' } } })).toEqual(property.setter({ $path: 'declaration.property.setter', name: 'x' }));
		expect(() => property.setter({ $path: 'declaration.property.setter', name: 'x', $at: { setter: { index: 0, spelling: 'x.getter' } } })).toThrow('declaration.property.setter.setter has no spelling "x.getter"');
		expect(() => built({ $path: 'declaration.method', $at: { override: { index: 0 } } })).toThrow('declaration.method: $at names override, which it does not set');
		expect(module).not.toContain('placeOf');
		expect(portableBuild.statement.block({ $path: 'statement.block', statements: [{ $path: 'declaration.property.getter' }, { $path: 'declaration.method' }] })).toEqual({
			block: { statements: [{ decoratedDefinition: { definition: bare, decorators: [decorator(name('property'))] } }, bare] }
		});
	}, 60_000);
});

describe('the generated build of an arm whose slot a merge mount fills', () => {
	const seat = (holder: number, key: string, kinds: readonly number[]): PortableSeat => ({ at: [holder, key], kinds });
	const word = (holder: number, key: string): PortableSeat => ({ ...seat(holder, key, [1]), leaf: 'identifier', texts: [1] });
	const route = (name: string, steps: readonly PortableSlotStep[], seats: readonly PortableSeat[], more: Partial<PortableSlotRoute> = {}): PortableSlotRoute => ({ name, steps, multiple: false, seats, ...more });
	const arm = (kind: number, builder: string, slots: readonly PortableSlotRoute[], more: Partial<PortableBuildArm> = {}): PortableBuildArm => ({ kind, builder, when: [], slots, presets: [], modifiers: {}, ...more });
	const exact = (paths: readonly string[], optional = false) => ({ paths, texts: [], unmapped: [], string: false, scalars: [], optional, narrowed: [] });
	const CALL = 10;
	const MEMBER = 20;
	const table: PortableBuildTable = {
		builders: { call: 'config', 'call.arm': 'config', identifier: 'text' },
		paths: {
			identifier: { root: true, arms: [arm(1, 'identifier', [])] },
			'expression.member': {
				root: true,
				arms: [arm(MEMBER, 'call.arm', [route('object', [{ key: 'object' }], [word(MEMBER, 'object')]), route('property', [{ key: 'property' }], [word(MEMBER, 'property')])], { valueless: true, mounted: { call: 'merge', key: 'content', holder: CALL } })]
			},
			'expression.call.member': {
				root: true,
				arms: [
					arm(CALL, 'call', [
						route('function', [{ key: 'content' }], [seat(CALL, 'content', [MEMBER])]),
						route('typeArguments', [{ key: 'content', builder: 'call.arm', mounted: { call: 'merge', key: 'content' }, kinds: [MEMBER] }, { key: 'typeArguments', optional: true }], [word(MEMBER, 'typeArguments')], { requires: [['function']] })
					])
				]
			}
		}
	};
	const input: EmitInputs['src/portable/build.ts'] = {
		grammar: 'g',
		map: 'GMap',
		node: 'GNode',
		imports: { vocabulary: '@semmetree/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: '@semmetree/common/utils', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
		table,
		slots: {
			'expression.call.member': { function: exact(['expression.member']), typeArguments: exact(['identifier'], true) },
			'expression.member': { object: exact(['identifier']), property: exact(['identifier']) }
		},
		viewed: ['expression.call.member', 'expression.member', 'identifier'],
		textPaths: ['identifier'],
		textInputs: [],
		textValues: ['identifier'],
		textKinds: [],
		vocabularyPaths: [],
		words: {},
		wordTexts: {},
		holes: [],
		decided: {},
		narrowings: {}
	};

	it('builds a structure in the whole route through the mount, with the routes that reach through it, and a built node in the slot itself', async () => {
		const { text, diagnostics } = await emitBuild(input);
		expect(diagnostics.filter((diagnostic) => diagnostic.path === 'expression.call.member')).toEqual([]);
		const builder = text.slice(text.indexOf('const expression_call_member$10 ='), text.indexOf('\nconst ', text.indexOf('const expression_call_member$10 =') + 1));
		expect(builder).toContain("if (!(input.typeArguments === undefined)) throw noFormBuildsError('g', 'expression.call.member', input, []);");
		expect(builder).toContain('return b.call({ content: ');
		expect(builder).toContain("if (typeof function$given === 'object' && !isNode(function$given) && (function$given.$path === 'expression.member'))");
		expect(builder).toContain("refuseUnheld('expression.member', function$given, ['object', 'property'])");
		expect(builder).toContain('return b.call.arm({ object: ');
		for (const read of ['expression_member$20$10_object(function$given.object)', 'expression_member$20$10_property(function$given.property)', 'expression_call_member$10_typeArguments(input.typeArguments)'])
			expect(builder).toContain(read);
	}, 60_000);

	const PAIR = 30;
	const NEGATIVE = 31;
	const negative = arm(NEGATIVE, 'pair.negative', [route('value', [{ key: 'value' }], [word(NEGATIVE, 'value')])], { mounted: { call: 'keyed', key: 'key', seats: 'direct', holder: PAIR }, holders: [[PAIR, 'key']] });
	const pairInput = (paths: PortableBuildTable['paths']): EmitInputs['src/portable/build.ts'] => ({
		...input,
		table: { builders: { pair: 'config', 'pair.negative': 'config', negative: 'config', identifier: 'text' }, paths: { identifier: { root: true, arms: [arm(1, 'identifier', [])] }, ...paths } },
		slots: { 'element.pair': { key: exact(['identifier', 'literal.negative']), value: exact(['identifier']) }, 'literal.negative': { value: exact(['identifier']) } },
		viewed: ['element.pair', 'identifier', 'literal.negative']
	});
	const pair = { root: true, arms: [arm(PAIR, 'pair', [route('key', [{ key: 'key' }], [{ ...word(PAIR, 'key'), kinds: [1, NEGATIVE] }]), route('value', [{ key: 'value' }], [word(PAIR, 'value')])])] };

	it("builds a structure whose arm mounts at a key of its holder through the mount, the arm's own value at that key, and any other value plainly", async () => {
		const { text, diagnostics } = await emitBuild(pairInput({ 'element.pair': pair, 'literal.negative': { root: false, arms: [negative] } }));
		expect(diagnostics).toEqual([]);
		const builder = text.slice(text.indexOf('const element_pair$30 ='), text.indexOf('\nconst ', text.indexOf('const element_pair$30 =') + 1));
		expect(builder).toContain("(key$given.$path === 'literal.negative')");
		expect(builder).toContain('return b.pair.negative({ value: ');
		expect(builder).toContain(': literal_negative$31$30_value(key$given.value) });');
		expect(builder).toContain(': element_pair$30_key(input.key), value: ');
	}, 60_000);

	it('writes a union that several slots take once, under the name each of them refers to', async () => {
		const { text } = await emitBuild(pairInput({ 'element.pair': pair, 'literal.negative': { root: false, arms: [negative] } }));
		const [union, other] = [declaredIn(text, 'element_pair$30_value$Item'), declaredIn(text, 'element_pair$30_key$Item')];
		expect(union).toMatch(/^_I\d+$/);
		expect(declaredIn(text, 'literal_negative$31$30_value$Item')).toBe(union);
		expect(other).not.toBe(union);
		expect(text.split(`type ${union} = `)).toHaveLength(2);
	}, 60_000);

	it("reports an arm that fails only in a holder's slot, though its path builds at the root through another arm", async () => {
		const elsewhere = { ...negative, mounted: { ...negative.mounted!, holder: PAIR + 100 } };
		const alone = arm(NEGATIVE + 1, 'negative', [route('value', [{ key: 'value' }], [word(NEGATIVE + 1, 'value')])]);
		const { text, diagnostics } = await emitBuild(pairInput({ 'element.pair': pair, 'literal.negative': { root: true, arms: [alone, elsewhere] } }));
		expect(text).toContain('const literal_negative = ');
		expect(diagnostics).toEqual([{ code: 'portable-emit-unfit-slot', path: 'literal.negative', message: 'arm 31 mounts into its holder' }]);
	}, 60_000);
});

describe('the generated build of arms picked by the texts of a slot', () => {
	const name: PortableSlotRoute = { name: 'name', steps: [{ key: 'name' }], multiple: false, seats: [{ at: [1, 'name'], kinds: [2], leaf: 'identifier' }] };
	const arm = (builder: string, when: PortableBuildArm['when']): PortableBuildArm => ({ kind: 1, builder, when, slots: [name], presets: [], modifiers: {} });
	const exact = { paths: ['identifier'], texts: [], unmapped: [], string: true, scalars: [], optional: false, narrowed: [] };
	const input: EmitInputs['src/portable/build.ts'] = {
		grammar: 'g',
		map: 'GMap',
		node: 'GNode',
		imports: { vocabulary: '@semmetree/types/vocabulary', builders: './builders.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: './nodes.js', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
		table: {
			builders: { special: 'config', method: 'config', identifier: 'text' },
			paths: {
				'declaration.method': { root: true, arms: [arm('special', [{ slot: 'name', texts: ['init', 'new'] }]), arm('method', [])] },
				identifier: { root: true, arms: [{ kind: 2, builder: 'identifier', when: [], slots: [], presets: [], modifiers: {} }] }
			}
		},
		slots: { 'declaration.method': { name: exact } },
		viewed: ['declaration.method', 'identifier'],
		textPaths: ['identifier'],
		textInputs: [],
		textValues: ['identifier'],
		textKinds: [],
		vocabularyPaths: [],
		words: {},
		wordTexts: {},
		holes: [],
		decided: {},
		narrowings: {}
	};

	it('reads the name given as text or as a structure', async () => {
		const { text, diagnostics } = await emitBuild(input);
		expect(diagnostics).toEqual([]);
		const { declaration } = (await imported(text)) as { readonly declaration: { readonly method: (input: object) => unknown } };
		for (const given of ['new', { $path: 'identifier', $value: 'init' }]) expect(declaration.method({ $path: 'declaration.method', name: given })).toHaveProperty('special');
		for (const given of ['len', { $path: 'identifier', $value: 'len' }]) expect(declaration.method({ $path: 'declaration.method', name: given })).toHaveProperty('method');
	}, 60_000);
});

describe('the generated build of a route to the items after a first one', () => {
	const steps: readonly PortableSlotStep[] = [{ key: 'parameters', builder: 'parameters' }, { key: 'elements', builder: 'parametersElements', optional: true }, { key: 'items' }];
	const rest: readonly PortableSlotStep[] = [steps[0]!, steps[1]!, { key: 'items', anchor: 'rest' }];
	const item: PortableSeat = { at: [3, 'items'], kinds: [2], leaf: 'identifier', texts: [2] };
	const exact = { paths: ['identifier'], texts: [], unmapped: [], string: true, scalars: [], optional: false, narrowed: [] };
	const input = (parameters: PortableSlotRoute): EmitInputs['src/portable/build.ts'] => ({
		grammar: 'g',
		map: 'GMap',
		node: 'GNode',
		imports: { vocabulary: '@semmetree/types/vocabulary', builders: './builders.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: './nodes.js', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
		table: {
			builders: { method: 'config', parameters: 'forwarded', parametersElements: 'elements', identifier: 'text' },
			paths: {
				'declaration.method': { root: true, arms: [{ kind: 1, builder: 'method', when: [], slots: [parameters], presets: [{ steps, text: 'self', builder: 'identifier' }], modifiers: {} }] },
				identifier: { root: true, arms: [{ kind: 2, builder: 'identifier', when: [], slots: [], presets: [], modifiers: {} }] }
			}
		},
		slots: { 'declaration.method': { parameters: exact } },
		viewed: ['declaration.method', 'identifier'],
		textPaths: ['identifier'],
		textInputs: [],
		textValues: ['identifier'],
		textKinds: [],
		vocabularyPaths: [],
		words: {},
		wordTexts: {},
		holes: [],
		decided: {},
		narrowings: {}
	});
	const method = async (parameters: PortableSlotRoute): Promise<(given: unknown) => unknown> => {
		const { text, diagnostics } = await emitBuild(input(parameters));
		expect(diagnostics).toEqual([]);
		const { declaration } = (await imported(text)) as { readonly declaration: { readonly method: (input: object) => unknown } };
		return (given) => declaration.method({ $path: 'declaration.method', parameters: given });
	};
	const built = (...names: readonly string[]) => {
		const items = names.map((name) => ({ identifier: name }));
		return { method: { parameters: { parameters: { parametersElements: items.length === 1 ? items[0] : items } } } };
	};

	it('puts the preset first item before every item given, and alone when none are', async () => {
		const build = await method({ name: 'parameters', steps: rest, multiple: true, list: true, seats: [item] });
		expect(build(['x', 'y'])).toEqual(built('self', 'x', 'y'));
		expect(build([])).toEqual(built('self'));
	}, 60_000);

	it('refuses no items where the slot requires one, though the preset first item fills the list', async () => {
		const build = await method({ name: 'parameters', steps: rest, multiple: true, list: true, minimum: 1, seats: [item] });
		expect(build(['x'])).toEqual(built('self', 'x'));
		expect(() => build([])).toThrow(/parameters/);
	}, 60_000);

	it('takes exactly one item where the route holds one', async () => {
		const build = await method({ name: 'parameters', steps: rest, multiple: false, seats: [item] });
		expect(build('x')).toEqual(built('self', 'x'));
		expect(() => build(undefined)).toThrow(/parameters/);
		expect(() => build(['x', 'y'])).toThrow(/parameters/);
	}, 60_000);
});

describe('the generated build of a slot spelled from holes', () => {
	const item: PortableSeat = { at: [3, 'items'], kinds: [2], leaf: 'identifier', texts: [2], within: [{ builder: 'generics', key: 'items' }], many: true };
	const name: PortableSlotRoute = { name: 'name', steps: [{ key: 'name' }], multiple: false, seats: [{ at: [1, 'name'], kinds: [2], leaf: 'identifier' }] };
	const generics: PortableSlotRoute = { name: 'generics', steps: [{ key: 'generics', optional: true }], multiple: false, list: true, seats: [item] };
	const hidden = { slot: 'name', pattern: '__${string}', holes: ['name'], match: '^__(?<name>.+)$' };
	const dunder = { slot: 'name', pattern: '__${string}__', holes: ['stem'], match: '^__(?<stem>.*)__$' };
	const arm = (more: Partial<PortableBuildArm>): PortableBuildArm => ({ kind: 1, builder: 'method', when: [], slots: [name, generics], presets: [], modifiers: {}, ...more });
	const exact = { paths: ['identifier'], texts: [], unmapped: [], string: true, scalars: [], optional: false, narrowed: [] };
	const input: EmitInputs['src/portable/build.ts'] = {
		grammar: 'g',
		map: 'GMap',
		node: 'GNode',
		imports: { vocabulary: '@semmetree/types/vocabulary', builders: './builders.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: './nodes.js', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
		table: {
			builders: { method: 'config', generics: 'elements', identifier: 'text' },
			paths: {
				'declaration.method': { root: true, arms: [arm({ modifiers: { hidden: { presets: [], template: hidden } } })] },
				'declaration.special': { root: true, arms: [arm({ template: dunder })] },
				'declaration.hidden': { root: true, arms: [arm({ template: hidden })] },
				identifier: { root: true, arms: [{ kind: 2, builder: 'identifier', when: [], slots: [], presets: [], modifiers: {} }] }
			}
		},
		slots: { 'declaration.method': { name: exact, generics: exact }, 'declaration.special': { name: exact, generics: exact }, 'declaration.hidden': { name: exact, generics: exact } },
		viewed: ['declaration.method', 'declaration.special', 'declaration.hidden', 'identifier'],
		textPaths: ['identifier'],
		textInputs: [],
		textValues: ['identifier'],
		textKinds: [],
		vocabularyPaths: [],
		words: {},
		wordTexts: {},
		holes: [],
		decided: {},
		narrowings: {}
	};
	const paths = async (): Promise<Record<'method' | 'special' | 'hidden', (given: object) => unknown>> => {
		const { text, diagnostics } = await emitBuild(input);
		expect(diagnostics).toEqual([]);
		const { declaration } = (await imported(text)) as { readonly declaration: Record<'method' | 'special' | 'hidden', (input: object) => unknown> };
		return {
			method: (given) => declaration.method({ $path: 'declaration.method', ...given }),
			special: (given) => declaration.special({ $path: 'declaration.special', ...given }),
			hidden: (given) => declaration.hidden({ $path: 'declaration.hidden', ...given })
		};
	};

	it("spells the slot a flag's template names, and refuses a text that already reads as the flag", async () => {
		const { method } = await paths();
		expect(method({ name: 'a', $modifiers: ['hidden'], generics: ['T'] })).toEqual({ method: { name: { identifier: '__a' }, generics: { generics: { identifier: 'T' } } } });
		expect(method({ name: 'a' })).toEqual({ method: { name: { identifier: 'a' }, generics: undefined } });
		expect(() => method({ name: '__a' })).toThrow(/reads as hidden/);
	}, 60_000);

	it('takes a spelled slot stated whole, beside its holes, and refuses a text the template does not spell', async () => {
		const { special } = await paths();
		for (const given of [{ name: '__len__' }, { name: '__len__', stem: 'len' }]) expect(special(given)).toEqual({ method: { name: { identifier: '__len__' }, generics: undefined } });
		expect(() => special({ name: 'len' })).toThrow(/does not read as declaration\.special/);
		expect(() => special({ stem: 'len' })).toThrow(/declaration\.special\.name is required/);
	}, 60_000);

	it('spells a slot whose template has the slot itself as its hole, and refuses a text or a missing one the template does not spell', async () => {
		const { hidden: spelled } = await paths();
		expect(spelled({ name: 'a', generics: ['T'] })).toEqual({ method: { name: { identifier: '__a' }, generics: { generics: { identifier: 'T' } } } });
		expect(spelled({ name: { $path: 'identifier', $value: 'a' } })).toEqual({ method: { name: { identifier: '__a' }, generics: undefined } });
		expect(() => spelled({ name: '' })).toThrow(/spells name "__", which .* does not match/);
		expect(() => spelled({})).toThrow(/spells name from name, which is missing/);
	}, 60_000);

	const reading = async (readTexts: PortableReadTexts, more: Partial<PortableBuildArm> = {}) => {
		const { text, diagnostics } = await emitBuild({ ...input, table: { ...input.table, paths: { ...input.table.paths, 'declaration.special': { root: true, arms: [arm({ readTexts, ...more })] } } } });
		return { diagnostics, build: async (given: object) => ((await imported(text)) as { readonly declaration: Record<'special', (input: object) => unknown> }).declaration.special({ $path: 'declaration.special', ...given }) };
	};
	const special = (name: string) => ({ method: { name: { identifier: name }, generics: undefined } });

	it('builds a slot text its own claim takes, a structure or a text, and refuses any other', async () => {
		const { diagnostics, build } = await reading({ own: [{ slot: 'name', pattern: '^[A-Z]' }], others: [] });
		expect(diagnostics).toEqual([]);
		expect(await build({ name: 'A' })).toEqual(special('A'));
		expect(await build({ name: { $path: 'identifier', $value: 'A' } })).toEqual(special('A'));
		for (const name of ['a', { $path: 'identifier', $value: 'a' }]) await expect(build({ name })).rejects.toThrow('declaration.special with the stated name does not read as declaration.special');
		await expect(build({})).rejects.toThrow(/declaration\.special\.name is required/);
	}, 60_000);

	it("refuses the slot texts another claim takes, and builds where one of that claim's tests fails", async () => {
		const { diagnostics, build } = await reading({ own: [], others: [[{ slot: 'name', pattern: '^__' }, { slot: 'generics', first: true, text: 'self' }], [{ slot: 'name', text: 'new' }], [{ slot: 'name', text: 'init' }]] });
		expect(diagnostics).toEqual([]);
		expect(await build({ name: 'a', generics: ['self'] })).toEqual({ method: { name: { identifier: 'a' }, generics: { generics: { identifier: 'self' } } } });
		expect(await build({ name: '__a' })).toEqual(special('__a'));
		await expect(build({ name: '__a', generics: ['self', 'T'] })).rejects.toThrow('declaration.special with the stated name and generics does not read as declaration.special');
		for (const name of ['new', 'init']) await expect(build({ name })).rejects.toThrow('declaration.special with the stated name does not read as declaration.special');
	}, 60_000);

	it("tests a pattern on every item of a list slot, and leaves out a path whose claim compares any item with one text", async () => {
		const { build } = await reading({ own: [{ slot: 'generics', pattern: '^[A-Z]' }], others: [] });
		expect(await build({ name: 'a', generics: ['t', 'T'] })).toMatchObject({ method: { name: { identifier: 'a' }, generics: { generics: expect.anything() } } });
		await expect(build({ name: 'a', generics: ['t'] })).rejects.toThrow('declaration.special with the stated generics does not read as declaration.special');
		const { diagnostics } = await reading({ own: [], others: [[{ slot: 'generics', text: 'T' }]] });
		expect(diagnostics.map(({ code, path, message }) => [code, path, message])).toEqual([['portable-emit-unfit-slot', 'declaration.special', 'declaration.special compares any item of generics with a text']]);
	}, 60_000);
});

describe('the generated build of a form built through the container that sets its modifier', () => {
	const [FILE, AMBIENT, GLOBAL, BINDING] = [1, 2, 3, 4] as const;
	const form = (kind: number, builder: string, more: Partial<PortableBuildArm> = {}): PortableBuildArm => ({ kind, builder, when: [], slots: [], presets: [], modifiers: {}, ...more });
	const statements: PortableSlotRoute = {
		name: 'statements',
		steps: [{ key: 'statements' }],
		multiple: true,
		list: true,
		seats: [
			{ at: [FILE, 'statements'], kinds: [BINDING], many: true },
			{ at: [AMBIENT, 'content'], kinds: [BINDING, GLOBAL], within: [{ builder: 'ambient', key: 'content', sets: { kind: AMBIENT, modifiers: ['ambient'] } }] },
			{ at: [AMBIENT, 'content'], kinds: [BINDING, GLOBAL], within: [{ builder: 'ambient', key: 'content', kind: AMBIENT, sets: { kind: AMBIENT, modifiers: ['ambient'] } }] }
		]
	};
	const input: EmitInputs['src/portable/build.ts'] = {
		grammar: 'g',
		map: 'GMap',
		node: 'GNode',
		imports: { vocabulary: '@semmetree/types/vocabulary', builders: './builders.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: './nodes.js', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
		table: {
			builders: { file: 'spread', ambient: 'direct', 'ambient.global': 'nullary', binding: 'nullary' },
			paths: {
				file: { root: true, arms: [form(FILE, 'file', { slots: [statements] })] },
				'declaration.module.global': { root: true, arms: [form(GLOBAL, 'ambient.global', { mounted: { call: 'child', key: 'content', holder: AMBIENT } })] },
				'declaration.variable': { root: true, arms: [form(BINDING, 'binding')] }
			}
		},
		slots: { file: { statements: { paths: ['declaration.module.global', 'declaration.variable'], texts: [], unmapped: [], string: false, scalars: [], optional: true, narrowed: [] } } },
		viewed: ['file', 'declaration.module.global', 'declaration.variable'],
		textPaths: [],
		textInputs: [],
		textValues: [],
		textKinds: [],
		vocabularyPaths: [],
		words: {},
		wordTexts: {},
		holes: [],
		decided: {},
		narrowings: {}
	};
	const builders = `export const ir = {
		file: (...statements) => ({ file: statements }),
		ambient: Object.assign((content) => ({ ambient: content }), { global: () => ({ ambient: 'global' }) }),
		binding: () => 'binding'
	};
`;

	it('is built once, and refused without the modifier, on its own and in a list', async () => {
		const { text, diagnostics } = await emitBuild(input);
		expect(diagnostics).toEqual([]);
		const { file, declaration } = (await imported(text, builders)) as unknown as {
			readonly file: (input: object) => unknown;
			readonly declaration: { readonly variable: (input: object) => unknown; readonly module: { readonly global: (input: object) => unknown } };
		};
		const [global, variable] = [{ $path: 'declaration.module.global' }, { $path: 'declaration.variable' }];
		const ambient = { $modifiers: ['ambient'] };
		const inFile = (...items: readonly object[]) => file({ $path: 'file', statements: items });
		expect(declaration.module.global({ ...global, ...ambient })).toEqual({ ambient: 'global' });
		expect(inFile({ ...global, ...ambient }, { ...variable, ...ambient }, variable)).toEqual({ file: [{ ambient: 'global' }, { ambient: 'binding' }, 'binding'] });
		expect([declaration.variable(variable), declaration.variable({ ...variable, ...ambient })]).toEqual(['binding', { ambient: 'binding' }]);
		const needsAmbient = /declaration\.module\.global needs ambient in its \$modifiers/;
		expect(() => declaration.module.global(global)).toThrow(needsAmbient);
		expect(() => inFile(global)).toThrow(needsAmbient);
	}, 60_000);

	it('tests the modifier once for containers that differ only in what they read', async () => {
		const { text } = await emitBuild(input);
		expect(text.match(/return b\.ambient\(declaration_variable\$4\(withoutFlags\(input, \['ambient'\]\)\)\)/g)).toHaveLength(1);
	}, 60_000);
});
