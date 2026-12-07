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
	readonly inputs?: Readonly<Record<string, string>>;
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

interface Ran {
	readonly outputs: Values;
	readonly inputs: Values;
}

function ranOf(run: IdentityRun): Ran {
	const outputs = new Map<string, string>();
	(run.byEntry ?? []).forEach((entry, at) => {
		const name = `#${at} ${entry.name}`;
		if (entry.rendered !== undefined) outputs.set(JSON.stringify([name, 'render']), entry.rendered);
		for (const [key, hash] of Object.entries(entry.edits)) outputs.set(JSON.stringify([name, `edit ${key}`]), hash);
	});
	for (const [key, value] of Object.entries(run.facts)) outputs.set(JSON.stringify(['batch', key]), value);
	return { outputs, inputs: new Map(Object.entries(run.inputs ?? {}).map(([key, value]) => [JSON.stringify(['inputs', key]), value])) };
}

const entryKey = (id: string): EntryKey => {
	const [entry, key] = JSON.parse(id) as [string, string];
	return { entry, key };
};

const union = (...maps: readonly Values[]): string[] => [...new Set(maps.flatMap((map) => [...map.keys()]))];

const differing = (one: Values, other: Values): string[] => union(one, other).filter((key) => one.get(key) !== other.get(key));

export function judgeIdentity(versions: readonly Version[], identity: string, runs: readonly IdentityRun[]): IdentityVerdict {
	if (!versions.some((version) => version.name === identity)) throw new Error(`--identity ${identity} names no measured version`);
	const base = versions[0]!.name;
	const grouped = new Map<string, { kind: WorkerKind; grammar: string; first: Map<string, Ran> }>();
	const mismatches: (IdentityMismatch & { apart: EntryKey[] })[] = [];
	const note = (version: string, kind: WorkerKind, grammar: string, against: string, apart: readonly string[]): void => {
		if (!apart.length) return;
		let mismatch = mismatches.find((m) => m.version === version && m.kind === kind && m.grammar === grammar && m.against === against);
		if (mismatch === undefined) mismatches.push((mismatch = { version, kind, grammar, against, apart: [] }));
		for (const key of apart.map(entryKey)) if (!mismatch.apart.some((known) => known.entry === key.entry && known.key === key.key)) mismatch.apart.push(key);
	};
	for (const run of runs) {
		const id = `${run.kind} ${run.grammar}`;
		const group = grouped.get(id) ?? { kind: run.kind, grammar: run.grammar, first: new Map<string, Ran>() };
		grouped.set(id, group);
		const ran = ranOf(run);
		const first = group.first.get(run.version);
		if (first === undefined) group.first.set(run.version, ran);
		else note(run.version, run.kind, run.grammar, FIRST_RUN, [...differing(first.outputs, ran.outputs), ...differing(first.inputs, ran.inputs)]);
	}
	const differs: DifferingEntry[] = [];
	const held = new Map(versions.map((version) => [version.name, { version: version.name, atIdentity: 0, atBase: 0 }]));
	for (const { kind, grammar, first } of grouped.values()) {
		const wanted = first.get(identity)?.outputs;
		const baseRan = first.get(base);
		if (wanted === undefined || baseRan === undefined) continue;
		const fallback = baseRan.outputs;
		const fromBase = new Set(differing(wanted, fallback));
		differs.push(...[...fromBase].map((id) => ({ kind, grammar, ...entryKey(id) })));
		for (const version of versions) {
			const ran = first.get(version.name);
			if (ran === undefined) continue;
			const values = ran.outputs;
			const apart = union(wanted, fallback, values).filter((key) => values.get(key) !== wanted.get(key) && !(fromBase.has(key) && values.get(key) === fallback.get(key)));
			note(version.name, kind, grammar, identity, apart);
			if (version.name !== base) note(version.name, kind, grammar, base, differing(baseRan.inputs, ran.inputs));
			const counts = held.get(version.name)!;
			for (const key of fromBase) {
				if (values.get(key) === wanted.get(key)) counts.atIdentity++;
				if (values.get(key) === fallback.get(key)) counts.atBase++;
			}
			if (version.storage !== 'arena') continue;
			const object = versions.find((other) => other.tree === version.tree && other.storage === 'object' && first.has(other.name));
			if (object === undefined) continue;
			note(version.name, kind, grammar, object.name, differing(first.get(object.name)!.outputs, values));
		}
	}
	return { version: identity, differs, held: [...held.values()], mismatches };
}
