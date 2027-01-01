import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn } from '@semmetree/common/testing';
import rust from '../src/index.ts';

const runtime = await portableOn(await createEngine(rust, { api: 'strict' }));
const readOf = (source: string): unknown => runtime.read(runtime.engine.parse(source, { errors: 'throw' }));
const rebuilt = (source: string): string => String(runtime.engine.render(runtime.build(readOf(source) as never) as never));
const attribute = (path: string) => ({ $path: 'attribute', path });

describe("a parameter's attributes are a list, read and built through its attributed parameter", () => {
	it("reads a parameter's attribute as a one-element list", () => {
		expect(JSON.stringify(readOf('fn g(#[cfg(x)] y: u8) {}\n'))).toBe(
			'{"$path":"file","statements":[{"$path":"declaration.function","name":"g","typeParameters":[],"parameters":[{"$path":"declaration.parameter","name":"y","type":"u8","attributes":[{"$path":"attribute","path":"cfg","tokens":{"$path":"macro.group.paren","tokens":["x"]}}]}],"statements":[],"bounds":[]}]}'
		);
	});

	it("reads a receiver's attribute as a one-element list", () => {
		expect(JSON.stringify(readOf('impl S { fn f(#[a] &self) {} }\n'))).toBe(
			'{"$path":"file","statements":[{"$path":"declaration.extension","typeParameters":[],"type":"S","members":[{"$path":"declaration.member.method","name":"f","typeParameters":[],"receiver":{"$path":"declaration.parameter.receiver","$modifiers":["reference"],"attributes":[{"$path":"attribute","path":"a"}]},"parameters":[],"statements":[],"bounds":[]}],"bounds":[]}]}'
		);
	});

	it.each([
		['fn g(#[cfg(x)] y: u8) {}\n', 'fn g(#[cfg(x)] y: u8) {}\n'],
		['extern "C" { fn p(#[a] x: u8, #[b] ...); }\n', 'extern "C" {\n    fn p(#[a] x: u8, #[b] ...);\n}\n'],
		['impl S { fn f(#[a] &self) {} }\n', 'impl S {\n    fn f(#[a] &self) {}\n}\n'],
		['impl S { fn f(#[a] self: &Self) {} }\n', 'impl S {\n    fn f(#[a] self: &Self) {}\n}\n'],
		['impl S { fn f(#[a] mut self, #[b] x: u8) {} }\n', 'impl S {\n    fn f(#[a] mut self, #[b] x: u8) {}\n}\n'],
		['trait T { fn f(#[a] &self); }\n', 'trait T {\n    fn f(#[a] &self);\n}\n']
	])('builds %j back with its attributes', (source, rendered) => {
		expect(rebuilt(source)).toBe(rendered);
	});

	const parameter = (attributes: readonly unknown[]) => ({
		$path: 'declaration.function',
		name: 'g',
		statements: [],
		parameters: [{ $path: 'declaration.parameter', name: 'y', type: 'u8', attributes }]
	});

	it('builds an empty attribute list as no attribute', () => {
		expect(String(runtime.engine.render(runtime.build(parameter([]) as never) as never))).toBe('fn g(y: u8) {}');
	});

	const typed = (type: unknown) => ({ $path: 'declaration.parameter', attributes: [attribute('a')], type });
	const parametersOf = (source: string): unknown => {
		const [statement] = (readOf(source) as { readonly statements: readonly { readonly value?: object; readonly members?: readonly object[] }[] }).statements;
		return ((statement!.value ?? statement!.members![0]) as { readonly parameters: unknown }).parameters;
	};

	it.each([
		['type F = fn(#[a] KindId, u8);\n', [typed('KindId'), 'u8']],
		['type F = Fn(#[a] KindId);\n', [typed('KindId')]],
		['type F = fn(KindId, #[a] x::Y);\n', ['KindId', typed({ $path: 'identifier.qualified', qualifier: 'x', name: 'Y' })]],
		['type F = fn(#[a] _, u8);\n', [typed('_'), 'u8']],
		['type F = fn(#[a] x: u8, y: u8);\n', [{ ...typed('u8'), name: 'x' }, { $path: 'declaration.parameter', name: 'y', type: 'u8', attributes: [] }]],
		['type F = fn(u8, #[a] ...);\n', ['u8', { $path: 'declaration.parameter.variadic', attributes: [attribute('a')] }]],
		['trait T {\n    fn f(#[a] u8, u8);\n}\n', [typed('u8'), 'u8']]
	] as const)('reads an attributed parameter with no name as its type and attributes, and one without attributes as its type: %j', (source, parameters) => {
		expect(parametersOf(source)).toEqual(parameters);
		expect(rebuilt(source)).toBe(source);
	});

	it('refuses a parameter that states neither a name nor attributes, which reads as its type', () => {
		const taking = (held: unknown) => () => runtime.build({ $path: 'type.expression.function', parameters: [held] } as never);
		expect(taking({ $path: 'declaration.parameter', type: 'u8' })).toThrow('type.expression.function.parameters takes no declaration.parameter');
	});

	it('builds a parameter with no name and an empty attribute list as its type, as a call argument builds as its expression', () => {
		const held = { $path: 'declaration.parameter', type: 'u8', attributes: [] };
		expect(String(runtime.engine.render(runtime.build({ $path: 'type.expression.function', parameters: [held] } as never) as never))).toBe('fn(u8)');
	});

	it('reads several attributes on one parameter, and builds each on a line of its own as everywhere else', () => {
		const source = 'fn g(#[a] #[b] y: u8) {}\n';
		expect((readOf(source) as { readonly statements: unknown }).statements).toMatchObject([parameter([attribute('a'), attribute('b')])]);
		expect(rebuilt(source)).toBe('fn g(#[a]\n#[b] y: u8) {}\n');
	});
});
