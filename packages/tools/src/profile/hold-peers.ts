import { execFileSync, spawn } from 'node:child_process';
import { closeSync, constants, mkdirSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export interface ProcessRow {
	readonly pid: number;
	readonly ppid: number;
	readonly group: number;
	readonly started: string;
	readonly command: string;
	readonly background: boolean;
}

export interface PeerHold {
	release(): { readonly held: number; readonly restored: number };
}

export interface HoldOptions {
	readonly intervalMs?: number;
	readonly within?: number;
	readonly state?: string;
	readonly sessionName?: string;
	readonly lockWaitMs?: number;
	readonly exclusive?: boolean;
	readonly holdWaitMs?: number;
	readonly table?: () => readonly ProcessRow[];
}

interface Owner {
	readonly pid: number;
	readonly started: string;
}

export type Mark = readonly [pid: number, started: string, group: number];

export interface Holding {
	readonly held: readonly Mark[];
	readonly kept: readonly Mark[];
	readonly bystanders: readonly Mark[];
}

export interface Claim {
	readonly taken: readonly ProcessRow[];
	readonly kept: readonly ProcessRow[];
	readonly bystanders: readonly ProcessRow[];
}

interface HoldState extends Holding {
	readonly id: string;
	readonly exclusive?: boolean;
	readonly owner: Owner;
}

interface Ledger {
	readonly holds: readonly HoldState[];
}

const TABLE = ['-axo', 'pid=,ppid=,pgid=,pri=,lstart=,comm='];
const ROW = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\S+\s+\S+\s+\d+\s+[\d:]+\s+\d+)\s+(.+?)\s*$/;
export const THROTTLED_PRIORITY = 4;
const O_EXLOCK = 0x20;
const LOCK = constants.O_RDWR | constants.O_CREAT | constants.O_NONBLOCK | O_EXLOCK;
const SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'] as const;
const MAX_DEPTH = 64;
const LAUNCHD = 1;
const GIVE_BACK_PASSES = 5;
const WATCH = '--watch';
const SESSION = 'claude';
const LOCK_WAIT_MS = 5000;
const LOCK_POLL_MS = 10;
const HOLD_WAIT_MS = 30 * 60 * 1000;
export const MAC_STATE_DIR = join(homedir(), 'Library', 'Caches', 'semmetree');
const DEFAULT_STATE = join(MAC_STATE_DIR, 'hold-peers-ledger.json');

const isSession = (command: string, name: string) => command === name || command.endsWith(`/${name}`);
const isCompilerCache = (command: string) => /(^|\/)sccache$/.test(command);

export function parseProcessTable(text: string): ProcessRow[] {
	const rows: ProcessRow[] = [];
	for (const line of text.split('\n')) {
		const match = ROW.exec(line);
		if (match)
			rows.push({
				pid: Number(match[1]),
				ppid: Number(match[2]),
				group: Number(match[3]),
				started: match[5]!.replace(/\s+/g, ' '),
				command: match[6]!,
				background: Number(match[4]) === THROTTLED_PRIORITY
			});
	}
	return rows;
}

function* ancestors(byPid: ReadonlyMap<number, ProcessRow>, row: ProcessRow): Generator<ProcessRow> {
	let up = byPid.get(row.ppid);
	for (let depth = 0; up !== undefined && up.pid !== row.pid && depth < MAX_DEPTH; depth++) {
		yield up;
		up = up.ppid === up.pid ? undefined : byPid.get(up.ppid);
	}
}

const index = (rows: readonly ProcessRow[]) => new Map(rows.map((row) => [row.pid, row]));

export function sessionOf(rows: readonly ProcessRow[], pid: number, name: string = SESSION): number | undefined {
	const byPid = index(rows);
	const row = byPid.get(pid);
	if (row === undefined) return undefined;
	for (const up of ancestors(byPid, row)) if (isSession(up.command, name)) return up.pid;
	return undefined;
}

