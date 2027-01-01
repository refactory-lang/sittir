import { describe, it, expect } from 'vitest';
import { createEngine } from '../src/create-engine.ts';
import { languageGuards } from '../src/language.ts';
import { createRenderHandle } from '../src/engine.ts';
import { liveEngineCount } from '../src/engine-census.ts';

const writesNoFile = (): never => {
	throw new Error('a fake engine writes no file');
};

interface FakeRenderOptions {
	readonly indent?: string;
}

type NamespaceLoader = () => Promise<object>;

function fakeLanguage(name = 'fake', loaders: { readonly default?: NamespaceLoader; readonly strict?: NamespaceLoader } = {}) {
	let loads = 0;
	let slotLoads = 0;
	const created: (FakeRenderOptions | undefined)[] = [];
	const natives: { readonly disposed: boolean; readonly released: readonly { readonly text?: string }[]; dispose: () => void }[] = [];
	const loose = {
		leaf: (text: string) => ({ $type: 1, text }),
		number: { bigint: (v: bigint) => ({ $type: 2, text: String(v) }) }
	};
	const strict = {
		leaf: (text: string) => ({ $type: 1, text, strict: true }),
		number: { bigint: (v: bigint) => ({ $type: 2, text: String(v), strict: true }) }
	};
	const hooks = {
		name,
		renderModuleHash: 'hash',
		namespaces: {
			default: loaders.default ?? (async () => loose),
			strict: loaders.strict ?? (async () => strict)
		},
		draftBuilders: async () => ({}),
		setters: async () => ({}),
		resolveSlot: async () => {
			slotLoads++;
			return (_kind: number, _slot: string, value: unknown) => value;
		},
		trivia: { kindName: () => undefined, kinds: new Set<string>(), innerGaps: {} },
		rootKinds: [1],
		createNative: (opts?: { options?: FakeRenderOptions }) => {
			created.push(opts?.options);
			let disposed = false;
			const released: { readonly text?: string }[] = [];
			const native = {
				released,
				release: (node: { readonly text?: string }) => void released.push(node),
				render: (n: { text?: string }, call?: FakeRenderOptions) =>
					createRenderHandle(
						() => `${call?.indent ?? opts?.options?.indent ?? ''}${n.text ?? ''}`,
						writesNoFile,
						writesNoFile
					),
				parseAndRead: (s: string) => ({ root: { $type: 1, text: s }, tree: { source: s } }),
				dispose: () => {
					disposed = true;
				},
				get disposed() {
					return disposed;
				}
			};
			natives.push(native);
			return native;
		},
		objects: async () => ({ view: (data: object, handle: { readonly current: object }) => ({ ...data, shownIn: handle.current }), viewRead: (data: object) => data, nativeSlot: () => undefined })
	};
	return {
		language: {
			name,
			is: {},
			kinds: { Leaf: 1 },
			load: async () => {
				loads++;
				return hooks;
			}
		},
		loads: () => loads,
		slotLoads: () => slotLoads,
		created,
		natives
	};
}

const OBJECT = { nodeStorage: 'object' } as const;

const engineOf = async (options?: object, f = fakeLanguage()) =>
	(await createEngine(f.language as never, { ...OBJECT, ...options } as never)) as any;

