import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { closeSync, constants, copyFileSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import type { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { afterEach, expect, it } from 'vitest';
import { THROTTLED_PRIORITY, claim, within as withinRoot, type ProcessRow, giveBack, holdPeers, parseProcessTable, peerWork, processTable, sessionOf, stillHeld, type Mark } from '../src/profile/hold-peers.ts';
import { fixtureTable } from './support/hold-table.ts';

const darwin = process.platform === 'darwin';
const FAKE_SESSION = 'fake-session';

const cleanups: (() => void)[] = [];
afterEach(() => {
	for (const cleanup of cleanups.splice(0)) cleanup();
});

const priority = (pid: number) => Number(execFileSync('ps', ['-o', 'pri=', '-p', String(pid)], { encoding: 'utf8' }).trim());
const throttled = (pid: number) => priority(pid) === THROTTLED_PRIORITY;
const priorities = (pids: readonly number[]) =>
	execFileSync('ps', ['-o', 'pri=', '-p', pids.join(',')], { encoding: 'utf8' })
		.trim()
		.split(/\s+/)
		.map(Number);
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function eventually(check: () => boolean): Promise<void> {
	while (!check()) await pause(50);
}

async function settled(expected: readonly (readonly [number, boolean])[]): Promise<void> {
	const deadline = Date.now() + 20000;
	while (Date.now() < deadline && !expected.every(([pid, background]) => throttled(pid) === background)) await pause(20);
}

function pidLines(stream: Readable): (label: string, count?: number) => Promise<number[]> {
	const lines: string[] = [];
	let next = () => {};
	createInterface({ input: stream }).on('line', (line) => {
		lines.push(line);
		next();
	});
	return async (label, count = 1) => {
		for (;;) {
			const pids = lines.filter((line) => line.startsWith(`${label} `)).map((line) => Number(line.slice(label.length + 1)));
			if (pids.length >= count) return pids.slice(0, count);
			await new Promise<void>((resolve) => (next = resolve));
		}
	};
}

function scratch(): string {
	const dir = mkdtempSync(join(tmpdir(), 'hold-peers-'));
	cleanups.push(() => rmSync(dir, { recursive: true, force: true }));
	return dir;
}

interface FakeSession {
	readonly root: number;
	readonly work: number[];
	readonly ended: () => Promise<void>;
	readonly read: (label: string, count?: number) => Promise<number[]>;
}

const alive = (pid: number) => {
	try {
		process.kill(pid, 0);
		return true;
	} catch {
		return false;
	}
};

async function fakeSession(dir: string, work = ['sleep 60', 'sleep 60'], forkWindowSeconds = 0): Promise<FakeSession> {
	const shell = join(dir, FAKE_SESSION);
	copyFileSync('/bin/bash', shell);
	execFileSync('codesign', ['-s', '-', '-f', shell], { stdio: 'ignore' });
	const started = (command: string) => (forkWindowSeconds === 0 ? command : `( sleep ${forkWindowSeconds}; exec ${command} )`);
	const script = `${work.map((command) => `${started(command)} & echo "work $!";`).join(' ')} wait`;
	const launcher = spawn('/bin/bash', ['-c', 'set -m; "$0" -c "$1" & echo "root $!"', shell, script], { stdio: ['ignore', 'pipe', 'ignore'] });
	const read = pidLines(launcher.stdout!);
	const [root] = await read('root');
	await new Promise((resolve) => (launcher.exitCode === null ? launcher.once('exit', resolve) : resolve(undefined)));
	await eventually(() => processTable().find((row) => row.pid === root)?.ppid === 1);
	cleanups.push(() => {
		try {
			execFileSync('pkill', ['-P', String(root)]);
		} catch {}
		try {
			process.kill(root!, 'SIGKILL');
		} catch {}
	});
	const pids = await read('work', work.length);
	await eventually(() => {
		const taken = new Set(peerWork(processTable(), undefined, FAKE_SESSION).map((row) => row.pid));
		return pids.every((pid) => taken.has(pid));
	});
	const ended = async () => {
		while (alive(root!)) await pause(20);
	};
	return { root: root!, work: pids, ended, read };
}

function holderProcess(root: number, state: string, env: NodeJS.ProcessEnv = process.env): Promise<ChildProcess> {
	const module = fileURLToPath(new URL('../src/profile/hold-peers.ts', import.meta.url));
	const tableModule = fileURLToPath(new URL('./support/hold-table.ts', import.meta.url));
	const script = `import { holdPeers } from ${JSON.stringify(module)};
import { fixtureTable } from ${JSON.stringify(tableModule)};
await holdPeers({ sessionName: ${JSON.stringify(FAKE_SESSION)}, within: ${root}, table: fixtureTable(${root}), state: ${JSON.stringify(state)}, intervalMs: 200 });
console.log('held');
setInterval(() => {}, 1000);`;
	const holder = spawn(process.execPath, ['--input-type=module', '-e', script], { stdio: ['ignore', 'pipe', 'inherit'], env });
	cleanups.push(() => holder.kill('SIGKILL'));
	return new Promise((resolve, reject) => {
		holder.stdout!.on('data', (chunk: Buffer) => chunk.toString().includes('held') && resolve(holder));
		holder.on('exit', (code) => reject(new Error(`the holder exited with ${code} before it held`)));
	});
}

const table = parseProcessTable(
	[
		'    1     0     1   31 Mon Nov  9 08:00:00 2026 /sbin/launchd',
		'   10     1    10   31 Mon Nov  9 09:00:00 2026 claude',
		'   11    10    10   31 Mon Nov  9 09:00:01 2026 /bin/zsh',
		'   12    11    10   31 Mon Nov  9 09:00:02 2026 node',
		'   20     1    20   31 Mon Nov  9 09:10:00 2026 /Users/me/.local/bin/claude',
		'   21    20    20   31 Mon Nov  9 09:10:01 2026 /bin/zsh',
		'   22    21    20   31 Mon Nov  9 09:10:02 2026 node',
		'   23    22    20   31 Mon Nov  9 09:10:03 2026 /opt/homebrew/bin/rustc',
		'   30     1    30   31 Mon Nov  9 08:30:00 2026 /opt/homebrew/bin/sccache',
		'   31    30    30   31 Mon Nov  9 09:20:00 2026 /opt/homebrew/bin/rustc',
		'   40     1    40   31 Mon Nov  9 08:05:00 2026 /System/Library/CoreServices/Finder.app/Contents/MacOS/Finder',
		'   41     1    41   31 Mon Nov  9 08:06:00 2026 /Applications/Claude Helper (Renderer).app/Contents/MacOS/Claude Helper (Renderer)'
	].join('\n')
);

const demote = (pid: number) => execFileSync('taskpolicy', ['-b', '-p', String(pid)]);

const pids = (rows: readonly { pid: number }[]) => rows.map(({ pid }) => pid).sort((a, b) => a - b);

it('reads a process table with its start times and commands', () => {
	expect(table).toHaveLength(12);
	expect(table[4]).toEqual({ pid: 20, ppid: 1, group: 20, started: 'Mon Nov 9 09:10:00 2026', command: '/Users/me/.local/bin/claude', background: false });
	expect(table[11]!.command).toBe('/Applications/Claude Helper (Renderer).app/Contents/MacOS/Claude Helper (Renderer)');
});

it('finds the Claude session a process runs under', () => {
	expect(sessionOf(table, 12)).toBe(10);
	expect(sessionOf(table, 23)).toBe(20);
	expect(sessionOf(table, 31)).toBeUndefined();
	expect(sessionOf(table, 40)).toBeUndefined();
});

it("holds what other sessions run and the compiler cache, never a session itself or the caller's own work", () => {
	expect(pids(peerWork(table, 10))).toEqual([21, 22, 23, 30, 31]);
});

it('holds every session’s work when no session runs the caller', () => {
	expect(pids(peerWork(table, undefined))).toEqual([11, 12, 21, 22, 23, 30, 31]);
});

it('gives back what it held that still runs under the same start, and what started under it since', () => {
	const later = parseProcessTable(
		[
			'   20     1    20   31 Mon Nov  9 09:10:00 2026 claude',
			'   22    20    20   31 Mon Nov  9 09:10:02 2026 node',
			'   24    22    20   31 Mon Nov  9 09:30:00 2026 node',
			'   25    24    20   31 Mon Nov  9 09:30:01 2026 /opt/homebrew/bin/rustc',
			'   30     1    30   31 Mon Nov  9 09:40:00 2026 /opt/homebrew/bin/sccache',
			'   50     1    50   31 Mon Nov  9 09:41:00 2026 node'
		].join('\n')
	);
	const held: Mark[] = [
		[22, 'Mon Nov 9 09:10:02 2026', 20],
		[23, 'Mon Nov 9 09:10:03 2026', 20],
		[30, 'Mon Nov 9 08:30:00 2026', 30]
	];
	expect(stillHeld(later, { held, kept: [], bystanders: [] })).toEqual([22, 24, 25]);
});

it('gives back nothing under a process kept in the background class unless a held process is nearer', () => {
	const rows = parseProcessTable(
		[
			'   20     1    20   31 Mon Nov  9 09:10:00 2026 node',
			'   21    20    20    4 Mon Nov  9 09:10:01 2026 node',
			'   22    21    20    4 Mon Nov  9 09:10:02 2026 node',
			'   23    22    20   31 Mon Nov  9 09:10:03 2026 node',
			'   24    20    20    4 Mon Nov  9 09:20:00 2026 node'
		].join('\n')
	);
	expect(rows.map(({ background }) => background)).toEqual([false, true, true, false, true]);
	const held: Mark[] = [
		[20, 'Mon Nov 9 09:10:00 2026', 20],
		[23, 'Mon Nov 9 09:10:03 2026', 20]
	];
	const kept: Mark[] = [[21, 'Mon Nov 9 09:10:01 2026', 20]];
	expect(stillHeld(rows, { held, kept, bystanders: [] })).toEqual([20, 23, 24]);
});

it('gives back what inherited the hold from a held process that has since exited, by the process group they shared', () => {
	const rows = parseProcessTable(
		[
			'    1     0     1   31 Mon Nov  9 08:00:00 2026 /sbin/launchd',
			'   26     1    21    4 Mon Nov  9 09:30:00 2026 node',
			'   27     1    40    4 Mon Nov  9 09:30:00 2026 node',
			'   28     1    50    4 Mon Nov  9 09:30:00 2026 /System/Library/Frameworks/CoreServices.framework/Frameworks/Metadata.framework/Versions/A/Support/mdworker_shared',
			'   29     1    21   31 Mon Nov  9 09:30:00 2026 node'
		].join('\n')
	);
	const held: Mark[] = [
		[22, 'Mon Nov 9 09:10:02 2026', 21],
		[41, 'Mon Nov 9 09:10:00 2026', 40]
	];
	const kept: Mark[] = [[42, 'Mon Nov 9 09:10:01 2026', 40]];
	expect(stillHeld(rows, { held, kept, bystanders: [] })).toEqual([26]);
});

it('never gives back a process that shared a held group before the hold and was not taken', () => {
	const before = parseProcessTable(
		[
			'    1     0     1   31 Mon Nov  9 08:00:00 2026 /sbin/launchd',
			'   60     1    60    4 Mon Nov  9 09:00:00 2026 claude',
			'   61    60    60   31 Mon Nov  9 09:00:01 2026 /bin/zsh',
			'   62     1    60   31 Mon Nov  9 09:00:02 2026 node'
		].join('\n')
	);
	const found = claim(before, undefined, undefined, { held: [], kept: [], bystanders: [] });
	expect([pids(found.taken), pids(found.kept), pids(found.bystanders)]).toEqual([[61], [60], [62]]);
	const mark = (row: { pid: number; started: string; group: number }): Mark => [row.pid, row.started, row.group];
	const holding = { held: found.taken.map(mark), kept: found.kept.map(mark), bystanders: found.bystanders.map(mark) };
	const after = parseProcessTable(
		[
			'    1     0     1   31 Mon Nov  9 08:00:00 2026 /sbin/launchd',
			'   60     1    60    4 Mon Nov  9 09:00:00 2026 claude',
			'   61    60    60    4 Mon Nov  9 09:00:01 2026 /bin/zsh',
			'   62     1    60    4 Mon Nov  9 09:00:02 2026 node'
		].join('\n')
	);
	expect(stillHeld(after, holding)).toEqual([61]);
});

it('joins a process another hold demoted, and keeps one nothing held', () => {
	const rows = parseProcessTable(
		[
			'   10     1    10   31 Mon Nov  9 09:00:00 2026 claude',
			'   11    10    10    4 Mon Nov  9 09:00:01 2026 node',
			'   12    10    10    4 Mon Nov  9 09:00:02 2026 node'
		].join('\n')
	);
	const none = { held: [], kept: [], bystanders: [] };
	const found = claim(rows, undefined, undefined, none, undefined, new Set([11]));
	expect([pids(found.taken), pids(found.kept)]).toEqual([[11], [12]]);
});

it('joins a process another hold demoted that has since been orphaned out of every session', () => {
	const rows = parseProcessTable(
		[
			'   10     1    10   31 Mon Nov  9 09:00:00 2026 claude',
			'   11    10    10   31 Mon Nov  9 09:00:01 2026 node',
			'   12     1    10    4 Mon Nov  9 09:00:02 2026 node'
		].join('\n')
	);
	const none = { held: [], kept: [], bystanders: [] };
	expect(pids(claim(rows, undefined, undefined, none, undefined, new Set([12])).taken)).toEqual([11, 12]);
});

it('adopts a process another hold demoted only when this hold could have taken it', () => {
	const rows = parseProcessTable(
		[
			'   10     1    10   31 Mon Nov  9 09:00:00 2026 claude',
			'   11    10    10    4 Mon Nov  9 09:00:01 2026 node',
			'   20     1    20   31 Mon Nov  9 09:00:00 2026 claude',
			'   21    20    20    4 Mon Nov  9 09:00:01 2026 node',
			'   22     1    20    4 Mon Nov  9 09:00:02 2026 node',
			'   30     1    30   31 Mon Nov  9 09:00:00 2026 claude',
			'   31    30    30    4 Mon Nov  9 09:00:01 2026 node'
		].join('\n')
	);
	const none = { held: [], kept: [], bystanders: [] };
	const shared = new Set([11, 21, 22, 31]);
	expect(pids(claim(rows, 30, 10, none, undefined, shared).taken)).toEqual([11]);
	expect(pids(claim(rows, 30, undefined, none, undefined, shared).taken)).toEqual([11, 21, 22]);
});

it('does not adopt a live process that only shares a process group with the scope', () => {
	const rows = parseProcessTable(
		[
			'   40     1    40   31 Mon Nov  9 09:00:00 2026 claude',
			'   41    40    41   31 Mon Nov  9 09:00:01 2026 claude',
			'   42    40    41    4 Mon Nov  9 09:00:02 2026 node',
			'   43    41    41    4 Mon Nov  9 09:00:03 2026 node'
		].join('\n')
	);
	const none = { held: [], kept: [], bystanders: [] };
	expect(pids(claim(rows, undefined, 41, none, undefined, new Set([42, 43])).taken)).toEqual([43]);
});

it('adopts the children of an orphan it adopts, and still not a live sibling', () => {
	const rows = parseProcessTable(
		[
			'   40     1    40   31 Mon Nov  9 09:00:00 2026 claude',
			'   41    40    41   31 Mon Nov  9 09:00:01 2026 node',
			'   42    40    41    4 Mon Nov  9 09:00:02 2026 node',
			'   44     1    41    4 Mon Nov  9 09:00:03 2026 node',
			'   45    44    41    4 Mon Nov  9 09:00:04 2026 node'
		].join('\n')
	);
	const none = { held: [], kept: [], bystanders: [] };
	expect(pids(claim(rows, undefined, 41, none, undefined, new Set([42, 44, 45])).taken)).toEqual([44, 45]);
});

it('adopts no session root and no live worker of a session the hold does not name', () => {
	const rows = parseProcessTable(
		[
			'   50     1    50   31 Mon Nov  9 09:00:00 2026 claude',
			'   51    50    50    4 Mon Nov  9 09:00:01 2026 node',
			'   60     1    60   31 Mon Nov  9 09:00:00 2026 fake-session',
			'   61    60    60    4 Mon Nov  9 09:00:01 2026 node'
		].join('\n')
	);
	const none = { held: [], kept: [], bystanders: [] };
	expect(pids(claim(rows, undefined, undefined, none, 'fake-session', new Set([50, 51, 60, 61])).taken)).toEqual([61]);
	expect(pids(claim(rows, 60, undefined, none, 'fake-session', new Set([61])).taken)).toEqual([]);
});

it('gives back, of what a hold took, only what no other hold still holds', () => {
	const processes = new Map([
		[11, true],
		[12, true]
	]);
	const control = {
		table: () =>
			[...processes].map(([pid, background]) => ({ pid, ppid: 1, group: pid, started: `Mon Nov 9 09:00:0${pid - 10} 2026`, command: 'node', background })),
		setClass: (pid: number, background: boolean) => {
			processes.set(pid, background);
			return true;
		}
	};
	const mark = (pid: number): Mark => [pid, `Mon Nov 9 09:00:0${pid - 10} 2026`, pid];
	const mine = { held: [mark(11), mark(12)], kept: [], bystanders: [] };
	const theirs = { held: [mark(11)], kept: [], bystanders: [] };
	expect(giveBack(mine, control, [theirs])).toBe(1);
	expect([...processes]).toEqual([
		[11, true],
		[12, false]
	]);
});

it('gives back by process group only what was orphaned inside the held group', () => {
	const rows = parseProcessTable(
		[
			'    1     0     1   31 Mon Nov  9 08:00:00 2026 /sbin/launchd',
			'   70     1    70   31 Mon Nov  9 08:10:00 2026 /System/Applications/Utilities/Terminal.app/Contents/MacOS/Terminal',
			'  100    70   100    4 Mon Nov  9 09:40:00 2026 /bin/zsh',
			'  101   100   100    4 Mon Nov  9 09:40:01 2026 node',
			'  102     1   100    4 Mon Nov  9 09:40:02 2026 node',
			'  103   102   100    4 Mon Nov  9 09:40:03 2026 node'
		].join('\n')
	);
	const held: Mark[] = [[200, 'Mon Nov 9 09:10:00 2026', 100]];
	expect(stillHeld(rows, { held, kept: [], bystanders: [] })).toEqual([102, 103]);
});

it.runIf(darwin)('gives back what it held when its process is killed outright', async () => {
	const dir = scratch();
	const state = join(dir, 'hold.json');
	const { root, work } = await fakeSession(dir);
	const holder = await holderProcess(root, state);
	expect(work.map(throttled)).toEqual([true, true]);
	holder.kill('SIGKILL');
	await eventually(() => !existsSync(state));
	expect(work.map(throttled)).toEqual([false, false]);
});

const within = <T>(promise: Promise<T>, ms: number) => Promise.race([promise, pause(ms).then(() => undefined)]);

const stop = (holder: ChildProcess) => {
	const exited = new Promise((resolve) => holder.once('exit', resolve));
	holder.kill('SIGTERM');
	return exited;
};

it.runIf(darwin)('keeps what two holds took held until the last of them releases, and leaves what neither took', async () => {
	const dir = scratch();
	const state = join(dir, 'hold.json');
	const { root, work } = await fakeSession(dir);
	const [plain, deliberate] = work;
	demote(deliberate!);
	const first = await holderProcess(root, state);
	const second = await within(holderProcess(root, state), 3000);
	expect(second).toBeDefined();
	if (second === undefined) return;
	await settled([[plain!, true], [deliberate!, true]]);
	expect([throttled(plain!), throttled(deliberate!)]).toEqual([true, true]);
	await stop(first);
	await settled([[plain!, true], [deliberate!, true]]);
	expect([throttled(plain!), throttled(deliberate!)]).toEqual([true, true]);
	await stop(second);
	await settled([[plain!, false], [deliberate!, true]]);
	expect([throttled(plain!), throttled(deliberate!)]).toEqual([false, true]);
});

it.runIf(darwin)('keeps what two holds of one process took held until the last of them releases', async () => {
	const dir = scratch();
	const state = join(dir, 'hold.json');
	const { root, work } = await fakeSession(dir);
	const first = await holdPeers({ sessionName: FAKE_SESSION, within: root, table: fixtureTable(root), state, intervalMs: 200 });
	const second = await holdPeers({ sessionName: FAKE_SESSION, within: root, table: fixtureTable(root), state, intervalMs: 200 });
	first.release();
	expect(work.map(throttled)).toEqual([true, true]);
	second.release();
	expect(work.map(throttled)).toEqual([false, false]);
});

it.runIf(darwin)('releases again after a release could not take the lock', async () => {
	const dir = scratch();
	const state = join(dir, 'hold.json');
	const { root, work } = await fakeSession(dir);
	const hold = await holdPeers({ sessionName: FAKE_SESSION, within: root, table: fixtureTable(root), state, intervalMs: 60_000, lockWaitMs: 200 });
	const O_EXLOCK = 0x20;
	const lock = openSync(`${state}.lock`, constants.O_RDWR | constants.O_CREAT | constants.O_NONBLOCK | O_EXLOCK);
	expect(() => hold.release()).toThrow(`${state}.lock`);
	closeSync(lock);
	expect(work.map(throttled)).toEqual([true, true]);
	expect(hold.release().restored).toBe(work.length);
	expect(work.map(throttled)).toEqual([false, false]);
});

const sweepingHold = (root: number, state: string, extra: { exclusive?: boolean; holdWaitMs?: number } = {}) =>
	holdPeers({ sessionName: FAKE_SESSION, within: root, table: fixtureTable(root), state, intervalMs: 100, ...extra });

it.runIf(darwin)('holds nothing for a plain hold that starts while an exclusive hold is live, until that hold ends', async () => {
	const dir = scratch();
	const state = join(dir, 'hold.json');
	const { root, work } = await fakeSession(dir);
	const bench = await sweepingHold(root, state, { exclusive: true });
	const suite = sweepingHold(root, state);
	expect(await within(suite, 1000)).toBeUndefined();
	bench.release();
	expect(work.map(throttled)).toEqual([false, false]);
	const hold = await suite;
	expect(work.map(throttled)).toEqual([true, true]);
	hold.release();
});

it.runIf(darwin)('holds nothing for an exclusive hold that starts while any hold is live, until it ends', async () => {
	const dir = scratch();
	const state = join(dir, 'hold.json');
	const { root, work } = await fakeSession(dir);
	const suite = await sweepingHold(root, state);
	const bench = sweepingHold(root, state, { exclusive: true });
	expect(await within(bench, 1000)).toBeUndefined();
	suite.release();
	const hold = await bench;
	expect(work.map(throttled)).toEqual([true, true]);
	hold.release();
});

it.runIf(darwin)('serialises two exclusive holds', async () => {
	const dir = scratch();
	const state = join(dir, 'hold.json');
	const { root } = await fakeSession(dir);
	const first = await sweepingHold(root, state, { exclusive: true });
	const second = sweepingHold(root, state, { exclusive: true });
	expect(await within(second, 1000)).toBeUndefined();
	first.release();
	(await second).release();
});

it.runIf(darwin)('stops waiting for a hold that does not end, naming it', async () => {
	const dir = scratch();
	const state = join(dir, 'hold.json');
	const { root } = await fakeSession(dir);
	const bench = await sweepingHold(root, state, { exclusive: true });
	cleanups.push(() => bench.release());
	const outcome = await sweepingHold(root, state, { holdWaitMs: 400 }).then(
		() => 'held',
		(error: Error) => error.message
	);
	expect(outcome).toContain(`the hold of pid ${process.pid}`);
});

it.runIf(darwin)('keeps what a killed hold took held while another hold still holds it', async () => {
	const dir = scratch();
	const state = join(dir, 'hold.json');
	const { root, work } = await fakeSession(dir);
	const holder = await holderProcess(root, state);
	const second = await within(holdPeers({ sessionName: FAKE_SESSION, within: root, table: fixtureTable(root), state, intervalMs: 200 }), 3000);
	expect(second).toBeDefined();
	if (second === undefined) return;
	const owners = () => (JSON.parse(readFileSync(state, 'utf8')).holds as { owner: { pid: number } }[]).map(({ owner }) => owner.pid);
	holder.kill('SIGKILL');
	await eventually(() => !owners().includes(holder.pid!));
	expect(work.map(throttled)).toEqual([true, true]);
	second.release();
	expect(work.map(throttled)).toEqual([false, false]);
});

it.runIf(darwin)('fails by name when another hold keeps the lock past the wait', async () => {
	const dir = scratch();
	const state = join(dir, 'hold.json');
	const { root } = await fakeSession(dir);
	const O_EXLOCK = 0x20;
	const lock = openSync(`${state}.lock`, constants.O_RDWR | constants.O_CREAT | constants.O_NONBLOCK | O_EXLOCK);
	cleanups.push(() => closeSync(lock));
	const attempt = holdPeers({ sessionName: FAKE_SESSION, within: root, table: fixtureTable(root), state, intervalMs: 200, lockWaitMs: 300 });
	attempt.then((hold) => hold.release()).catch(() => {});
	const outcome = await within(attempt.then(() => 'held', (error: Error) => error.message), 3000);
	expect(outcome).toContain(`${state}.lock`);
});

it.runIf(darwin)('gives back what a hold whose owner died left held before it holds anything', async () => {
	const dir = scratch();
	const state = join(dir, 'hold.json');
	const { work } = await fakeSession(dir);
	const rows = processTable();
	const started = (pid: number) => rows.find((row) => row.pid === pid)!.started;
	const group = (pid: number) => rows.find((row) => row.pid === pid)!.group;
	for (const pid of work) execFileSync('taskpolicy', ['-b', '-p', String(pid)]);
	const gone = spawn('true');
	await new Promise((resolve) => gone.on('exit', resolve));
	writeFileSync(state, JSON.stringify({ owner: { pid: gone.pid, started: 'Thu Jan 1 00:00:00 1970' }, held: work.map((pid) => [pid, started(pid), group(pid)]), kept: [], bystanders: [] }));
	expect(work.map(throttled)).toEqual([true, true]);
	const { root: elsewhere } = await fakeSession(scratch());
	const hold = await holdPeers({ sessionName: FAKE_SESSION, within: elsewhere, table: fixtureTable(elsewhere), state, intervalMs: 200 });
	expect(work.map(throttled)).toEqual([false, false]);
	hold.release();
});

it('leaves nothing held that a held process starts while it is being given back', () => {
	const processes = new Map<number, { ppid: number; started: string; background: boolean }>([
		[1, { ppid: 0, started: 'Mon Nov 9 08:00:00 2026', background: false }],
		[20, { ppid: 1, started: 'Mon Nov 9 09:00:00 2026', background: true }],
		[21, { ppid: 20, started: 'Mon Nov 9 09:00:01 2026', background: true }]
	]);
	const control = {
		table: () => [...processes].map(([pid, { ppid, started, background }]) => ({ pid, ppid, group: 20, started, command: 'node', background })),
		setClass: (pid: number, background: boolean) => {
			if (!processes.has(30) && processes.get(20)!.background) processes.set(30, { ppid: 20, started: 'Mon Nov 9 09:05:00 2026', background: true });
			processes.get(pid)!.background = background;
			return true;
		}
	};
	giveBack(
		{
			held: [
				[20, 'Mon Nov 9 09:00:00 2026', 20],
				[21, 'Mon Nov 9 09:00:01 2026', 20]
			],
			kept: [],
			bystanders: []
		},
		control
	);
	expect([...processes].filter(([, { background }]) => background).map(([pid]) => pid)).toEqual([]);
});


it.runIf(darwin)('neither holds nor gives back a process already in the background class when the hold starts', async () => {
	const dir = scratch();
	const { root, work } = await fakeSession(dir);
	const [plain, deliberate] = work;
	demote(deliberate!);
	await settled([[plain!, false], [deliberate!, true]]);
	expect([throttled(plain!), throttled(deliberate!)]).toEqual([false, true]);
	const hold = await holdPeers({ sessionName: FAKE_SESSION, within: root, table: fixtureTable(root), state: join(dir, 'hold.json'), intervalMs: 200 });
	await settled([[plain!, true], [deliberate!, true]]);
	expect([throttled(plain!), throttled(deliberate!)]).toEqual([true, true]);
	expect(hold.release().held).toBe(1);
	await settled([[plain!, false], [deliberate!, true]]);
	expect([throttled(plain!), throttled(deliberate!)]).toEqual([false, true]);
});

it.runIf(darwin)('leaves a process already in the background class there when a held process runs it and the holder is killed outright', async () => {
	const dir = scratch();
	const state = join(dir, 'hold.json');
	const { root, work, read } = await fakeSession(dir, [`bash -c 'sleep 60 & echo "inner $!"; wait'`]);
	const [shell] = work;
	const [deliberate] = await read('inner');
	demote(deliberate!);
	await settled([[shell!, false], [deliberate!, true]]);
	expect([throttled(shell!), throttled(deliberate!)]).toEqual([false, true]);
	const holder = await holderProcess(root, state);
	await settled([[shell!, true]]);
	expect(throttled(shell!)).toBe(true);
	holder.kill('SIGKILL');
	await eventually(() => !existsSync(state));
	await settled([[shell!, false], [deliberate!, true]]);
	expect([throttled(shell!), throttled(deliberate!)]).toEqual([false, true]);
});

it.runIf(darwin)('gives back what a held process started and left behind before the next look', async () => {
	const dir = scratch();
	const go = join(dir, 'go');
	execFileSync('mkfifo', [go]);
	const { root, work, ended: sessionEnded, read } = await fakeSession(dir, [`bash -c 'read _ < ${go}; sleep 60 & taskpolicy -b -p $!; echo "left $!"; exit'`]);
	const [shell] = work;
	const hold = await holdPeers({ sessionName: FAKE_SESSION, within: root, table: fixtureTable(root), state: join(dir, 'hold.json'), intervalMs: 60_000 });
	await settled([[shell!, true]]);
	expect(throttled(shell!)).toBe(true);
	execFileSync('taskpolicy', ['-B', '-p', String(shell)]);
	const ended = sessionEnded();
	writeFileSync(go, '\n');
	const [left] = await read('left');
	cleanups.push(() => {
		try {
			process.kill(left!, 'SIGKILL');
		} catch {}
	});
	await ended;
	await settled([[left!, true]]);
	expect(processTable().find((row) => row.pid === left)).toMatchObject({ ppid: 1, group: root, background: true });
	hold.release();
	await settled([[left!, false]]);
	expect(throttled(left!)).toBe(false);
});

it.runIf(darwin)('holds a work process that has left the session name by the time the session is handed over', async () => {
	const dir = scratch();
	const { root, work } = await fakeSession(dir, ['sleep 60'], 1);
	const hold = await holdPeers({ sessionName: FAKE_SESSION, within: root, table: fixtureTable(root), state: join(dir, 'hold.json'), intervalMs: 60_000 });
	expect(work.map(throttled)).toEqual([true]);
	hold.release();
});

it.runIf(darwin)('holds after a holder that died while it wrote its state', async () => {
	const dir = scratch();
	const state = join(dir, 'hold.json');
	writeFileSync(state, '');
	const { root, work } = await fakeSession(dir);
	const hold = await holdPeers({ sessionName: FAKE_SESSION, within: root, table: fixtureTable(root), state, intervalMs: 100 });
	expect(work.map(throttled)).toEqual([true, true]);
	hold.release();
	expect(work.map(throttled)).toEqual([false, false]);
});

it.runIf(darwin)('starts no hold while a killed holder’s peers are still being given back', async () => {
	const dir = scratch();
	const state = join(dir, 'hold.json');
	const { root, work } = await fakeSession(dir, Array.from({ length: 8 }, () => 'sleep 60'));
	const slow = join(dir, 'slow');
	mkdirSync(slow);
	writeFileSync(join(slow, 'taskpolicy'), '#!/bin/sh\nsleep 0.05\nexec /usr/sbin/taskpolicy "$@"\n', { mode: 0o755 });
	const holder = await holderProcess(root, state, { ...process.env, PATH: `${slow}:${process.env.PATH}` });
	expect(work.map(throttled)).toEqual(work.map(() => true));
	holder.kill('SIGKILL');
	while (priorities(work).every((pri) => pri === THROTTLED_PRIORITY)) await pause(0);
	const hold = await holdPeers({ sessionName: FAKE_SESSION, within: root, table: fixtureTable(root), state, intervalMs: 20 });
	expect(work.map(throttled)).toEqual(work.map(() => true));
	expect(hold.release().held).toBe(work.length);
	expect(work.map(throttled)).toEqual(work.map(() => false));
});

it.runIf(darwin)('leaves a session that is not named like the hold’s sessions to the holds that name it', async () => {
	const dir = scratch();
	const go = join(dir, 'go');
	execFileSync('mkfifo', [go]);
	const { root, work, ended: sessionEnded, read } = await fakeSession(dir, [`bash -c 'read _ < ${go}; sleep 60 & taskpolicy -b -p $!; echo "left $!"; exit'`]);
	const [shell] = work;
	const foreign = await holdPeers({ within: root, table: fixtureTable(root), state: join(dir, 'foreign.json'), intervalMs: 60_000 });
	const hold = await holdPeers({ sessionName: FAKE_SESSION, within: root, table: fixtureTable(root), state: join(dir, 'hold.json'), intervalMs: 60_000 });
	await settled([[shell!, true]]);
	expect(throttled(shell!)).toBe(true);
	execFileSync('taskpolicy', ['-B', '-p', String(shell)]);
	const ended = sessionEnded();
	writeFileSync(go, '\n');
	const [left] = await read('left');
	cleanups.push(() => {
		try {
			process.kill(left!, 'SIGKILL');
		} catch {}
	});
	await ended;
	expect(foreign.release().held).toBe(0);
	await settled([[left!, true]]);
	expect(throttled(left!)).toBe(true);
	hold.release();
	await settled([[left!, false]]);
	expect(throttled(left!)).toBe(false);
});

it.runIf(darwin)('runs its fixture sessions outside the ancestry of any real session', async () => {
	const { root, work } = await fakeSession(scratch());
	const rows = processTable();
	expect([root, ...work].map((pid) => sessionOf(rows, pid))).toEqual([root, ...work].map(() => undefined));
	expect(peerWork(rows, undefined).filter((row) => [root, ...work].includes(row.pid))).toEqual([]);
});

it('takes a process another tree runs in the fixture group only from a machine-wide table', () => {
	const row = (pid: number, ppid: number, group: number, command: string): ProcessRow => ({ pid, ppid, group, started: `s${pid}`, command, background: false });
	const rows = [row(100, 1, 100, FAKE_SESSION), row(101, 100, 100, 'sleep'), row(900, 1, 100, 'other-tree-work')];
	const none = { held: [], kept: [], bystanders: [] };
	const machine = claim(rows, undefined, undefined, none, FAKE_SESSION);
	expect([...machine.kept, ...machine.bystanders].map((r) => r.pid)).toContain(900);
	const scoped = claim(withinRoot(rows, 100), undefined, 100, none, FAKE_SESSION);
	expect([...scoped.kept, ...scoped.bystanders].map((r) => r.pid)).not.toContain(900);
});
