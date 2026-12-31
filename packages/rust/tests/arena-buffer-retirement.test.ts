import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

interface Counts {
	readonly made: number;
	readonly pinned: number;
	readonly viewed: number;
	readonly detached: number;
	readonly freed: number;
}

interface Report {
	readonly at: Counts;
	readonly after: Counts;
	readonly end: Counts;
	readonly [observed: string]: unknown;
}

const FIXTURE = fileURLToPath(new URL('../../common/tests/fixtures/arena-buffer-faults.mts', import.meta.url));
const SOURCE = '// c\nfn a(x: u32) -> u32 { x + 1 }\n\nfn b() {}\n';
const RELEASED = "throws: a record writer does not write the arena that built a side's record was released";
const GONE = "throws: the buffer over an arena chunk is detached or not over the chunk's memory";
const failed = (step: string): string => `throws: SITTIR_ARENA_FAULT failed ${step}`;

function run(scenario: string, fault?: string): Report {
	const { SITTIR_ARENA_FAULT: _, ...env } = process.env;
	const child = spawnSync(process.execPath, ['--import', 'tsx', FIXTURE, scenario], {
		cwd: fileURLToPath(new URL('..', import.meta.url)),
		encoding: 'utf8',
		env: { ...env, SITTIR_BACKEND: 'native', ...(fault === undefined ? {} : { SITTIR_ARENA_FAULT: fault }) }
	});
	expect([child.status, child.signal, child.status === 0 ? '' : child.stderr.slice(-400)], `${scenario} ${fault ?? ''}`).toEqual([0, null, '']);
	return JSON.parse(child.stdout.trim().split('\n').at(-1) ?? '') as Report;
}

/** `scenario` with the `nth` run of `step` after its aim failing, counted from a run without a fault. */
function faulted(scenario: string, step: 'create' | 'pin' | 'view' | 'detach', nth = 1): Report {
	const { at } = run(scenario);
	const before = { create: at.made, pin: at.pinned, view: at.viewed, detach: at.detached }[step];
	const report = run(scenario, `${step}:${before + nth}`);
	expect(report.at).toEqual(at);
	return report;
}

const settled = ({ end }: Report): boolean[] => [end.freed === end.made, end.detached === end.pinned];
const opened = { chunk: expect.any(Number), zeros: true };