export function peerWork(rows: readonly ProcessRow[], self: number | undefined, name: string = SESSION): ProcessRow[] {
	const byPid = index(rows);
	return rows.filter((row) => {
		if (isSession(row.command, name)) return false;
		if (isCompilerCache(row.command)) return true;
		for (const up of ancestors(byPid, row)) {
			if (up.pid === self) return false;
			if (isSession(up.command, name) || isCompilerCache(up.command)) return true;
		}
		return false;
	});
}

export function stillHeld(rows: readonly ProcessRow[], { held, kept, bystanders }: Holding): number[] {
	const byPid = index(rows);
	const live = (marks: readonly Mark[]) => new Set(marks.filter(([pid, started]) => byPid.get(pid)?.started === started).map(([pid]) => pid));
	const taken = live(held);
	const left = live([...kept, ...bystanders]);
	const owned = new Set(held.map(([, , group]) => group));
	for (const [, , group] of kept) owned.delete(group);
	const inherits = (row: ProcessRow) => {
		const line = [row, ...ancestors(byPid, row)];
		const nearest = line.find((up) => taken.has(up.pid) || left.has(up.pid));
		if (nearest !== undefined) return taken.has(nearest.pid);
		const orphaned = line.find((up) => up.ppid === LAUNCHD);
		return row.background && orphaned?.group === row.group && owned.has(row.group);
	};
	return rows
		.filter(inherits)
		.map((row) => row.pid)
		.sort((a, b) => a - b);
}

export function claim(
	table: readonly ProcessRow[],
	self: number | undefined,
	root: number | undefined,
	holding: Holding,
	name: string = SESSION,
	shared: ReadonlySet<number> = new Set()
): Claim {
	const scope = within(table, root);
	const inherited = new Set(stillHeld(scope, holding));
	const marked = new Set([...holding.held, ...holding.kept, ...holding.bystanders].map(([pid, started]) => `${pid} ${started}`));
	const unmarked = (row: ProcessRow) => !marked.has(`${row.pid} ${row.started}`);
	const fresh = peerWork(scope, self, name).filter(unmarked);
	const byPid = index(table);
	const scopeGroups = new Set(scope.map((row) => row.group));
	const orphanedInto = (row: ProcessRow) => {
		const line = [row, ...ancestors(byPid, row)];
		if (line.some((up) => isSession(up.command, name) || isSession(up.command, SESSION) || up.pid === self)) return false;
		const top = line.find((up) => up.ppid === LAUNCHD);
		return top?.group === row.group && (root === undefined || scopeGroups.has(row.group));
	};
	const adopted = table.filter((row) => shared.has(row.pid) && unmarked(row) && !fresh.includes(row) && orphanedInto(row));
	const taken = [...fresh.filter((row) => !row.background || inherited.has(row.pid) || shared.has(row.pid)), ...adopted];
	const passed = fresh.filter((row) => !taken.includes(row));
	const owned = new Set(holding.held.map(([, , group]) => group));
	const claimed = new Set(taken.map((row) => row.group).filter((group) => !owned.has(group)));
	const others = table.filter((row) => claimed.has(row.group) && unmarked(row) && !fresh.includes(row) && !adopted.includes(row));
	return { taken, kept: [...passed, ...others.filter((row) => row.background)], bystanders: others.filter((row) => !row.background) };
}

export function within(rows: readonly ProcessRow[], root: number | undefined): ProcessRow[] {
	if (root === undefined) return [...rows];
	const byPid = index(rows);
	return rows.filter((row) => row.pid === root || [...ancestors(byPid, row)].some((up) => up.pid === root));
}

export const processTable = () => parseProcessTable(execFileSync('ps', TABLE, { encoding: 'utf8', maxBuffer: 16 << 20 }));

function setClass(pid: number, background: boolean): boolean {
	try {
		execFileSync('taskpolicy', [background ? '-b' : '-B', '-p', String(pid)], { stdio: 'ignore' });
		return true;
	} catch {
		return false;
	}
}

