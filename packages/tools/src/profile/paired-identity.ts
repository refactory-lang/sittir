import type { Version } from './paired-gate.ts';
import type { WorkerKind } from './paired-kinds.ts';
import type { EntryHashes } from './paired-workloads.ts';

export interface EntryKey {
	readonly entry: string;
	readonly key: string;
}

export interface IdentityRun {
	readonly version: string;
	readonly kind: WorkerKind;
	readonly grammar: string;
	readonly byEntry?: readonly EntryHashes[];
	readonly facts: Readonly<Record<string, string>>;
}

export interface IdentityMismatch {
	readonly version: string;
	readonly kind: WorkerKind;
	readonly grammar: string;
	readonly against: string;
	readonly apart: readonly EntryKey[];
}

export interface DifferingEntry extends EntryKey {
	readonly kind: WorkerKind;
	readonly grammar: string;
}

export interface IdentityVerdict {
	readonly version: string;
	readonly differs: readonly DifferingEntry[];
	readonly held: readonly { readonly version: string; readonly atIdentity: number; readonly atBase: number }[];
	readonly mismatches: readonly IdentityMismatch[];
}

export const FIRST_RUN = 'its first run';

type Values = ReadonlyMap<string, string>;

function valuesOf(run: IdentityRun): Values {
	const values = new Map<string, string>();
	(run.byEntry ?? []).forEach((entry, at) => {
		const name = `#${at} ${entry.name}`;
		if (entry.rendered !== undefined) values.set(JSON.stringify([name, 'render']), entry.rendered);
		for (const [key, hash] of Object.entries(entry.edits)) values.set(JSON.stringify([name, `edit ${key}`]), hash);
	});
	for (const [key, value] of Object.entries(run.facts)) values.set(JSON.stringify(['batch', key]), value);
	return values;
}

const entryKey = (id: string): EntryKey => {
	const [entry, key] = JSON.parse(id) as [string, string];
	return { entry, key };
};

const union = (...maps: readonly Values[]): string[] => [...new Set(maps.flatMap((map) => [...map.keys()]))];

export function judgeIdentity(versions: readonly Version[], identity: string, runs: readonly IdentityRun[]): IdentityVerdict {
	if (!versions.some((version) => version.name === identity)) throw new Error(`--identity ${identity} names no measured version`);
	const base = versions[0]!.name;
	const grouped = new Map<string, { kind: WorkerKind; grammar: string; first: Map<string, Values> }>();
	const mismatches: IdentityMismatch[] = [];
	const note = (version: string, kind: WorkerKind, grammar: string, against: string, apart: readonly string[]): void => {
		if (!apart.length || mismatches.some((m) => m.version === version && m.kind === kind && m.grammar === grammar && m.against === against)) return;
		mismatches.push({ version, kind, grammar, against, apart: apart.map(entryKey) });
	};
	for (const run of runs) {
		const id = `${run.kind} ${run.grammar}`;
		const group = grouped.get(id) ?? { kind: run.kind, grammar: run.grammar, first: new Map<string, Values>() };
		grouped.set(id, group);
		const values = valuesOf(run);
		const first = group.first.get(run.version);
		if (first === undefined) group.first.set(run.version, values);
		else note(run.version, run.kind, run.grammar, FIRST_RUN, union(first, values).filter((key) => first.get(key) !== values.get(key)));
	}
	const differs: DifferingEntry[] = [];
	const held = new Map(versions.map((version) => [version.name, { version: version.name, atIdentity: 0, atBase: 0 }]));
	for (const { kind, grammar, first } of grouped.values()) {
		const wanted = first.get(identity);
		const fallback = first.get(base);
		if (wanted === undefined || fallback === undefined) continue;
		const fromBase = new Set(union(wanted, fallback).filter((key) => wanted.get(key) !== fallback.get(key)));
		differs.push(...[...fromBase].map((id) => ({ kind, grammar, ...entryKey(id) })));
		for (const version of versions) {
			const values = first.get(version.name);
			if (values === undefined) continue;
			const apart = union(wanted, fallback, values).filter((key) => values.get(key) !== wanted.get(key) && !(fromBase.has(key) && values.get(key) === fallback.get(key)));
			note(version.name, kind, grammar, identity, apart);
			const counts = held.get(version.name)!;
			for (const key of fromBase) {
				if (values.get(key) === wanted.get(key)) counts.atIdentity++;
				if (values.get(key) === fallback.get(key)) counts.atBase++;
			}
			if (version.storage !== 'arena') continue;
			const object = versions.find((other) => other.tree === version.tree && other.storage === 'object' && first.has(other.name));
			if (object === undefined) continue;
			const stored = first.get(object.name)!;
			note(version.name, kind, grammar, object.name, union(stored, values).filter((key) => stored.get(key) !== values.get(key)));
		}
	}
	return { version: identity, differs, held: [...held.values()], mismatches };
}
