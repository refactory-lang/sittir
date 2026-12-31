import { describe, expect, it } from 'vitest';
import { pathGuards, pathKinds, structureGuard, type PathTree } from '../src/portable/guards.ts';

type Tree = Record<string, unknown>;
type Guard = (value: unknown) => boolean;

const at = (root: unknown, path: string): Tree => path.split('.').reduce<Tree>((node, segment) => node[segment] as Tree, root as Tree);
const guardAt = (root: unknown, path: string): Guard => at(root, path) as unknown as Guard;
const ownKeys = (node: object): string[] => Object.keys(node).sort();

const CALL = 1;
const MEMBER_CALL = 2;
const METHOD = 3;
const PLUS = 4;

const isPublic = (node: object | undefined): boolean => (node as { readonly public?: boolean } | undefined)?.public === true;

const tree: PathTree = (path, namespace) => ({
	declaration: namespace('declaration', (kind) => kind === METHOD, {
		member: namespace('declaration.member', (kind) => kind === METHOD, {
			method: path('declaration.member.method', (kind) => kind === METHOD, {
				public: path('declaration.member.method.public', (kind, node) => kind === METHOD && isPublic(node))
			})
		})
	}),
	expression: path('expression', (kind) => kind === CALL || kind === MEMBER_CALL, {
		call: path('expression.call', (kind) => kind === CALL || kind === MEMBER_CALL, {
			member: path('expression.call.member', (kind) => kind === MEMBER_CALL)
		})
	}),
	operator: path('operator', (kind) => kind === PLUS, {}, (text) => text === 'plus')
});

const PATHS = ['declaration.member.method', 'declaration.member.method.public', 'expression', 'expression.call', 'expression.call.member', 'operator'];
const NAMESPACES = ['declaration', 'declaration.member'];

const language = {};
const node = (kind: number, held: object = {}, of: object = language) => ({ $type: kind, $engine: () => ({ language: of }), ...held });
const kinds = pathKinds(tree);
const is = pathGuards(tree, (text) => (text === '+' ? [PLUS] : []), language);

describe('pathKinds', () => {
	it('gives each path its $path, and each namespace its $namespace', () => {
		for (const path of PATHS) expect([at(kinds, path).$path, at(kinds, path).$namespace]).toEqual([path, undefined]);
		for (const path of NAMESPACES) expect([at(kinds, path).$path, at(kinds, path).$namespace]).toEqual([undefined, path]);
	});

	it('reads an unknown segment as undefined, and freezes every node', () => {
		expect(at(kinds, 'expression').nope).toBeUndefined();
		expect(Object.isFrozen(kinds)).toBe(true);
		for (const path of [...PATHS, ...NAMESPACES]) expect(Object.isFrozen(at(kinds, path))).toBe(true);
	});
});

describe('pathGuards', () => {
	it('gives each path and namespace a guard, at the same places as the kinds', () => {
		for (const path of [...PATHS, ...NAMESPACES]) {
			expect(typeof at(is, path)).toBe('function');
			expect(Object.isFrozen(at(is, path))).toBe(true);
			expect(ownKeys(at(is, path))).toEqual(ownKeys(at(kinds, path)).filter((key) => !key.startsWith('$')));
		}
	});

	it('links a segment named like a Function.prototype member to its guard', () => {
		expect(at(is, 'expression.call')).not.toBe(Function.prototype.call);
		expect(guardAt(is, 'expression.call')(CALL)).toBe(true);
	});

	it("tests a node's kind and the node, and a kind id alone", () => {
		expect(guardAt(is, 'expression.call.member')(node(MEMBER_CALL))).toBe(true);
		expect(guardAt(is, 'expression.call.member')(node(CALL))).toBe(false);
		expect(guardAt(is, 'declaration.member')(METHOD)).toBe(true);
		const isPublicMethod = guardAt(is, 'declaration.member.method.public');
		expect([isPublicMethod(node(METHOD, { public: true })), isPublicMethod(node(METHOD)), isPublicMethod(METHOD)]).toEqual([true, false, false]);
	});

	it("tests a token's text by the kinds it spells", () => {
		expect(guardAt(is, 'operator')('+')).toBe(true);
		expect(guardAt(is, 'expression')('+')).toBe(false);
		expect(guardAt(is, 'operator')('-')).toBe(false);
	});

	it('takes the text a claim reads as the path beside the texts its kinds spell', () => {
		expect(guardAt(is, 'operator')('plus')).toBe(true);
		expect(guardAt(is, 'expression')('plus')).toBe(false);
	});

	it('refuses a node of another language, one no engine stamped, and any other value', () => {
		const guard = guardAt(is, 'expression');
		expect([node(CALL, {}, {}), { $type: CALL }, {}, null, undefined, true].map(guard)).toEqual([false, false, false, false, false, false]);
	});
});

describe('structureGuard', () => {
	const call = guardAt(is, 'expression.call');
	const held = structureGuard(call, (path) => path === 'expression.call' || path === 'expression.call.member', { member: guardAt(is, 'expression.call.member') });

	it('answers as its guard does for a node, a kind id and any other value', () => {
		expect([node(CALL), CALL, node(PLUS), {}, null].map((value) => held(value))).toEqual([true, true, false, false, false]);
	});

	it('tests a structure by its $path, which needs no engine', () => {
		expect([{ $path: 'expression.call.member' }, { $path: 'expression' }, { $path: 7 }].map((value) => held(value))).toEqual([true, false, false]);
		expect((held as unknown as Record<string, Guard>).member!(MEMBER_CALL)).toBe(true);
	});
});
