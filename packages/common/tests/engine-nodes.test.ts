import { describe, expect, it } from 'vitest';
import type { AnyUntypedNode, TriviaFacts } from '@semmetree/types';
import { createEngine } from '../src/create-engine.ts';
import { createRenderHandle } from '../src/engine.ts';
import { inEngine, inTreeEngine, type EngineHandle } from '../src/engine-scope.ts';
import { languageGuards } from '../src/language.ts';
import { ERROR_KIND_ID } from '../src/error-kind.ts';
import { factoryNode } from './support/factory-node.ts';
import { withMembers as withMethods } from './support/members.ts';
import { asRead, triviaFacts } from './support/fake-engine.ts';

const writesNoFile = (): never => {
	throw new Error('a fake engine writes no file');
};

interface Options {
	readonly indent?: string;
}

const trivia: TriviaFacts = {
	...triviaFacts(),
	kindName: (type) => (type === 3 ? 'group' : type === 9 ? 'comment' : undefined),
	innerKinds: new Set(['group'])
};

const node = (data: Record<string, unknown>): AnyUntypedNode => withMethods(data as unknown as AnyUntypedNode);
const built = (data: Record<string, unknown>): AnyUntypedNode => factoryNode(node(data));

function fakeLanguage(name: string) {
	const trees: object[] = [];
	let engines = 0;
	const hooks = {
		name,
		renderModuleHash: `hash-${name}`,
		namespaces: {
			default: async () => ({
				leaf: Object.assign((text: string) => built({ $type: 1, $text: text }), {
					plain: (text: string) => built({ $type: 1, $text: text })
				}),
				group: (...items: unknown[]) => built({ $type: 3, _items: items }),
				number: { bigint: (v: bigint) => built({ $type: 2, $text: String(v) }) }
			}),
			strict: async () => ({})
		},
		draftBuilders: async () => ({}),
		setters: async () => ({}),
		resolveSlot: async () => (_kind: number, _slot: string, value: unknown) => value,
		trivia,
		createNative: (opts?: { options?: Options }) => {
			const label = String.fromCharCode(65 + engines++);
			return {
				render: (n: AnyUntypedNode, call?: Options) =>
					createRenderHandle(
						() => `${label}:${call?.indent ?? opts?.options?.indent ?? ''}:${n.$type}`,
						writesNoFile,
						writesNoFile
					),
				parseAndRead: () => {
					const tree = { source: 'src' };
					trees.push(tree);
					return { root: { $type: 4, _items: [] }, tree };
				},
				release: () => undefined,
				dispose: () => undefined
			};
		},
		objects: async () => ({ view: (data: object, handle: EngineHandle) => inEngine(handle, () => asRead(node({ ...data }))), viewRead: (data: object) => data, nativeSlot: () => undefined })
	};
	const language = { name, kinds: {}, load: async () => hooks, get is() { return is; } };
	const is = languageGuards(
		(test) => ({
			leaf: (v: unknown) => typeof v !== 'number' && test(v, (kind) => kind === 1),
			kind: (v: unknown, k: number) => typeof v !== 'number' && test(v, (kind) => kind === k),
			expression: (v: unknown) => typeof v !== 'number' && test(v, (kind) => kind === 1 || kind === 3)
		}),
		language
	);
	return {
		language,
		hydrate: (tree: object) => inTreeEngine(tree, () => asRead(node({ $type: 5, $text: 'lazy' }))),
		trees
	};
}

async function engineOf(language: ReturnType<typeof fakeLanguage>, indent?: string) {
	return (await createEngine(
		language.language as never,
		{ nodeStorage: 'object', ...(indent ? { render: { indent } } : {}) } as never
	)) as any;
}

const stampOf = (n: unknown): unknown => (n as { $engine?: () => unknown }).$engine?.();

describe('the nodes an engine builds and reads', () => {
	it('stamps every builder, including nested variants and the members of a callable entry', async () => {
		const engine = await engineOf(fakeLanguage('fake'));
		expect(stampOf(engine.build.leaf('a'))).toBe(engine);
		expect(stampOf(engine.build.leaf.plain('a'))).toBe(engine);
		expect(stampOf(engine.build.number.bigint(1n))).toBe(engine);
		expect(stampOf(engine.build.group(engine.build.leaf('a')))).toBe(engine);
	});

	it('stamps the nodes a build callback makes', async () => {
		const engine = await engineOf(fakeLanguage('fake'));
		const rendered = engine.render((b: any) => {
			expect(stampOf(b.leaf('a'))).toBe(engine);
			return b.leaf('a');
		});
		expect(String(rendered)).toBe('A::1');
	});

	it('renders one shape differently through $render() in two engines of one language', async () => {
		const fake = fakeLanguage('fake');
		const tab = await engineOf(fake, '\t');
		const two = await engineOf(fake, '  ');
		expect(tab.build.leaf('a').$render()).toBe('A:\t:1');
		expect(two.build.leaf('a').$render()).toBe('B:  :1');
	});

	it('stamps a parsed root and a child hydrated after the parse returned', async () => {
		const fake = fakeLanguage('fake');
		const engine = await engineOf(fake);
		const root = engine.parse('src');
		expect(stampOf(root)).toBe(engine);
		expect(stampOf(fake.hydrate(fake.trees[0]!))).toBe(engine);
	});

	it('detaches every node of a disposed engine and leaves another engine alone', async () => {
		const fake = fakeLanguage('fake');
		const a = await engineOf(fake);
		const b = await engineOf(fake);
		const built = a.build.leaf('a');
		const parsed = a.parse('src');
		const other = b.build.leaf('b');
		a.dispose();
		for (const n of [built, parsed]) {
			const identity = stampOf(n) as { render?: unknown; language: { name: string } };
			expect(identity.render).toBeUndefined();
			expect(identity.language.name).toBe('fake');
			expect(() => n.$render()).toThrow(/engine disposed.*engine\.render\(node\)/);
		}
		expect(other.$render()).toBe('B::1');
	});
});

