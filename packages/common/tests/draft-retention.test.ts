import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { EXPIRED_VIEW } from '../src/handle.ts';

function counts<T>(fixture: string): T {
	const out = execFileSync(process.execPath, ['--expose-gc', '--import', 'tsx', fileURLToPath(new URL(`./fixtures/${fixture}`, import.meta.url))], {
		cwd: fileURLToPath(new URL('..', import.meta.url)),
		encoding: 'utf8',
		env: { ...process.env, SMTREE_BACKEND: 'native' }
	});
	return JSON.parse(out.trim().split('\n').at(-1) ?? '') as T;
}

it('nothing a draft callback keeps holds its engine once the callback has ended, in either storage', () => {
	const { engines, counted } = counts<{ readonly engines: number; readonly counted: Readonly<Record<string, Readonly<Record<string, number>>>> }>('draft-retention.mts');
	expect(Object.keys(counted)).toEqual(['object', 'arena']);
	for (const [storage, kept] of Object.entries(counted)) {
		const { 'an ordinary builder': control, ...ofCallback } = kept;
		expect(control, storage).toBe(engines);
		expect(Object.entries(ofCallback).filter(([, alive]) => alive > 0), storage).toEqual([]);
	}
}, 120_000);

interface UpdateCounts {
	readonly trees: number;
	readonly counted: Readonly<Record<string, Readonly<Record<string, number>>>>;
	readonly replaced: Readonly<Record<string, number>>;
	readonly released: Readonly<Record<string, number>>;
	readonly errors: Readonly<Record<string, number>>;
	readonly edited: Readonly<Record<string, number>>;
	readonly unreleased: Readonly<Record<string, number>>;
	readonly noted: Readonly<Record<string, number>>;
}

let updateCounts: UpdateCounts | undefined;
const updated = (): UpdateCounts => (updateCounts ??= counts<UpdateCounts>('update-retention.mts'));

it('a view holds neither its root nor what else was read of the tree, and an updated root no view it replaced, in either storage', () => {
	const { trees, counted } = updated();
	expect(Object.keys(counted)).toEqual(['object', 'arena']);
	for (const [storage, { control, ...kept }] of Object.entries(counted)) {
		expect(control, storage).toBe(trees);
		expect(Object.entries(kept).filter(([, alive]) => alive! > 0), storage).toEqual([]);
	}
}, 120_000);

it('nothing holds the read an update replaced whole once the updated tree is released too, in either storage', () => {
	expect(updated().released).toEqual({ object: 0, arena: 0 });
}, 120_000);

it('a root that is one ERROR holds nothing of its read once an edit put a comment beside it and it has rendered, in either storage', () => {
	expect(updated().errors).toEqual({ object: 0, arena: 0 });
}, 120_000);

it('an open scope keeps no note of a root that was updated and then released or placed, in either storage', () => {
	expect(updated().noted).toEqual({ object: 0, arena: 0 });
}, 120_000);

describe.each([['object', it.fails], ['arena', it]] as const)('an updated tree in %s storage', (storage, holds) => {
	holds('holds nothing of the read it replaced whole once it has rendered', () => {
		expect(updated().replaced[storage]).toBe(0);
	}, 120_000);
});

it.fails('a changed copy whose slots are all built holds nothing of the read it was made from, in either storage', () => {
	const { trees, edited, unreleased } = updated();
	expect(unreleased).toEqual({ object: trees, arena: trees });
	expect(edited).toEqual({ object: 0, arena: 0 });
}, 120_000);

interface KeptChild {
	readonly left: number;
	readonly held: number;
	readonly reads: readonly string[];
	readonly refused: readonly string[];
	readonly updated: readonly string[];
	readonly inOneRun: readonly string[];
}

const NOT_KEPT = '$update: the tree this node was read from was collected, because nothing kept its root: keep the root as long as you edit through its children';

it('a child kept from a tree of object storage does not keep the tree: it reads on, and $update through it asks for the root', () => {
	const { trees, report } = counts<{ readonly trees: number; readonly report: Readonly<Record<string, KeptChild>> }>('child-of-collected-tree.mts');
	const [body, edited] = ['{ one; two; }', '{ one; two; three; }'];
	const kept = (whole: string): KeptChild => ({ left: 0, held: trees, reads: [`${body} two;`], refused: [NOT_KEPT], updated: [`updated: ${whole} ${edited}`], inOneRun: ['updated', EXPIRED_VIEW] });
	expect(report).toEqual({ built: kept('fn a()'), edited: kept('fn b()'), parsed: kept('fn a()') });
}, 120_000);