const isRunning = (rows: readonly ProcessRow[], owner: Owner) => rows.some((row) => row.pid === owner.pid && row.started === owner.started);

let acquired = 0;

function writeLedger(path: string, ledger: Ledger): void {
	if (ledger.holds.length === 0) {
		rmSync(path, { force: true });
		return;
	}
	const temporary = `${path}.${process.pid}.tmp`;
	writeFileSync(temporary, JSON.stringify(ledger));
	renameSync(temporary, path);
}

function readLedger(path: string): Ledger {
	try {
		const parsed = JSON.parse(readFileSync(path, 'utf8')) as Partial<Ledger> & Partial<HoldState>;
		if (Array.isArray(parsed.holds)) return { holds: parsed.holds };
		return parsed.owner === undefined ? { holds: [] } : { holds: [{ ...(parsed as HoldState), id: `${parsed.owner.pid} ${parsed.owner.started}` }] };
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === 'ENOENT' || error instanceof SyntaxError) return { holds: [] };
		throw error;
	}
}

const pauseSync = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

function withLock<T>(path: string, waitMs: number, run: () => T): T {
	mkdirSync(dirname(path), { recursive: true });
	const deadline = Date.now() + waitMs;
	let lock: number | undefined;
	while (lock === undefined) {
		try {
			lock = openSync(`${path}.lock`, LOCK);
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== 'EAGAIN') throw error;
			if (Date.now() >= deadline) throw new Error(`hold-peers: the lock ${path}.lock stayed taken for ${waitMs} ms`);
			pauseSync(LOCK_POLL_MS);
		}
	}
	try {
		return run();
	} finally {
		closeSync(lock);
	}
}

export interface ProcessControl {
	table(): ProcessRow[];
	setClass(pid: number, background: boolean): boolean;
}

const system: ProcessControl = { table: processTable, setClass };

export function giveBack(holding: Holding, control: ProcessControl = system, others: readonly Holding[] = []): number {
	const restored = new Set<number>();
	for (let pass = 0; pass < GIVE_BACK_PASSES; pass++) {
		const table = control.table();
		const theirs = new Set(others.flatMap((other) => stillHeld(table, other)));
		const fresh = stillHeld(table, holding).filter((pid) => !restored.has(pid) && !theirs.has(pid));
		if (fresh.length === 0) break;
		for (const pid of fresh) if (control.setClass(pid, false)) restored.add(pid);
	}
	return restored.size;
}

function settle(path: string, waitMs: number, leaving?: HoldState): number {
	return withLock(path, waitMs, () => {
		const table = processTable();
		const { holds } = readLedger(path);
		const goes = (hold: HoldState) => hold.id === leaving?.id || !isRunning(table, hold.owner);
		const staying = holds.filter((hold) => !goes(hold));
		const leavers = holds.filter(goes);
		if (leaving !== undefined && !leavers.some((hold) => hold.id === leaving.id)) leavers.push(leaving);
		let restored = 0;
		for (const hold of leavers) {
			const count = giveBack(hold, system, staying);
			if (hold.id === leaving?.id) restored = count;
		}
		writeLedger(path, { holds: staying });
		return restored;
	});
}

function watch(path: string, id: string, owner: Owner, intervalMs: number, waitMs: number): void {
	const timer = setInterval(() => {
		const listed = readLedger(path).holds.some((hold) => hold.id === id);
		if (listed && isRunning(processTable(), owner)) return;
		if (!listed) {
			clearInterval(timer);
			return;
		}
		try {
			settle(path, waitMs);
			clearInterval(timer);
		} catch {}
	}, intervalMs);
}

