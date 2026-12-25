import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { updateDraft, withDraft } from '../../common/src/with-draft.ts';
import rust from '../src/index.ts';
import { constructions, records, type Engine } from './constructions.mts';

const source = 'fn f() {\n    x();\n}\n';
const text = '{\n    x();\n}';

type Block = { statements(): readonly unknown[]; readonly $with: { statements(...items: unknown[]): Block } };

const live = (engine: Engine): number => engine.diagnostics.arenaMemory?.()?.live ?? 0;
const blockOf = (engine: Engine): Block => (engine.parse(source).statements()[0] as unknown as { body(): Block }).body();
const rebuilt = (block: Block): Block => block.$with.statements(...block.statements());
const rendered = (engine: Engine, node: unknown): string => engine.render(node as never).toString();
const dispose = (node: unknown): void => (node as Disposable)[Symbol.dispose]();
const fnOf = (engine: Engine, name: string) => engine.build.functionItem({ name: engine.build.identifier(name), parameters: engine.build.parameters(), body: engine.build.block() });
const update = (node: unknown, callback: (draft: any) => void): void => updateDraft(node as never, (draft) => callback(draft));
const emptied = (node: unknown): void => update(node, (draft) => void (draft.statements = []));
const renamed =
	(name: string) =>
	(draft: any): void =>
		void (draft.name = name);

