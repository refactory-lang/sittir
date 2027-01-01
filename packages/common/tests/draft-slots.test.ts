import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Engine } from '@semmetree/types';
import java, { type JavaAPI } from '../../java/src/index.ts';
import rust, { type RustAPI } from '../../rust/src/index.ts';
import typescript, { type TypescriptAPI } from '../../typescript/src/index.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Callback = (draft: any, build: any) => unknown;

const refusalOf = (make: () => unknown): string => {
	try {
		make();
	} catch (error) {
		return (error as Error).message;
	}
	throw new Error('the builder took the value');
};

describe.each(['object', 'arena'] as const)('a slot of a draft in %s storage takes what the config of the default builder takes', (nodeStorage) => {
	let rs: Engine<RustAPI>;
	let ts: Engine<TypescriptAPI>;
	let jv: Engine<JavaAPI>;
	let strictRust: Engine<RustAPI, 'strict'>;
	beforeAll(async () => {
		[rs, ts, jv, strictRust] = await Promise.all([rust.createEngine({ nodeStorage }), typescript.createEngine({ nodeStorage }), java.createEngine({ nodeStorage }), rust.createEngine({ nodeStorage, api: 'strict' })]);
	});
	afterAll(() => [rs, ts, jv, strictRust].forEach((engine) => engine.dispose()));

	const printed = (engine: { render(node: never): unknown }, node: unknown): string => String(engine.render(node as never)).trim();
	const rb = (): any => rs.build;
	const tb = (): any => ts.build;
	const fn = (config: object = {}): any => rb().functionItem({ name: 'f', parameters: [rb().parameter({ name: 'a', type: 'A' })], body: rb().block(), ...config });
	const call = (args: readonly unknown[] = ['a']): any => rb().callExpression({ function: 'g', arguments: args });
	const callConfig = { $type: rust.kinds.CallExpression, function: 'h', arguments: [] };

	const single: readonly (readonly [title: string, engine: () => Engine<RustAPI> | Engine<TypescriptAPI>, edited: () => any, edit: Callback, config: () => unknown])[] = [
		['FunctionItem.returnType takes a text', () => rs, () => fn(), (d) => void (d.returnType = 'Y'), () => fn({ returnType: 'Y' })],
		['FunctionItem.name takes a text', () => rs, () => fn(), (d) => void (d.name = 'g'), () => fn({ name: 'g' })],
		['CallExpression.function takes a text', () => rs, () => call(), (d) => void (d.function = 'k'), () => rb().callExpression({ function: 'k', arguments: ['a'] })],
		['Parameter.type takes a text', () => rs, () => rb().parameter({ name: 'a', type: 'A' }), (d) => void (d.type = 'Y'), () => rb().parameter({ name: 'a', type: 'Y' })],
		['BinaryExpression.left takes a text', () => rs, () => rb().binaryExpression({ left: 'x', operator: '+', right: 'y' }), (d) => void (d.left = 'z'), () => rb().binaryExpression({ left: 'z', operator: '+', right: 'y' })],
		['BinaryExpression.right takes a number', () => rs, () => rb().binaryExpression({ left: 'x', operator: '+', right: 'y' }), (d) => void (d.right = 5), () => rb().binaryExpression({ left: 'x', operator: '+', right: 5 })],
		['BinaryExpression.right takes a config', () => rs, () => rb().binaryExpression({ left: 'x', operator: '+', right: 'y' }), (d) => void (d.right = callConfig), () => rb().binaryExpression({ left: 'x', operator: '+', right: callConfig })],
		['FunctionItem.typeParameters takes a text for its one item', () => rs, () => fn(), (d) => void (d.typeParameters = 'T'), () => fn({ typeParameters: 'T' })],
		['ReturnStatement.expression takes a text', () => ts, () => tb().returnStatement('r'), (d) => void (d.expression = 'q'), () => tb().returnStatement('q')],
		['MemberExpression.object takes a text', () => ts, () => tb().memberExpression({ object: 'a', property: 'b' }), (d) => void (d.object = 'o'), () => tb().memberExpression({ object: 'o', property: 'b' })],
		['MemberExpression.property takes a text', () => ts, () => tb().memberExpression({ object: 'a', property: 'b' }), (d) => void (d.property = 'p'), () => tb().memberExpression({ object: 'a', property: 'p' })],
		['RequiredParameter.type takes a text, in the annotation it makes', () => ts, () => tb().requiredParameter({ name: 'a', type: 'X' }), (d) => void (d.type = 'Y'), () => tb().requiredParameter({ name: 'a', type: 'Y' })]
	];

	it.each(single)('%s, and prints what the builder prints for it', (_, engine, edited, edit, config) => {
		expect(printed(engine(), edited().$withEdits(edit))).toBe(printed(engine(), config()));
	});

	const listed: readonly (readonly [title: string, edit: Callback, args: readonly unknown[]])[] = [
		['a text pushed', (d) => void d.arguments.push('x'), ['a', 'x']],
		['a config pushed', (d) => void d.arguments.push(callConfig), ['a', callConfig]],
		['a text unshifted', (d) => void d.arguments.unshift('x'), ['x', 'a']],
		['texts and a config assigned as an array', (d) => void (d.arguments = ['x', callConfig, 'y']), ['x', callConfig, 'y']],
		['texts spliced in', (d) => void d.arguments.splice(0, 1, 'z', 'w'), ['z', 'w']],
		['a text set by index', (d) => void (d.arguments[0] = 'w'), ['w']],
		['a text filled in', (d) => void d.arguments.fill('v'), ['v']]
	];

	it.each(listed)('%s goes into a list as the config takes it', (_, edit, args) => {
		expect(printed(rs, call().$withEdits(edit))).toBe(printed(rs, call(args)));
	});

	it('puts a config pushed to a list in the wrapper its list makes, once', () => {
		const pushed = { $type: rust.kinds.Parameter, name: 'x', type: 'X' };
		const edited = fn().$withEdits((d: any) => void d.parameters.push(pushed));
		expect(printed(rs, edited)).toBe('fn f(a: A, x: X) {}');
		expect(printed(rs, edited)).toBe(printed(rs, rb().functionItem({ name: 'f', parameters: [rb().parameter({ name: 'a', type: 'A' }), pushed], body: rb().block() })));
		expect(edited.parameters().map((item: any) => rs.trivia.kindName(item.$type))).toEqual(['parameter', 'parameter']);
	});

	it('refuses what the config refuses, with its message, and leaves the draft as it was', () => {
		const message = refusalOf(() => fn({ name: 'fn' }));
		const node = fn();
		const seen: string[] = [];
		const kept = node.$withEdits((d: any) => {
			expect(() => void (d.name = 'fn')).toThrow(message);
			seen.push(d.name.text);
		});
		expect(kept).toBe(node);
		expect(seen).toEqual(['f']);
		const listMessage = refusalOf(() => call(['x y']));
		const list = call();
		const unchanged = list.$withEdits((d: any) => {
			expect(() => void d.arguments.push('x y')).toThrow(listMessage);
			expect(d.arguments.length).toBe(1);
		});
		expect(unchanged).toBe(list);
	});

	it('keeps the wrapper the slot has, with its comment, when the function makes one around a text, and takes a wrapper given whole', () => {
		const annotation = tb().typeAnnotation(tb().identifier('X')).$trivia.with({ trailing: ['/* kept */'] });
		const node = tb().requiredParameter({ name: 'a', type: annotation });
		expect(printed(ts, node)).toBe('a: X /* kept */');
		expect(printed(ts, node.$withEdits((d: any) => void (d.type = 'Y')))).toBe('a: Y /* kept */');
		expect(printed(ts, node.$withEdits((d: any, build: any) => void (d.type = build.typeAnnotation(build.identifier('Y')))))).toBe('a: Y');
	});

	it('takes a node, a part and a draft node of a kind the slot holds as it is', () => {
		const node = fn({ returnType: 'R' });
		expect(printed(rs, node.$withEdits((d: any, build: any) => void (d.returnType = build.identifier('Q'))))).toBe('fn f(a: A) -> Q {}');
		expect(printed(rs, node.$withEdits((d: any) => void (d.returnType = d.parameters[0].type)))).toBe('fn f(a: A) -> A {}');
		expect(printed(rs, node.$withEdits((d: any) => void (d.returnType = rs.build.identifier('Z'))))).toBe('fn f(a: A) -> Z {}');
	});

	it('takes the part of a keyword its list holds by its kind id wherever it is put, beside kind ids and texts', () => {
		const file = jv.parse('public static class A {}\nfinal class B {}\n') as any;
		const [first, second] = file.statements();
		const { AbstractKeyword, StaticKeyword } = java.kinds;
		expect(printed(jv, first.$withEdits((d: any) => void d.modifiers.elements.reverse()))).toBe('static public class A {}');
		expect(printed(jv, first.$withEdits((d: any) => void (d.modifiers.elements = [d.modifiers.elements[1], AbstractKeyword, d.modifiers.elements[0]])))).toBe('static abstract public class A {}');
		expect(printed(jv, second.$withEdits((d: any) => void d.modifiers.elements.push(d.modifiers.elements[0], StaticKeyword, 'abstract')))).toBe('final final static abstract class B {}');
	});

	describe('whose list is left out', () => {
		const parsed = (): any => rs.parse('fn f() {}\n\n\nfn g() {}\n').statements()[0];
		const built = (): any => rb().functionItem({ name: 'f', parameters: [], body: rb().block() });

		it.each([['a parsed', parsed], ['a built', built]] as const)('reads as an empty list on %s node, takes a push and keeps it', (_, make) => {
			const node = make();
			const reads: unknown[] = [];
			const edited = node.$withEdits((d: any) => {
				reads.push(Array.isArray(d.typeParameters), d.typeParameters.length, d.typeParameters === d.typeParameters);
				d.typeParameters.push('T');
				reads.push(d.typeParameters.length);
			});
			expect(node.typeParameters()).toEqual([]);
			expect(reads).toEqual([true, 0, true, 1]);
			expect(printed(rs, edited)).toBe('fn f<T>() {}');
			expect(edited.typeParameters()).toHaveLength(1);
		});

		it('changes nothing when it is only read, or filled and emptied again', () => {
			const file = rs.parse('fn  f () {}\n\n\nstruct S ;\n') as any;
			const edits: readonly Callback[] = [(d) => void [d.statements[0].typeParameters.length, d.statements[1].typeParameters.length], (d) => void (d.statements[0].typeParameters.push('T'), d.statements[0].typeParameters.pop())];
			expect(edits.map((edit) => String(rs.render(file.$withEdits(edit))))).toEqual(['fn  f () {}\n\n\nstruct S ;\n', 'fn  f () {}\n\n\nstruct S ;\n']);
		});

		it('is left out again once it is cleared, whether or not it is read after that, and takes items again', () => {
			const node = (): any => (rs.parse('fn f<T>() {}\n') as any).statements()[0];
			const edits: readonly Callback[] = [(d) => void (d.typeParameters = undefined), (d) => void ((d.typeParameters = undefined), d.typeParameters.length), (d) => void (d.typeParameters = []), (d) => void ((d.typeParameters = undefined), d.typeParameters.push('U'))];
			expect(edits.map((edit) => printed(rs, node().$withEdits(edit)))).toEqual(['fn f() {}', 'fn f() {}', 'fn f() {}', 'fn f<U>() {}']);
		});

		it('reads as undefined where the node does: a slot whose value is one of a list and other kinds', () => {
			const [clause] = (ts.parse("import a from 'a';\n") as any).$query().$descendants.ofType(typescript.kinds.ImportClauseDefaultImport);
			let read: unknown = 'nothing';
			clause.$withEdits((d: any) => void (read = d.importClauseGroup));
			expect(clause.importClauseGroup()).toBeUndefined();
			expect(read).toBeUndefined();
		});
	});

	describe('of an engine with the strict builders', () => {
		const strictFn = (): any => {
			const b = strictRust.build as any;
			return b.functionItem({ name: b.identifier('f'), parameters: b.parameters(), body: b.block() });
		};

		it('refuses a text for a node, at a name as at any slot', () => {
			for (const slot of ['name', 'returnType']) {
				expect(() => strictFn().$withEdits((d: any) => void (d[slot] = 'g'))).toThrow(`function_item.${slot} takes a node of its kinds, not string`);
			}
		});

		it('takes a node', () => {
			expect(printed(strictRust, strictFn().$withEdits((d: any, build: any) => void (d.name = build.identifier('g'))))).toBe('fn g() {}');
		});
	});
});
/* eslint-enable @typescript-eslint/no-explicit-any */
