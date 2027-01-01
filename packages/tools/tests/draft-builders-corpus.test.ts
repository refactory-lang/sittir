// Every builder call the factory validator makes from the corpus, on every
// grammar and through both the raw and the `ir` surface, is made in a draft
// session too, with the same arguments. The two agree on what they refuse, and
// what the draft stages has the kind, the slots and the text of the node the
// ordinary builder makes. Each node a staged slot holds is one the caller
// passed: a child the builder made itself is staged as well, so no default,
// hoisted or coerced child reaches an ordinary builder. The engine checks no
// structure at run time here: that check takes a finished node, so it is no
// part of what a draft builder refuses.
//
// Each call is made once more with a draft's view in place of every node it is
// given, and stages the same: a part of a draft is taken as the node it is, a
// list included, though a draft shows a list as an array.
import { afterAll, describe, expect, it, vi } from 'vitest';
import { isNode, snapshotOf, storedSlotValues, withOptions } from '@semmetree/common/utils';
import { FULL_PIPELINE_TIMEOUT } from '@semmetree/model/timeouts';
import { editorOf, type DraftEditors } from '../../common/src/engine-scope.ts';
import { DraftNode, type DraftSession } from '../../common/src/draft.ts';
import { DraftEdit } from '../../common/src/with-draft.ts';
import { structureOf } from '../../../examples/helpers.ts';

type Call = (...args: never[]) => unknown;

interface Compared {
	calls: number;
	withParts: number;
	readonly kinds: Set<number>;
	readonly differ: Map<string, string>;
}

const compared: Compared = { calls: 0, withParts: 0, kinds: new Set(), differ: new Map() };

const fixed = (value: unknown): unknown => (value === undefined || value === false ? undefined : value);

function passed(value: unknown, into: Set<unknown>): Set<unknown> {
	if (value === null || typeof value !== 'object' || into.has(value)) return into;
	into.add(value);
	for (const child of isNode(value) ? storedSlotValues(value).map(([, held]) => held) : Object.values(value)) passed(child, into);
	return into;
}

function asParts(value: unknown, partOf: (node: object) => unknown): unknown {
	if (value === null || typeof value !== 'object') return value;
	if (isNode(value)) return partOf(value);
	if (Array.isArray(value)) return value.map((item) => asParts(item, partOf));
	return Object.getPrototypeOf(value) === Object.prototype ? Object.fromEntries(Object.entries(value).map(([key, held]) => [key, asParts(held, partOf)])) : value;
}

function stagedStructure(session: DraftSession, value: unknown, given: ReadonlySet<unknown>, escaped: unknown[]): unknown {
	const part = session.partOf(value);
	if (part !== undefined) return part.base.form === 'node' ? structureOf(snapshotOf(part.base.stored.node)) : part.kind;
	if (Array.isArray(value)) return value.map((item) => stagedStructure(session, item, given, escaped));
	if (!(value instanceof DraftNode)) {
		if (typeof value !== 'object' || value === null) return value;
		if (!given.has(value)) escaped.push(value);
		return structureOf(snapshotOf(value));
	}
	const data = session.dataOf(value);
	const { kind } = data;
	if (data.form === 'leaf') return { $type: kind, $text: data.text };
	if (data.form === 'options') return structureOf(snapshotOf(withOptions(data.node, data.options)));
	compared.kinds.add(kind);
	const held = Object.entries(data.slots).filter(([, stored]) => fixed(stored) !== undefined);
	return Object.fromEntries([['$type', kind], ...held.map(([key, stored]) => [key, stagedStructure(session, stored, given, escaped)])]);
}

const sorted = (_: string, value: unknown): unknown =>
	value !== null && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))) : value;
const spelled = (structure: unknown): string => JSON.stringify(structure, sorted);

const attempt = (run: () => unknown): { readonly made?: unknown; readonly refused?: string } => {
	try {
		return { made: run() };
	} catch (error) {
		return { refused: (error as Error).message };
	}
};

const editors = new WeakMap<object, DraftEditors>();
const editorsOf = (engine: object): DraftEditors => {
	const known = editors.get(engine);
	if (known !== undefined) return known;
	const opened = editorOf((engine as { parse(source: string): object }).parse(''));
	editors.set(engine, opened);
	return opened;
};