describe('rendering through an engine what another engine parsed', () => {
	it('renders a node built throughout by the calling engine directly', async () => {
		const engine = await engineOf(fakeLanguage('fake'), '>');
		const built = engine.build.group(engine.build.leaf('a'));
		expect(String(engine.render(built))).toBe('A:>:3');
		expect(built.$render()).toBe('A:>:3');
	});

	it('renders through the calling engine what another engine parsed', async () => {
		const fake = fakeLanguage('fake');
		const a = await engineOf(fake, '>');
		const b = await engineOf(fake, '<');
		const built = a.build.group(b.parse('src'));
		expect(String(a.render(built))).toBe('A:>:3');
		expect(built.$render()).toBe('A:>:3');
		expect(String(a.render(built, { indent: '!' }))).toBe('A:!:3');
		expect(String(b.render(built))).toBe('B:<:3');
	});

	it('renders through the calling engine when it parsed the children itself', async () => {
		const engine = await engineOf(fakeLanguage('fake'), '>');
		const built = engine.build.group(engine.parse('src'));
		expect(built.$render()).toBe('A:>:3');
	});

	it('renders parsed children of several engines', async () => {
		const fake = fakeLanguage('fake');
		const a = await engineOf(fake, '>');
		const b = await engineOf(fake);
		const c = await engineOf(fake);
		const built = a.build.group(b.parse('src'), c.parse('src'));
		expect(String(a.render(built))).toBe('A:>:3');
		expect(built.$render()).toBe('A:>:3');
	});

	it('renders what a disposed engine parsed', async () => {
		const fake = fakeLanguage('fake');
		const a = await engineOf(fake, '>');
		const b = await engineOf(fake);
		const built = a.build.group(b.parse('src'));
		b.dispose();
		expect(String(a.render(built))).toBe('A:>:3');
	});

	it('refuses a node of another language, naming both', async () => {
		const a = await engineOf(fakeLanguage('fake'));
		const other = await engineOf(fakeLanguage('other'));
		expect(() => a.render(other.build.leaf('x'))).toThrow('cannot render a other node through a fake engine');
	});
});

describe('the immutability of an engine', () => {
	it('refuses assignment to the engine and its builder namespace', async () => {
		const fake = fakeLanguage('fake');
		const engine = await engineOf(fake);
		expect(() => {
			engine.render = () => undefined;
		}).toThrow(TypeError);
		expect(() => {
			engine.build.leaf = () => undefined;
		}).toThrow(/read-only/);
		expect(() => {
			engine.build.leaf.plain = () => undefined;
		}).toThrow(/read-only/);
		expect(() => {
			delete engine.build.number.bigint;
		}).toThrow(/read-only/);
		expect(() => Object.defineProperty(engine.build, 'extra', { value: 1 })).toThrow(/read-only/);
	});

	it('leaves the options the caller passed unfrozen', async () => {
		const options = { indent: '>' };
		const engine = (await createEngine(fakeLanguage('fake').language as never, { nodeStorage: 'object', render: options } as never)) as any;
		expect(Object.isFrozen(engine)).toBe(true);
		expect(Object.isFrozen(options)).toBe(false);
		expect(engine.build.leaf('a').$render()).toBe('A:>:1');
	});

	it('still detaches on dispose', async () => {
		const engine = await engineOf(fakeLanguage('fake'));
		const built = engine.build.leaf('a');
		engine.dispose();
		expect(() => built.$render()).toThrow(/engine disposed/);
		expect(() => engine.render(built)).not.toThrow(/read-only/);
	});
});