describe.each(constructions)('a commit scope of an engine building %s', (construction, engine) => {
	const inArena = construction === 'records';

	// A released root can't be changed or placed. In arena storage it can't be read either; in object storage it reads on.
	function expectReleased(node: unknown, printed: string): void {
		expect(() => emptied(node)).toThrow(/was released/);
		if (inArena) expect(() => rendered(engine, node)).toThrow(/was released/);
		else expect(rendered(engine, node)).toBe(printed);
	}

	const opened = async (): Promise<Engine> => (await createEngine(rust, { nodeStorage: inArena ? 'arena' : 'object' })) as never as Engine;

	it('releases what was built or edited inside it when it closes', () => {
		const before = live(engine);
		let edited: Block;
		let built: unknown;
		let child: unknown;
		{
			using _scope = engine.scope();
			edited = rebuilt(blockOf(engine));
			built = engine.build.block({ statements: [fnOf(engine, 'y')] });
			child = (built as Block).statements()[0];
			if (inArena) expect(live(engine)).toBeGreaterThan(before);
		}
		expectReleased(edited, text);
		expectReleased(built, '{\n    fn y() {}\n}');
		expect(() => update(child, () => {})).toThrow(/was released/);
		expect(() => engine.build.block({ statements: [child as never] })).toThrow(/was released/);
		expect(live(engine)).toBe(before);
	});

	it('leaves a tree made before it opened to its caller, with what was placed in it inside', () => {
		const before = live(engine);
		const outer = engine.build.block({ statements: [fnOf(engine, 'a')] });
		let made: Block;
		let placed: unknown;
		{
			using _scope = engine.scope();
			made = rebuilt(outer as never);
			placed = fnOf(engine, 'b');
			update(outer, (draft) => draft.statements.push(placed));
			update(made, (draft) => draft.statements.pop());
		}
		expectReleased(made, '{}');
		expect(rendered(engine, placed)).toBe('fn b() {}');
		update(placed, renamed('c'));
		expect((outer as unknown as Block).statements().map((statement) => rendered(engine, statement))).toEqual(['fn a() {}', 'fn c() {}']);
		dispose(outer);
		expect(live(engine)).toBe(before);
	});

	it('gives a node built inside it a copy of one built before it', () => {
		const before = live(engine);
		const outer = fnOf(engine, 'a');
		let holder: unknown;
		{
			using _scope = engine.scope();
			holder = engine.build.block({ statements: [outer] });
			expect((holder as Block).statements()[0]).not.toBe(outer);
		}
		expectReleased(holder, '{\n    fn a() {}\n}');
		update(outer, renamed('b'));
		expect(rendered(engine, outer)).toBe('fn b() {}');
		dispose(outer);
		expect(live(engine)).toBe(before);
	});

	it('releases only its own nodes, leaving those of the scope around it', () => {
		using _outer = engine.scope();
		const first = rebuilt(blockOf(engine));
		let second: Block;
		{
			using _inner = engine.scope();
			second = rebuilt(blockOf(engine));
		}
		expectReleased(second, text);
		emptied(first);
		expect(rendered(engine, first)).toBe('{}');
	});

	it('refuses to close while a scope opened inside it is open, releasing nothing, and closes once that one has', () => {
		const before = live(engine);
		const outer = engine.scope();
		const edited = rebuilt(blockOf(engine));
		const inner = engine.scope();
		expect(() => outer[Symbol.dispose]()).toThrow(/is still open: close scope \d+ first/);
		update(edited, () => {});
		inner[Symbol.dispose]();
		outer[Symbol.dispose]();
		outer[Symbol.dispose]();
		expectReleased(edited, text);
		expect(live(engine)).toBe(before);
	});

	it('releases what a $with made while another one read its input', () => {
		const before = live(engine);
		const outer = fnOf(engine, 'g');
		const made: unknown[] = [];
		{
			using _scope = engine.scope();
			const items = new Proxy([fnOf(engine, 'i')], {
				get: (target, key, receiver) => {
					if (key === '0') made.push(outer.$with.name(engine.build.identifier('x')), withDraft(outer as never, renamed('y')));
					return Reflect.get(target, key, receiver);
				}
			});
			(engine.build.block() as unknown as Block).$with.statements(items);
		}
		expect(made.length).toBeGreaterThan(0);
		for (const [n, node] of made.entries()) {
			expect(() => update(node, renamed('z'))).toThrow(/was released/);
			if (!inArena) expect(rendered(engine, node)).toBe(n % 2 === 0 ? 'fn x() {}' : 'fn y() {}');
		}
		dispose(outer);
		expect(live(engine)).toBe(before);
	});

	it.each<[title: string, holder: () => unknown]>([
		['a parsed node', () => blockOf(engine)],
		['a leaf of a parsed node', () => (engine.parse(source).statements()[0] as unknown as { name(): unknown }).name()],
		['a built node', () => fnOf(engine, 'a')]
	])('refuses a comment made inside it on a side of %s once it has closed', (_, holderOf) => {
		let comment: unknown;
		{
			using _scope = engine.scope();
			comment = engine.build.blockComment(engine.build.blockCommentRegular(' c '));
		}
		const holder = holderOf() as { readonly $trivia: { leading(...entries: unknown[]): unknown } };
		const printed = rendered(engine, holder);
		expect(() => holder.$trivia.leading(comment)).toThrow(/was released/);
		expect(rendered(engine, holder)).toBe(printed);
	});

	it('releases the comment written through a leaf a holder made inside it holds', () => {
		const before = live(engine);
		{
			using _scope = engine.scope();
			fnOf(engine, 'x').name().$trivia.trailing(engine.build.blockComment('/* c */'));
		}
		expect(live(engine)).toBe(before);
	});

	it('stays open when a build inside it throws, the build rolled back on its own', () => {
		const before = live(engine);
		let edited: Block;
		{
			using _scope = engine.scope();
			edited = rebuilt(blockOf(engine));
			const statement = fnOf(engine, 'y');
			dispose(statement);
			expect(() => engine.build.block({ statements: [statement] })).toThrow(/was released/);
			update(edited, () => {});
			expect(rendered(engine, edited)).toBe(text);
		}
		expectReleased(edited, text);
		expect(live(engine)).toBe(before);
	});

	it('does nothing when it closes after its engine was disposed', async () => {
		const own = await opened();
		const scope = own.scope();
		rebuilt(blockOf(own));
		own.dispose();
		expect(() => scope[Symbol.dispose]()).not.toThrow();
		expect(() => own.scope()).toThrow(/engine disposed/);
	});

	it('refuses to open from an input getter while a build is running, so a build rolled back leaves every scope as it opened', async () => {
		let refusal: unknown;
		using own = await opened();
		const { build } = own;
		build.binaryExpression({
			left: build.identifier('a'),
			operator: '+',
			get right() {
				try {
					own.scope();
				} catch (error) {
					refusal = error;
				}
				return build.identifier('b');
			}
		});
		expect(String(refusal)).toMatch(/while a build is running/);
		const before = live(own);
		{
			using _scope = own.scope();
			rebuilt(blockOf(own));
		}
		expect(live(own)).toBe(before);
	});

	it('refuses to close from an input getter while a build is running, and closes after it', async () => {
		using own = await opened();
		const { build } = own;
		const before = live(own);
		const scope = own.scope();
		let refusal: unknown;
		const sum = build.binaryExpression({
			left: build.identifier('a'),
			operator: '+',
			get right() {
				try {
					scope[Symbol.dispose]();
				} catch (error) {
					refusal = error;
				}
				return build.identifier('b');
			}
		});
		expect(String(refusal)).toMatch(/closed while a build is running/);
		scope[Symbol.dispose]();
		expect(() => update(sum, () => {})).toThrow(/was released/);
		expect(live(own)).toBe(before);
	});

	it('releases a parsed root when it closes, and with it every view of its tree', () => {
		let root: ReturnType<Engine['parse']>;
		let child: unknown;
		{
			using _scope = engine.scope();
			root = engine.parse(source);
			child = root.statements()[0];
			expect(rendered(engine, root)).toBe(source);
		}
		expectReleased(root, source);
		expect(() => update(child, () => {})).toThrow(/was released/);
	});

	it('passes over a root released inside it', () => {
		const scope = engine.scope();
		engine.release(engine.parse(source) as never);
		engine.release(fnOf(engine, 'a'));
		expect(() => scope[Symbol.dispose]()).not.toThrow();
	});

	it('leaves a root parsed before it opened to its caller', () => {
		const root = engine.parse(source);
		{
			using _scope = engine.scope();
			engine.parse(source);
		}
		emptied(root);
		expect(rendered(engine, root)).toBe('\n');
		engine.release(root as never);
	});

	it('releases each root made inside it that stands nowhere, however many it made and placed', () => {
		const before = live(engine);
		const outer = engine.build.block({ statements: [] });
		const [placed, loose]: [unknown[], unknown[]] = [[], []];
		{
			using _scope = engine.scope();
			for (let n = 0; n < 3000; n++) (n % 3 === 0 ? loose : placed).push(fnOf(engine, `s${n}`));
			update(outer, (draft) => draft.statements.push(...placed));
		}
		for (const statement of [loose[0], loose[500], loose.at(-1)]) expect(() => update(statement, () => {})).toThrow(/was released/);
		expect([placed[0], placed[1000], placed.at(-1)].map((statement) => rendered(engine, statement))).toEqual(['fn s1() {}', 'fn s1501() {}', 'fn s2999() {}']);
		update(placed[1000], renamed('t'));
		expect((outer as unknown as Block).statements().map((statement) => rendered(engine, statement)).slice(999, 1002)).toEqual(['fn s1499() {}', 'fn t() {}', 'fn s1502() {}']);
		dispose(outer);
		expect(live(engine)).toBe(before);
	});
});