describe('the buffers over an arena chunk', { timeout: 120_000 }, () => {
	it('are each freed once by their own finalizer after an engine is disposed, every pin detached first', () => {
		const report = run('open');
		expect([report.first, report.second, report.printed]).toEqual([opened, opened, SOURCE]);
		expect(report.end.made).toBeGreaterThan(report.at.made);
		expect(settled(report)).toEqual([true, true]);
	});

	it('leave the memory with the arena when no buffer could be made, and the next call makes one', () => {
		const report = faulted('open', 'create');
		expect([report.first, report.after, report.second, report.printed]).toEqual([failed('Create'), report.at, opened, SOURCE]);
		expect(settled(report)).toEqual([true, true]);
	});

	it('end the arena when one was made and could not be pinned: every other pin is detached, and the unpinned memory is freed by its finalizer', () => {
		const report = faulted('open', 'pin');
		expect([report.first, report.second, report.printed]).toEqual([failed('Pin'), RELEASED, RELEASED]);
		expect([report.after.made, report.after.pinned, report.after.detached]).toEqual([report.at.made + 1, report.at.pinned, report.at.pinned]);
		expect(settled(report)).toEqual([true, true]);
	});

	it.each([1, 2])('stay pinned when array %i over a new chunk could not be made, and the next call opens a chunk', (nth) => {
		const report = faulted('open', 'view', nth);
		expect([report.first, report.second, report.printed]).toEqual([failed('View'), opened, SOURCE]);
		expect([report.after.pinned - report.at.pinned, report.after.detached, report.after.freed]).toEqual([nth, 0, 0]);
		expect(settled(report)).toEqual([true, true]);
	});

	it.each(['create', 'view'] as const)("are made by the next read of a parsed file's chunk when %s failed in the first, over the memory the first left", (step) => {
		const plain = run('read');
		const read = plain.first;
		expect([typeof read, plain.second]).toEqual(['string', read]);
		for (const nth of [1, 2]) {
			const report = faulted('read', step, nth);
			expect([report.first, report.second]).toEqual([failed(step === 'create' ? 'Create' : 'View'), read]);
			expect([report.end.made, settled(report)]).toEqual([plain.end.made, [true, true]]);
		}
	});

	it("end the arena when one over a parsed file's chunk could not be pinned", () => {
		const report = faulted('read', 'pin');
		expect([report.first, String(report.second).startsWith('throws: ')]).toEqual([failed('Pin'), true]);
		expect(settled(report)).toEqual([true, true]);
	});

	it.each([1, 2])('that would not detach at disposal stay pinned for the next disposal: detach %i fails, the arena is released all the same', (nth) => {
		const report = faulted('dispose', 'detach', nth);
		expect([report.first, report.printed, report.second]).toEqual([failed('Detach'), RELEASED, undefined]);
		expect(settled(report)).toEqual([true, true]);
	});

	it('past the memory that may wait for a chunk of its length are detached, those freed first, and one that would not detach is tried again by the next call', () => {
		const plain = run('spare');
		expect([plain.opened, plain.refused, plain.firstEmptied]).toEqual([280, [], 0]);
		expect(plain.emptied).toBeGreaterThan(0);
		expect(plain.detached).toBe(plain.emptied);
		const report = faulted('spare', 'detach');
		expect([report.opened, report.emptied, report.detached]).toEqual([279, plain.emptied, plain.detached]);
		expect(report.refused).toEqual([expect.stringContaining('SITTIR_ARENA_FAULT failed Detach')]);
		expect([settled(plain), settled(report)]).toEqual([
			[true, true],
			[true, true]
		]);
	});

	it.each([1, 2, 3, 4, 5, 6, 7, 8])('leave a chunk counting where JavaScript reads its counts when array %i of a build could not be made, though a new chunk had replaced it as the open one', (nth) => {
		const plain = run('seal');
		const report = faulted('seal', 'view', nth);
		expect([report.refused, report.both]).toEqual([failed('View'), [true, true]]);
		for (const read of ['before', 'with2', 'after', 'empty'] as const) {
			const [counted, live] = report[read] as [{ entries: number; counts: number }, number];
			expect([read, counted.entries, counted.counts]).toEqual([read, live, live]);
			expect(report[read]).toEqual(plain[read]);
		}
		expect([settled(plain), settled(report)]).toEqual([
			[true, true],
			[true, true]
		]);
	});

	it.each([
		['view', 1],
		['view', 2],
		['create', 1],
		['create', 2]
	] as const)('leave the open chunk open and the arena as it was when %s %i of a longer chunk that would replace it could not be made', (step, nth) => {
		const plain = run('reopen');
		expect([plain.first, plain.kept]).toEqual([{ chunk: expect.any(Number), zeros: true }, true]);
		const report = faulted('reopen', step, nth);
		expect([report.first, report.after, report.kept, report.second]).toEqual([failed(step === 'view' ? 'View' : 'Create'), report.before, true, [report.chunk]]);
		expect([settled(plain), settled(report)]).toEqual([
			[true, true],
			[true, true]
		]);
	});

	it('over the chunks a refused release freed keep their memory, which no later read takes before JavaScript was told of them', () => {
		const report = run('refuse');
		expect(report.released).toEqual(expect.stringMatching(/^throws: /));
		expect([report.read, report.second, report.kept]).toEqual(['1000 name_999', '1000 nome_999', true]);
		expect(report.length).toBeGreaterThan(0);
		expect(settled(report)).toEqual([true, true]);
	});

	it('over memory a release freed are detached at the next turn, and one that would not detach then is tried again a turn later, with no call in between', () => {
		const plain = run('turn');
		const [first] = plain.turns as number[];
		expect(first).toBeGreaterThan(0);
		expect(plain.turns).toEqual([first, first, first, first]);
		const report = faulted('turn', 'detach');
		expect(report.turns).toEqual([first! - 1, first, first, first]);
		expect([settled(plain), settled(report)]).toEqual([
			[true, true],
			[true, true]
		]);
	});

	it('are let go of, undetached, by an engine collected without being disposed, and each then frees its memory', () => {
		const { at, end } = run('collect');
		expect(at.pinned).toBeGreaterThan(0);
		expect([end.detached, end.freed === end.made, end.pinned]).toEqual([0, true, at.pinned]);
	});

	it('do not stop a process that ends with its engine in use', () => {
		expect(run('exit')).toMatchObject({ printed: SOURCE });
	});

	it('given to another owner from JavaScript end the arena at its next use of that memory, and the owner keeps what it took', () => {
		expect(run('transfer')).toMatchObject({ emptied: true, printed: GONE, kept: true });
	});

	it("under a chunk's counts given to another owner from JavaScript end the arena likewise, and no call ends the process", () => {
		expect(run('transferCounts')).toMatchObject({ emptied: true, second: GONE, printed: GONE, kept: true });
	});
});