describe('the node guards of an engine', () => {
	const parsedLeaf = (fake: ReturnType<typeof fakeLanguage>) =>
		inTreeEngine(fake.trees[0]!, () => asRead(node({ $type: 1, $text: 'p' })));

	it('accept a node of their language, from any engine of it and from any origin', async () => {
		const fake = fakeLanguage('fake');
		const a = await engineOf(fake);
		const b = await engineOf(fake);
		b.parse('src');
		const built = b.build.leaf('x');
		const parsed = b.parse('src');
		for (const node of [built, parsed, parsedLeaf(fake)]) expect(a.isNode(node)).toBe(true);
	});

	it('ask no node whether a parser or a builder made it', async () => {
		const engine = await engineOf(fakeLanguage('fake'));
		expect(Object.keys(engine).filter((name) => name === 'isParsedNode' || name === 'isFactoryNode')).toEqual([]);
	});

	it('reject a node of another language whose kind id is valid in both', async () => {
		const a = await engineOf(fakeLanguage('fake'));
		const other = await engineOf(fakeLanguage('other'));
		const foreign = other.build.leaf('x');
		expect(foreign.$type).toBe(a.build.leaf('x').$type);
		expect(a.isNode(foreign)).toBe(false);
		expect(a.isEmptyNode(other.build.group())).toBe(false);
	});

	it('reject every value that carries no engine', async () => {
		const engine = await engineOf(fakeLanguage('fake'));
		const unbranded = withMethods({ $type: 1, $text: 'x', $source: 2 } as unknown as AnyUntypedNode);
		for (const value of [unbranded, { $type: 1, $source: 2 }, 'x', 1, null, undefined]) {
			expect(engine.isNode(value)).toBe(false);
			expect(engine.isErrorNode(value)).toBe(false);
		}
	});

	it('still accept the nodes of a disposed engine', async () => {
		const engine = await engineOf(fakeLanguage('fake'));
		const built = engine.build.leaf('x');
		engine.dispose();
		expect(engine.isNode(built)).toBe(true);
	});

	it('recognise an error node by its kind, whatever made it, and only of their language', async () => {
		const fake = fakeLanguage('fake');
		const engine = await engineOf(fake);
		engine.parse('src');
		const error = inTreeEngine(fake.trees[0]!, () => asRead(node({ $type: ERROR_KIND_ID, $text: '' })));
		expect(engine.isErrorNode(error)).toBe(true);
		expect(engine.isErrorNode(inTreeEngine(fake.trees[0]!, () => built({ $type: ERROR_KIND_ID, $text: '' })))).toBe(true);
		expect(engine.isErrorNode(parsedLeaf(fake))).toBe(false);
		const other = await engineOf(fakeLanguage('other'));
		expect(other.isErrorNode(error)).toBe(false);
	});

	it('take an empty node only of a kind with an inner gap and no content', async () => {
		const engine = await engineOf(fakeLanguage('fake'));
		expect(engine.isEmptyNode(engine.build.group())).toBe(true);
		expect(engine.isEmptyNode(engine.build.group(engine.build.leaf('a')))).toBe(false);
		expect(engine.isEmptyNode(engine.build.leaf('a'))).toBe(false);
		expect(engine.isEmptyNode({ $type: 3, $source: 2 } as never)).toBe(false);
	});
});

describe('the kind guards of an engine', () => {
	it('accept a node of the language by its kind, and pass the extra arguments through', async () => {
		const fake = fakeLanguage('fake');
		const a = await engineOf(fake);
		const b = await engineOf(fake);
		expect(a.is.leaf(b.build.leaf('x'))).toBe(true);
		expect(a.is.leaf(b.build.group())).toBe(false);
		expect(a.is.kind(a.build.group(), 3)).toBe(true);
		expect(a.is.kind(a.build.group(), 1)).toBe(false);
	});

	it('reject a node of another language whose kind id matches', async () => {
		const a = await engineOf(fakeLanguage('fake'));
		const other = await engineOf(fakeLanguage('other'));
		const foreign = other.build.leaf('x');
		expect(foreign.$type).toBe(1);
		expect(other.is.leaf(foreign)).toBe(true);
		expect(a.is.leaf(foreign)).toBe(false);
		expect(a.is.kind(other.build.group(), 3)).toBe(false);
		expect(other.is.expression(foreign)).toBe(true);
		expect(a.is.expression(foreign)).toBe(false);
		expect(a.is.expression(a.build.leaf('y'))).toBe(true);
	});

	it('reject every value that carries no engine', async () => {
		const engine = await engineOf(fakeLanguage('fake'));
		const unbranded = withMethods({ $type: 1, $text: 'x', $source: 2 } as unknown as AnyUntypedNode);
		for (const value of [unbranded, { $type: 1 }, 'x', 1, null, undefined]) {
			expect(engine.is.leaf(value)).toBe(false);
		}
	});

	it('still accept the nodes of a disposed engine', async () => {
		const engine = await engineOf(fakeLanguage('fake'));
		const built = engine.build.leaf('x');
		engine.dispose();
		expect(engine.is.leaf(built)).toBe(true);
	});

	it('are frozen', async () => {
		const engine = await engineOf(fakeLanguage('fake'));
		expect(() => {
			engine.is.leaf = () => true;
		}).toThrow(TypeError);
	});
});