describe('a node that can only be read, in object storage', () => {
	type File = { statements(): readonly any[]; readonly $with: { statements(...items: unknown[]): unknown } };
	const text = 'fn a(x: T) {\n    y();\n}\nfn b() {}\n';

	const pasts: Readonly<Record<string, (engine: Engine) => File>> = {
		'was released': (engine) => {
			const file = engine.parse(text) as unknown as File;
			dispose(file);
			return file;
		},
		'was made in a scope that closed': (engine) => {
			using _scope = engine.scope();
			return engine.build.sourceFile({ statements: [...engine.parse(text).statements()] } as never) as unknown as File;
		},
		'a render callback returned': (engine) => {
			let file: File | undefined;
			engine.render(() => (file = engine.parse(text) as unknown as File) as never)[Symbol.dispose]();
			return file!;
		}
	};

	const edits: Readonly<Record<string, (file: File, engine: Engine) => unknown>> = {
		'its own children in another order': (file) => file.$with.statements(...file.statements().toReversed()),
		'one of them, and a changed copy of the other': (file, engine) => file.$with.statements(file.statements()[1], file.statements()[0].$with.name(engine.build.identifier('z'))),
		'a draft of a child': (file) => withDraft(file as never, (draft: any) => void (draft.statements[0].name = 'z')),
		'a draft of a child of a child': (file) => withDraft(file as never, (draft: any) => void draft.statements[0].body.statements.pop()),
		'a draft that takes one out': (file) => withDraft(file as never, (draft: any) => void draft.statements.shift()),
		"a draft of a child's side": (file, engine) => withDraft(file as never, (draft: any) => draft.statements[1].$trivia.with({ leading: [engine.build.blockComment(engine.build.blockCommentRegular(' c '))] }))
	};

	it.each(Object.entries(pasts))('gives a changed copy of itself like any other, when it %s', async (_, pastOf) => {
		const engine = (await createEngine(rust, { nodeStorage: 'object' })) as never as Engine;
		for (const [title, edit] of Object.entries(edits)) expect([title, rendered(engine, edit(pastOf(engine), engine))]).toEqual([title, rendered(engine, edit(engine.parse(text) as unknown as File, engine))]);
		const past = pastOf(engine);
		expect(() => engine.build.block({ statements: [past.statements()[0]] })).toThrow(/can be read|belongs to what a callback/);
		expect(() => (engine.parse(text) as unknown as File).$with.statements(past.statements()[0])).toThrow(/can be read|belongs to what a callback/);
		expect(() => past.$with.statements(pastOf(engine).statements()[0])).toThrow(/can be read|belongs to what a callback/);
		engine.dispose();
	});
});

describe('a commit scope under record construction', () => {
	it('closes over a node released inside it whose chunk then freed', async () => {
		using engine = (await createEngine(rust)) as never as Engine;
		const { build } = engine;
		const chunks = (): number => engine.diagnostics.arenaMemory!()!.chunks;
		const operand = () => build.binaryExpression({ left: build.identifier('a'), operator: '+', right: build.identifier('b') });
		const before = live(engine);
		{
			using _scope = engine.scope();
			const node = operand();
			const held = chunks();
			for (let n = 0; n < 10_000 && chunks() === held; n++) engine.release(operand());
			expect(chunks()).toBeGreaterThan(held);
			engine.release(node);
		}
		expect(live(engine)).toBe(before);
	});

	it('frees the source of a root parsed inside it', () => {
		const before = records.diagnostics.arenaMemory!()!.chunks;
		{
			using _scope = records.scope();
			records.parse(source.repeat(4000));
		}
		expect(records.diagnostics.arenaMemory!()!.chunks - before).toBeLessThan(100_000);
	});
});
