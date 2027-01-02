import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import typescript from '../src/index.ts';

type Read = { readonly $path: string; readonly [member: string]: unknown };

const fromModule = expect.objectContaining({ $path: 'literal.string' });
const json = { $path: 'element.pair', key: 'type', value: fromModule };
const resolutionMode = { $path: 'element.pair', key: fromModule, value: fromModule };
const specifier = (members: Omit<Read, '$path'>): Read => ({ $path: 'declaration.export.specifier', ...members });

const EXPORTS: readonly (readonly [source: string, read: Read])[] = [
	['export { a, b as c };', { $path: 'statement.export', names: [specifier({ name: 'a' }), specifier({ local: 'b', name: 'c' })] }],
	['export { a as b } from "m";', { $path: 'statement.export', names: [specifier({ export: 'a', name: 'b' })], module: fromModule, attributes: [] }],
	['export type { T };', { $path: 'statement.export', $modifiers: ['typeOnly'], names: [specifier({ name: 'T' })] }],
	['export {};', { $path: 'statement.export', names: [] }],
	['export {} from "m";', { $path: 'statement.export', names: [], module: fromModule, attributes: [] }],
	['export * from "m";', { $path: 'statement.export', module: fromModule, attributes: [] }],
	['export * from "m" with { type: "json" };', { $path: 'statement.export', module: fromModule, attributes: [json] }],
	['export type { T } from "m" with { "resolution-mode": "import" };', { $path: 'statement.export', $modifiers: ['typeOnly'], names: [specifier({ name: 'T' })], module: fromModule, attributes: [resolutionMode] }],
	['export * as ns from "m" with { type: "json" };', { $path: 'statement.export', names: [{ $path: 'declaration.export.namespace', name: 'ns' }], module: fromModule, attributes: [json] }],
	['export * as ns from "m";', { $path: 'statement.export', names: [{ $path: 'declaration.export.namespace', name: 'ns' }], module: fromModule, attributes: [] }],
	['export default x;', { $path: 'statement.export.assignment', attributes: [], value: 'x' }],
	['export = x;', { $path: 'statement.export.assignment', $modifiers: ['equals'], value: 'x' }]
];

describe.each(['object', 'arena'] as const)("exports read in tsc's shape and build back in %s storage", async (nodeStorage) => {
	const engine = await sharedEngine(() => createEngine(typescript, { api: 'strict', nodeStorage }));
	const runtime = await portableOn(engine);
	const read = (source: string): Read => (runtime.read(runtime.engine.parse(source)) as { readonly statements: readonly Read[] }).statements[0]!;

	it.each(EXPORTS)('%s', (source, expected) => {
		const structure = read(source);
		expect(structure).toEqual(expected);
		expect(String(runtime.engine.render(runtime.build(structure as never) as never))).toBe(source);
	});

	it.each(['export * from "m" with { type: 1 };', 'export * as ns from "m" with { type: `json` };', 'export { a } from "m" with { type: json };', 'import j from "m" with { type: 1 };'])('refuses %s, whose attribute is no string, as tsc and node do', (source) => {
		expect((engine.parse(source) as { readonly $errors: readonly unknown[] }).$errors).not.toHaveLength(0);
	});

	it('builds an attribute from a string alone', () => {
		const written = read('export * from "m" with { type: "json" };') as { readonly attributes: readonly Read[] };
		const valued = (value: unknown) => runtime.build({ ...written, attributes: [{ ...written.attributes[0]!, value }] } as never);
		expect(String(runtime.engine.render(valued(written.attributes[0]!.value) as never))).toBe('export * from "m" with { type: "json" };');
		expect(() => valued(1)).toThrow('element.pair.value');
	});

	it('takes no attributes without a module, as tsc', () => {
		expect((engine.parse('export { a } with { type: "json" };') as { readonly $errors: readonly unknown[] }).$errors).not.toHaveLength(0);
	});

	it('a decorator of an exported expression stays with the assignment', () => {
		expect(read('@d\nexport default class {}')).toMatchObject({ $path: 'statement.export.assignment', attributes: [{ $path: 'attribute', path: 'd' }], value: { $path: 'expression.class' } });
	});
});

describe('the low-level export builders', async () => {
	const { build, parse, is } = await sharedEngine(() => createEngine(typescript));
	const module = build.string.double('m');

	it('an export declaration has a form for a list, a list from a module, a namespace and everything', () => {
		const clause = build.exportClause('a', { local: 'b', name: 'c' });
		expect(String(build.exportDeclaration.named({ exportClause: clause }))).toBe('export { a, b as c };');
		expect(String(build.exportDeclaration.from({ exportClause: ['a', { export: 'b', name: 'c' }], source: module }))).toBe('export { a, b as c } from "m";');
		expect(String(build.exportDeclaration.namespace({ names: 'ns', source: module }))).toBe('export * as ns from "m";');
		expect(String(build.exportDeclaration.all({ typeOnly: true, source: module }))).toBe('export type * from "m";');
	});

	it.each([
		['import', 'export', build.importSpecifier],
		['local export', 'local', build.exportSpecifier],
		['re-export', 'export', build.reexportSpecifier]
	] as const)('a specifier of an %s declares its name, and %s is the one before as', (_statement, referenced, specifier) => {
		const build = specifier as unknown as (config: Readonly<Record<string, unknown>>) => unknown;
		expect(String(build({ name: 'a' }))).toBe('a');
		expect(String(build({ [referenced]: 'a', name: 'b' }))).toBe('a as b');
		expect(String(build({ [referenced]: 'default', name: 'b' }))).toBe('default as b');
		expect(String(build({ typeOnly: true, [referenced]: 'a', name: 'b' }))).toBe('type a as b');
		expect(() => String(build({ [referenced]: 'a' }))).toThrow('Missing field `_name`');
	});

	it('an assignment exports a value, as the default unless it says equals', () => {
		expect(String(build.exportAssignment({ value: 'x' }))).toBe('export default x;');
		expect(String(build.exportAssignment.equals('x'))).toBe('export = x;');
	});

	it('an exported declaration holds the declaration, and says default apart', () => {
		const declaration = build.classDeclaration({ name: 'C', body: [] });
		expect(String(build.exportedDeclaration({ declaration }))).toBe('export class C {}');
		expect(String(build.exportedDeclaration.default({ declaration }))).toBe('export default class C {}');
		expect(String(build.exportedDeclaration({ attributes: ['d'], declaration }))).toBe('@d\nexport class C {}');
	});

	it.each([
		['export { a };', 'exportDeclaration'],
		['export * from "m";', 'exportDeclaration'],
		['export default x;', 'exportAssignment'],
		['export = x;', 'exportAssignment'],
		['export function f() {}', 'exportedDeclaration'],
		['export default class C {}', 'exportedDeclaration']
	] as const)('%s is an %s', (source, guard) => {
		const [statement] = parse(source).statements();
		expect([is.exportStatement(statement!), is[guard](statement!)]).toEqual([true, true]);
	});
});
