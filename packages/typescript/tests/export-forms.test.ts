import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableOn, sharedEngine } from '@sittir/common/testing';
import typescript from '../src/index.ts';

type Read = { readonly $path: string; readonly [member: string]: unknown };

const fromModule = expect.objectContaining({ $path: 'literal.string' });
const specifiers = (...items: readonly Read[]): Read => ({ $path: 'clause.export', specifiers: items });
const specifier = (members: Omit<Read, '$path'>): Read => ({ $path: 'declaration.export.specifier', ...members });

const EXPORTS: readonly (readonly [source: string, read: Read])[] = [
	['export { a, b as c };', { $path: 'statement.export', exportClause: specifiers(specifier({ name: 'a' }), specifier({ local: 'b', name: 'c' })) }],
	['export { a as b } from "m";', { $path: 'statement.export', exportClause: specifiers(specifier({ export: 'a', name: 'b' })), module: fromModule }],
	['export type { T };', { $path: 'statement.export', $modifiers: ['typeOnly'], exportClause: specifiers(specifier({ name: 'T' })) }],
	['export * from "m";', { $path: 'statement.export', module: fromModule }],
	['export * as ns from "m";', { $path: 'statement.export', exportClause: { $path: 'declaration.export.namespace', name: 'ns' }, module: fromModule }],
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
		expect(String(build.exportDeclaration.namespace({ exportClause: 'ns', source: module }))).toBe('export * as ns from "m";');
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