describe('createEngine', () => {
	it('loads what a slot of a draft calls for an engine with the default builders alone', async () => {
		const f = fakeLanguage();
		await engineOf({ api: 'strict' }, f);
		expect(f.slotLoads()).toBe(0);
		await engineOf({}, f);
		expect(f.slotLoads()).toBe(1);
	});

	it('loads a language once', async () => {
		const f = fakeLanguage();
		await createEngine(f.language as never, OBJECT as never);
		await createEngine(f.language as never, OBJECT as never);
		expect(f.loads()).toBe(1);
	});

	it('does not cache a failed load, and rejects with the cause', async () => {
		const cause = new Error('native binding missing');
		let attempts = 0;
		const broken = {
			name: 'broken',
			load: async () => {
				attempts++;
				throw cause;
			}
		};
		await expect(createEngine(broken as never)).rejects.toMatchObject({
			message: 'failed to load language "broken"',
			cause
		});
		await expect(createEngine(broken as never)).rejects.toMatchObject({ cause });
		expect(attempts).toBe(2);
	});

	it('exposes the language, and the guards and kinds of the language', async () => {
		const e = await engineOf();
		expect(e.language.name).toBe('fake');
		expect(e.renderModuleHash).toBe('hash');
		expect(e.kinds).toEqual({ Leaf: 1 });
	});

	it('builds through nested variant builders, from the namespace its api names', async () => {
		const e = await engineOf();
		expect(String(e.render(e.build.number.bigint(1n)))).toBe('1');
		expect(e.build.leaf('a')).not.toHaveProperty('strict');
		const s = await engineOf({ api: 'strict' });
		expect(s.build.leaf('a')).toMatchObject({ strict: true });
		expect(s.build.number.bigint(1n)).toMatchObject({ strict: true });
	});

	it('loads only the builder namespace its api names', async () => {
		const cause = new Error('namespace not built');
		const refuse = (): Promise<object> => {
			throw cause;
		};
		const looseOnly = fakeLanguage('looseOnly', { strict: refuse });
		expect((await engineOf(undefined, looseOnly)).build.leaf('a')).toMatchObject({ text: 'a' });
		await expect(engineOf({ api: 'strict' }, looseOnly)).rejects.toMatchObject({
			message: 'failed to load the strict builder namespace of language "looseOnly"',
			cause
		});
		const strictOnly = fakeLanguage('strictOnly', { default: refuse });
		expect((await engineOf({ api: 'strict' }, strictOnly)).build.leaf('a')).toMatchObject({ strict: true });
		await expect(engineOf(undefined, strictOnly)).rejects.toMatchObject({
			message: 'failed to load the default builder namespace of language "strictOnly"',
			cause
		});
	});

	it('maps the render option onto the native engine options', async () => {
		const f = fakeLanguage();
		await createEngine(f.language as never, { ...OBJECT, render: { indent: '>' } } as never);
		expect(f.created).toEqual([{ indent: '>' }]);
	});

	it('renders a build callback', async () => {
		const e = await engineOf({ render: { indent: '>' } });
		expect(String(e.render((b: any) => b.leaf('a')))).toBe('>a');
	});

	it('resolves flat per-call render options over the engine options', async () => {
		const e = await engineOf({ render: { indent: '>' } });
		expect(String(e.render(e.build.leaf('a'), { indent: '#' }))).toBe('#a');
	});

	it('two engines of one language share no state', async () => {
		const f = fakeLanguage();
		const a = await engineOf({ render: { indent: 'A' } }, f);
		const b = await engineOf({ render: { indent: 'B' } }, f);
		expect(String(a.render(a.build.leaf('n')))).toBe('An');
		expect(String(b.render(b.build.leaf('n')))).toBe('Bn');
	});

	it('parses through the native engine and shows the root as a node of the engine', async () => {
		const e = await engineOf();
		const { shownIn, ...root } = e.parse('src');
		expect([shownIn === e, root]).toEqual([true, { $type: 1, text: 'src' }]);
	});

	it('disposes its native engine', async () => {
		const f = fakeLanguage();
		const e = await engineOf(undefined, f);
		expect(f.natives.map((n) => n.disposed)).toEqual([false]);
		e.dispose();
		expect(f.natives.map((n) => n.disposed)).toEqual([true]);
	});

	it('counts the engine closed even when its native dispose throws', async () => {
		const f = fakeLanguage();
		const before = liveEngineCount();
		const e = await engineOf(undefined, f);
		expect(liveEngineCount()).toBe(before + 1);
		f.natives[0]!.dispose = () => {
			throw new Error('native dispose failed');
		};
		expect(() => e.dispose()).toThrow('native dispose failed');
		expect(liveEngineCount()).toBe(before);
		expect(() => e.dispose()).toThrow('native dispose failed');
		expect(liveEngineCount()).toBe(before);
	});

	it.each([false, true])('disposes its native engine when a using scope exits (throws: %s)', async (throws) => {
		const f = fakeLanguage();
		const leaveScope = async () => {
			using engine = await engineOf(undefined, f);
			expect(engine.build.leaf('inside').text).toBe('inside');
			expect(f.natives.map((n) => n.disposed)).toEqual([false]);
			if (throws) throw new Error('scope error');
		};
		if (throws) await expect(leaveScope()).rejects.toThrow('scope error');
		else await leaveScope();
		expect(f.natives.map((n) => n.disposed)).toEqual([true]);
	});

	it('throws on a rendered handle used after disposal', async () => {
		const e = await engineOf();
		const r = e.render(e.build.leaf('a'));
		expect(r.toString()).toBe('a');
		r[Symbol.dispose]();
		expect(() => r.toString()).toThrow('rendered text disposed');
		expect(() => r.print()).toThrow('rendered text disposed');
		expect(() => r.save('/dev/null')).toThrow('rendered text disposed');
	});

	it('accepts interceptor options', async () => {
		const f = fakeLanguage();
		await expect(createEngine(f.language as never, { ...OBJECT, intercept: [{}] } as never)).resolves.toBeDefined();
		await expect(createEngine(f.language as never, { ...OBJECT, api: 'default', intercept: [] } as never)).resolves.toBeDefined();
	});

	it('refuses a portable surface for a language whose grammar has no bindings', async () => {
		const f = fakeLanguage();
		await expect(createEngine(f.language as never, { api: 'portable' } as never)).rejects.toThrow(
			'language "fake" has no portable surface: its grammar has no bindings'
		);
	});

	const portableLanguage = async () => {
		const f = fakeLanguage();
		const hooks = await f.language.load();
		const expression = (value: unknown): boolean => value === 1;
		const kinds = { expression: { $path: 'expression' } };
		const language = { ...f.language, kinds: { ...f.language.kinds, portable: kinds }, is: {} };
		language.is = languageGuards(() => ({}), language, () => ({ portable: { expression } }));
		const carry = { reason: 'unclaimed' };
		const portableModules = {
			build: async () => ({ expression: ({ text }: { readonly text: string }) => ({ $type: 1, text }) }),
			project: async () => (node: { readonly $type: number; readonly text: string }, carried?: (node: object, carry: object) => void) => {
				if (node.text === 'kept') carried?.(node, carry);
				return node.text === 'kept' ? node : { $path: 'expression', text: node.text };
			},
			structures: async () => (guards: object, kinds: object) => ({ is: Object.freeze({ ...guards, structured: true }), kinds })
		};
		Object.assign(hooks, { portableModules });
		return { f, kinds, expression, carry, engine: (await createEngine(language as never, { ...OBJECT, api: 'portable' } as never)) as any };
	};

	it("makes a portable surface of the language's generated modules, the language's portable kinds and guards, and nothing it does not implement", async () => {
		const { kinds, expression, engine } = await portableLanguage();
		expect(Object.keys(engine).sort()).toEqual(
			['build', 'dispose', 'is', 'isNode', 'kinds', 'language', 'options', 'parse', 'project', 'release', 'render', 'renderModuleHash', 'rootKinds', 'scope', 'trivia', 'withFeatures'].sort()
		);
		expect(Object.isFrozen(engine)).toBe(true);
		expect(engine.kinds).toBe(kinds);
		expect([engine.is.expression, engine.is.structured]).toEqual([expression, true]);
	});

	it('parses into the projection, projects a node, builds through the generated function at a path and renders what it built', async () => {
		const { carry, engine } = await portableLanguage();
		expect(engine.parse('a')).toEqual({ $path: 'expression', text: 'a' });
		const node = engine.build.expression({ text: 'b' });
		expect(engine.project(node)).toEqual({ $path: 'expression', text: 'b' });
		expect(engine.render(node).toString()).toBe('b');
		const seen: unknown[] = [];
		const kept = engine.build.expression({ text: 'kept' });
		expect(engine.project(kept, (held: unknown, why: unknown) => seen.push([held, why]))).toBe(kept);
		expect(seen).toEqual([[kept, carry]]);
	});

	it('releases the root of a parse once it is projected, and leaves the release of a build to its caller', async () => {
		const { f, engine } = await portableLanguage();
		engine.parse('a');
		expect(f.natives[0]!.released).toMatchObject([{ text: 'a' }]);
		const node = engine.build.expression({ text: 'b' });
		expect(f.natives[0]!.released).toHaveLength(1);
		engine.release(node);
		expect(f.natives[0]!.released[1]).toBe(node);
	});

	it('closes its native engine when disposed', async () => {
		const { f, engine } = await portableLanguage();
		{
			using _engine = engine;
		}
		expect(f.natives.map((native) => native.disposed)).toEqual([true]);
	});

	it('names the language whose portable modules fail to load', async () => {
		const f = fakeLanguage();
		Object.assign(await f.language.load(), { portableModules: { build: async () => Promise.reject(new Error('gone')), project: async () => () => undefined, structures: async () => (guards: object, kinds: object) => ({ is: guards, kinds }) } });
		await expect(createEngine(f.language as never, { ...OBJECT, api: 'portable' } as never)).rejects.toThrow('failed to load the portable modules of language "fake"');
	});

	it('rejects reads on a backend without a native file reader', async () => {
		const e = await engineOf();
		await expect(e.read('a')).rejects.toThrow('engine.read needs a native file reader');
	});

	it('does not expose the retired whole-file edit callback', async () => {
		const e = await engineOf();
		expect(e).not.toHaveProperty('edit');
	});
});