function comparing<T>(engine: object, ordinary: T, table: unknown, path: string): T {
	return new Proxy(ordinary as object, {
		get: (_, name) => {
			const member = Reflect.get(ordinary as object, name) as unknown;
			const plain = Reflect.get(table as object, name) as unknown;
			if (typeof name === 'symbol' || (typeof plain !== 'object' && typeof plain !== 'function') || plain === null) return member;
			return comparing(engine, member, plain, `${path}.${name}`);
		},
		apply: (_, self, args: unknown[]) => {
			const { session, handle } = editorsOf(engine).open();
			const given = passed(args, new Set());
			const draft = attempt(() => session.build(table as Call, self, args));
			const escaped: unknown[] = [];
			const staged = draft.refused === undefined ? spelled(stagedStructure(session, draft.made, given, escaped)) : undefined;
			let parts = 0;
			const shown = asParts(args, (node) => (parts++, new DraftEdit(handle, session, node as never).draft)) as unknown[];
			if (parts > 0) {
				compared.withParts += 1;
				const again = attempt(() => session.build(table as Call, self, shown));
				const outcome = again.refused === undefined ? spelled(stagedStructure(session, again.made, given, [])) : `refused: ${again.refused}`;
				const expected = staged ?? `refused: ${draft.refused}`;
				if (outcome !== expected) compared.differ.set(`${path} given parts`, `parts: ${outcome.slice(0, 300)} | nodes: ${expected.slice(0, 300)}`);
			}
			const built = attempt(() => Reflect.apply(ordinary as Call, self, args) as unknown);
			compared.calls += 1;
			if (escaped.length > 0) compared.differ.set(path, `an ordinary builder made ${spelled(structureOf(snapshotOf(escaped[0] as object))).slice(0, 200)}`);
			else if (built.refused !== draft.refused) compared.differ.set(path, `draft: ${draft.refused ?? 'accepts'} | ordinary: ${built.refused ?? 'accepts'}`);
			else if (built.refused === undefined) {
				const node = built.made;
				const ordinaryStructure = spelled(isNode(node) ? structureOf(snapshotOf(node)) : node);
				if (ordinaryStructure !== staged) compared.differ.set(path, `draft: ${staged?.slice(0, 300)} | ordinary: ${ordinaryStructure.slice(0, 300)}`);
			}
			if (built.refused !== undefined) throw new Error(built.refused);
			return built.made;
		}
	}) as T;
}

vi.mock('@semmetree/common/engine', async (original) => {
	const real = await original<typeof import('@semmetree/common/engine')>();
	return { ...real, scopeBuilders: <T extends object>(engine: object, table: T): T => comparing(engine, real.scopeBuilders(engine, table), table, '') };
});

vi.mock('@semmetree/common', async (original) => {
	const real = await original<typeof import('@semmetree/common')>();
	const createEngine = (language: never, options: object): unknown => real.createEngine(language, { ...options, verifyStructure: 'compileTimeOnly' });
	return { ...real, createEngine };
});

const { disposeNativeEngines, useValidationNodeStorage } = await import('../src/validate/common.ts');
const { validateFactoryStorage } = await import('../src/validate/factory-storage.ts');

afterAll(disposeNativeEngines);

useValidationNodeStorage('object');

describe.each(['rust', 'typescript', 'python', 'go', 'java', 'csharp', 'regex', 'scm'])('the %s corpus, built in a draft', (grammar) => {
	it.each(['raw', 'ir'] as const)(
		'stages what the ordinary builder makes, through the %s surface',
		async (surface) => {
			compared.calls = compared.withParts = 0;
			compared.kinds.clear();
			compared.differ.clear();
			await validateFactoryStorage(grammar, 'native', { surface });
			expect(compared.calls).toBeGreaterThan(0);
			expect(compared.withParts).toBeGreaterThan(0);
			expect(Object.fromEntries(compared.differ)).toEqual({});
		},
		FULL_PIPELINE_TIMEOUT
	);
});