export async function holdPeers(options: HoldOptions = {}): Promise<PeerHold> {
	if (process.platform !== 'darwin')
		throw new Error('--hold-peers moves other sessions to the efficiency cores with macOS taskpolicy, which this platform does not have');
	const intervalMs = options.intervalMs ?? 2000;
	const path = options.state ?? DEFAULT_STATE;
	const waitMs = options.lockWaitMs ?? LOCK_WAIT_MS;
	const readTable = options.table ?? processTable;
	const rows = readTable();
	const owner: Owner = { pid: process.pid, started: rows.find((row) => row.pid === process.pid)!.started };
	const name = options.sessionName ?? SESSION;
	const self = sessionOf(rows, process.pid, name);
	const held = new Map<number, Mark>();
	const kept = new Map<number, Mark>();
	const bystanders = new Map<number, Mark>();
	const holding = (): Holding => ({ held: [...held.values()], kept: [...kept.values()], bystanders: [...bystanders.values()] });
	const id = `${owner.pid} ${owner.started} ${acquired++}`;
	const exclusive = options.exclusive === true;
	const entry = (): HoldState => ({ id, owner, exclusive, ...holding() });
	const record = (ledger: Ledger) => writeLedger(path, { holds: [...ledger.holds.filter((hold) => hold.id !== id), entry()] });
	const holdDeadline = Date.now() + (options.holdWaitMs ?? HOLD_WAIT_MS);
	let waitingOn: number | undefined;
	for (;;) {
		settle(path, waitMs);
		const blocker = withLock(path, waitMs, () => {
			const ledger = readLedger(path);
			const blocking = ledger.holds.find((hold) => exclusive || hold.exclusive === true);
			if (blocking === undefined) record(ledger);
			return blocking;
		});
		if (blocker === undefined) break;
		if (Date.now() >= holdDeadline) throw new Error(`hold-peers: gave up waiting for the hold of pid ${blocker.owner.pid} to end`);
		if (blocker.owner.pid !== waitingOn) {
			waitingOn = blocker.owner.pid;
			process.stderr.write(`hold-peers: waiting for the hold of pid ${waitingOn} to end\n`);
		}
		await new Promise((resolve) => setTimeout(resolve, intervalMs));
	}
	const watchdog = spawn(process.execPath, [fileURLToPath(import.meta.url), WATCH, path, id, String(owner.pid), owner.started, String(Math.min(intervalMs, 500)), String(waitMs)], {
		detached: true,
		stdio: 'ignore'
	});
	watchdog.unref();
	let total = 0;
	let released = false;
	let timer: NodeJS.Timeout | undefined;
	const sweep = () => {
		withLock(path, waitMs, () => {
			if (released) return;
			const table = readTable();
			const ledger = readLedger(path);
			const shared = new Set(ledger.holds.filter((hold) => hold.id !== id).flatMap((hold) => stillHeld(table, hold)));
			const found = claim(table, self, options.within, holding(), name, shared);
			if (found.taken.length + found.kept.length + found.bystanders.length === 0) return;
			for (const [marks, group] of [
				[held, found.taken],
				[kept, found.kept],
				[bystanders, found.bystanders]
			] as const)
				for (const row of group) marks.set(row.pid, [row.pid, row.started, row.group]);
			record(ledger);
			const { taken } = found;
			const refused = taken.filter((row) => !setClass(row.pid, true));
			for (const row of refused) held.delete(row.pid);
			if (refused.length > 0) record(ledger);
			total += taken.length - refused.length;
		});
	};
	const release = () => {
		if (released) return { held: total, restored: 0 };
		const restored = settle(path, waitMs, entry());
		released = true;
		clearInterval(timer);
		for (const signal of SIGNALS) process.off(signal, onSignal);
		process.off('exit', release);
		watchdog.kill();
		return { held: total, restored };
	};
	const onSignal = (signal: NodeJS.Signals) => {
		try {
			release();
		} finally {
			process.kill(process.pid, signal);
		}
	};
	for (const signal of SIGNALS) process.once(signal, onSignal);
	process.once('exit', release);
	sweep();
	timer = setInterval(sweep, intervalMs);
	timer.unref();
	return { release };
}

if (process.argv[2] === WATCH && process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
	const [path, id, pid, started, intervalMs, waitMs] = process.argv.slice(3);
	watch(path!, id!, { pid: Number(pid), started: started! }, Number(intervalMs), Number(waitMs));
}
