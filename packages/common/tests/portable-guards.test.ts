import { describe, expect, it } from 'vitest';
import { frozenGuards, guardSteps, listedGuards, pathGuards, pathKinds, pathsUnder, structureGuard, type PathTree } from '../src/portable/guards.ts';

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

describe('the modifiers of a kind as steps of its guard', () => {
	const PRIVATE = 'private', STATIC = 'static';
	interface Held {
		readonly level?: string;
		readonly narrower?: string;
		readonly receiver?: string;
		readonly async?: boolean;
	}
	const has = (key: keyof Held, held: unknown) => (kind: number, node?: object) => kind === METHOD && (node as Held | undefined)?.[key] === held;
	const member = 'declaration.member.method';
	const methods: PathTree = (path, _namespace, stepped) => ({
		call: path('call', (kind) => kind === CALL),
		method: stepped(
			path(member, (kind) => kind === METHOD || kind === MEMBER_CALL, {
				private: path(`${member}.private`, has('level', PRIVATE), {
					protected: path(`${member}.private.protected`, has('narrower', 'protected'))
				}),
				protected: path(`${member}.protected`, has('level', 'protected')),
				signature: path(`${member}.signature`, (kind) => kind === MEMBER_CALL),
				static: path(`${member}.static`, has('receiver', STATIC), {
					private: path(`${member}.static.private`, (kind, node) => has('level', PRIVATE)(kind, node) && has('receiver', STATIC)(kind, node))
				})
			}),
			[{ private: ['protected'], protected: [] }, { static: [] }],
			{ async: (kind, node) => kind === MEMBER_CALL || has('async', true)(kind, node) }
		)
	});
	const { method } = pathGuards(methods, () => [], language) as any;
	const both = node(METHOD, { level: PRIVATE, receiver: STATIC, async: true });

	it('holds where each guard of the chain holds, in any order', () => {
		for (const guard of [method.private.static.async, method.async.static.private, method.static.async.private, method.static.private.async]) {
			expect(guard(both)).toBe(true);
			expect(guard(node(METHOD, { level: PRIVATE, receiver: STATIC }))).toBe(false);
			expect(guard(node(METHOD, { receiver: STATIC, async: true }))).toBe(false);
		}
	});

	it('leaves the guards of the paths as they were, and lists no step among their keys', () => {
		expect(ownKeys(method)).toEqual(['private', 'protected', 'signature', 'static']);
		expect(ownKeys(method.static)).toEqual(['private']);
		expect([method(both), method.static(both), method.static.private(both), method.private.protected(both)]).toEqual([true, true, true, false]);
	});

	it('takes a narrower value after its wider one, wherever that stands', () => {
		const narrow = node(METHOD, { level: PRIVATE, narrower: 'protected', receiver: STATIC, async: true });
		const chains = [method.private.protected, method.async.private.protected, method.private.async.protected, method.static.private.async.protected, method.private.static.protected.async, method.async.private.static.protected];
		for (const guard of chains) expect([guard(narrow), guard(both)]).toEqual([true, false]);
		const level = node(METHOD, { level: 'protected', receiver: STATIC, async: true });
		for (const guard of [method.protected.async, method.async.protected, method.static.async.protected]) expect([guard(level), guard(narrow)]).toEqual([true, false]);
	});

	it('leaves out the other values of a fact once one is chosen, wherever it was, and the value itself', () => {
		for (const guard of [method.protected, method.protected.async, method.async.protected, method.static.protected]) expect([guard.private, guard.protected]).toEqual([undefined, undefined]);
		for (const guard of [method.static, method.static.async, method.static.private, method.async.static]) expect(guard.static).toBeUndefined();
		expect(method.private.protected.protected).toBeUndefined();
		expect(method.private.private).toBeUndefined();
	});

	it('gives a kind beneath no steps of this one', () => {
		expect(method.signature.async).toBeUndefined();
		expect(method.async.signature).toBeUndefined();
	});

	it('reads a kind id alone where the kind has the modifier anyway', () => {
		expect([method.async(MEMBER_CALL), method.async(METHOD), method.async(CALL)]).toEqual([true, false, false]);
	});

	it('makes a step once, frozen as every guard is', () => {
		expect(method.async.private).toBe(method.async.private);
		expect(method.async).not.toBe(method.static.async);
		for (const guard of [method, method.static, method.static.private, method.async, method.async.private]) expect(Object.isFrozen(guard)).toBe(true);
	});

	it("keeps a function's own members", () => {
		expect(method.async.call).toBe(Function.prototype.call);
		expect(method.private.bind).toBe(Function.prototype.bind);
	});

	it('holds on a portable surface for a structure by its path and its $modifiers, and for a node as before', () => {
		const surface = frozenGuards(
			guardSteps(
				structureGuard(method, pathsUnder(member), {
					private: structureGuard(method.private, (path) => path === `${member}.private` || path === `${member}.static.private`),
					static: structureGuard(method.static, pathsUnder(`${member}.static`))
				}),
				[{ private: [] }, { static: [] }],
				listedGuards(method, ['async'])
			)
		) as any;
		const structure = { $path: `${member}.static.private`, $modifiers: ['async'] };
		for (const guard of [surface.private.static.async, surface.async.static.private]) {
			expect([guard(structure), guard({ ...structure, $modifiers: ['override'] }), guard({ $path: structure.$path }), guard({ ...structure, $path: member })]).toEqual([true, false, false, false]);
			expect([guard(both), guard(node(METHOD, { async: true }))]).toEqual([true, false]);
		}
		expect(surface.async({ $path: 'expression.call', $modifiers: ['async'] })).toBe(false);
	});
});
