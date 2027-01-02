import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createEngine } from '@semmetree/common';
import { probeDiagnostics } from '@semmetree/codegen';
import { PACKAGES_DIR, REPO_ROOT, grammarPackageDir } from '@semmetree/codegen/grammars';
import { loadCorpusEntries } from '@semmetree/codegen/corpus';
import { type GrammarName, PORTABLE_TABLE_FILE } from '@semmetree/model/grammars';
import type { PortableBuildTable } from '@semmetree/model/portable-table';
import type { Language, PortableLanguageAPI } from '@semmetree/types';
import { languageByName } from '../languages.ts';
import { generatedTable } from '../vocabulary/builds.ts';

const EXCEPTIONS_FILE = join(PACKAGES_DIR, 'tools', 'portable-input-exceptions.json');
const PROBE = 'inputs.ts';
const CALLS_PER_PROBE = 12_000;
const LONGEST_INPUT = 1_500;
const LONGEST_SWAPPED = 260;
const READS_PER_PATH = 12;
const SCALARS = ['a', 1, 2n, true] as const;
const NAME = 'aName';
const NAME_PATH = 'identifier';
const SIDES = ['onlyType', 'onlyBuild'] as const;

type Side = (typeof SIDES)[number];
type Given = 'everyRead' | 'everyWord';
type Structure = { readonly $path: string; readonly [key: string]: unknown };
type BuildFunction = (input: unknown) => unknown;
type QueriedNode = { readonly $query: () => { readonly $descendants: Iterable<QueriedNode> } };

export interface InputRow {
	readonly at: string;
	readonly how: string;
	readonly input: string;
	readonly refusal: string;
	readonly outcome: string;
}

export interface InputCensus extends Readonly<Record<Side, readonly InputRow[]>> {
	readonly grammar: string;
	readonly paths: number;
	readonly unread: readonly string[];
	readonly taken: number;
	readonly refused: number;
}

type Listed = Readonly<Record<Side, Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>>>;

export interface InputExceptions extends Listed, Readonly<Record<Given, Listed>> {
	readonly unread: readonly string[];
}

const isObject = (value: unknown): value is Readonly<Record<PropertyKey, unknown>> => typeof value === 'object' && value !== null && !Array.isArray(value);

const isStructure = (value: unknown): value is Structure => isObject(value) && typeof value['$path'] === 'string';

const holdsNode = (value: unknown): boolean => (Array.isArray(value) ? value.some(holdsNode) : isObject(value) && ('$type' in value || Object.values(value).some(holdsNode)));

const CALL: unique symbol = Symbol('a call in the source text of an input');

const sourceOf = (value: unknown): string => {
	if (isObject(value) && CALL in value) return String(value[CALL]);
	if (typeof value === 'bigint') return `${value}n`;
	if (Array.isArray(value)) return `[${value.map(sourceOf).join(', ')}]`;
	if (!isObject(value)) return JSON.stringify(value);
	const members = Object.entries(value).filter(([, held]) => held !== undefined);
	return `{ ${members.map(([key, held]) => `${JSON.stringify(key)}: ${sourceOf(held)}`).join(', ')} }`;
};

const nameOf = (value: unknown): string => (isStructure(value) ? value.$path : typeof value);

const shapeOf = (value: unknown): string => (Array.isArray(value) ? `[${[...new Set(value.map(nameOf))].sort().join()}]` : nameOf(value));

const without = (structure: Structure, key: string): Structure => {
	const { [key]: _, ...rest } = structure;
	return rest as Structure;
};

const byLength = (a: Structure, b: Structure): number => sourceOf(a).length - sourceOf(b).length;

export function readsByPath(roots: readonly unknown[]): ReadonlyMap<string, readonly Structure[]> {
	const found = new Map<string, Map<string, Structure>>();
	const collect = (value: unknown): void => {
		if (Array.isArray(value)) return value.forEach(collect);
		if (!isObject(value) || '$type' in value) return;
		Object.values(value).forEach(collect);
		if (!isStructure(value) || holdsNode(value)) return;
		const at = found.get(value.$path) ?? found.set(value.$path, new Map()).get(value.$path)!;
		const shape = Object.entries(value)
			.map(([key, held]) => `${key}:${shapeOf(held)}`)
			.join();
		const held = at.get(shape);
		if (held === undefined || byLength(value, held) < 0) at.set(shape, value);
	};
	collect(roots);
	return new Map([...found].map(([path, shapes]) => [path, [...shapes.values()].sort(byLength)]));
}

export function functionsByPath(functions: object): ReadonlyMap<string, BuildFunction> {
	const found = new Map<string, BuildFunction>();
	const walk = (at: object, path: readonly string[]): void => {
		for (const [name, held] of Object.entries(at)) {
			if (typeof held === 'function') found.set([...path, name].join('.'), held as BuildFunction);
			if (typeof held === 'function' || isObject(held)) walk(held, [...path, name]);
		}
	};
	walk(functions, []);
	return found;
}

const functionAt = (functions: object, path: string): BuildFunction | undefined => path.split('.').reduce<unknown>((at, name) => (at as Readonly<Record<string, unknown>> | undefined)?.[name], functions) as BuildFunction | undefined;

type Change = readonly [how: string, value: unknown];

const valueChanges = (value: unknown): readonly Change[] => [
	['its value as text', String(value)],
	...(typeof value === 'number' && Number.isInteger(value) ? ([['its value as a bigint', BigInt(value)]] as const) : []),
	...(typeof value === 'bigint' ? ([['its value as a number', Number(value)]] as const) : [])
];

const slotChanges = (value: unknown): readonly Change[] => {
	const list = Array.isArray(value);
	const scalars = ['a', 1, true].map((scalar): Change => [`a ${typeof scalar}`, list ? [scalar] : scalar]);
	if (list)
		return [
			...scalars,
			['an empty list', []],
			...(value.length > 0 ? ([['one item, no list', value[0]]] as const) : []),
			...(value.length > 1 ? ([['a list of one', [value[0]]]] as const) : []),
			...(value.length === 1 ? ([['a list of two', [value[0], value[0]]]] as const) : [])
		];
	return [
		...scalars,
		['a list of its value', [value]],
		['a list of two of its value', [value, value]],
		['an empty list', []],
		...(isStructure(value) ? ([[`${value.$path} without its $path`, without(value, '$path')]] as const) : []),
		...(isStructure(value) && '$value' in value ? ([[`the bare $value of ${value.$path}`, value['$value']]] as const) : [])
	];
};

interface InputCase {
	readonly path: string;
	readonly at: string;
	readonly how: string;
	readonly input: unknown;
	readonly source?: string;
}

function* ownCases(path: string, reads: readonly Structure[], built: readonly Structure[]): Iterable<InputCase> {
	for (const bare of SCALARS) yield { path, at: path, how: `a bare ${typeof bare}`, input: bare };
	yield { path, at: path, how: 'only the path', input: { $path: path } };
	for (const $value of [...SCALARS, 1.5]) yield { path, at: `${path}.$value`, how: `only a ${typeof $value}`, input: { $path: path, $value } };
	for (const read of reads.slice(0, READS_PER_PATH)) {
		yield { path, at: path, how: 'a read', input: read };
		if (!built.includes(read)) continue;
		const listed = read['$modifiers'];
		if (Array.isArray(listed) && listed.length > 0) yield { path: [path, ...listed].join('.'), at: `${path}.$modifiers`, how: 'as steps', input: without(read, '$modifiers') };
		if (!('$value' in read)) yield { path, at: `${path}.$value`, how: 'a text beside the slots', input: { ...read, $value: 'a' } };
		for (const [slot, value] of Object.entries(read)) {
			if (slot === '$path' || slot === '$at') continue;
			const at = `${path}.${slot}`;
			yield { path, at, how: 'left out', input: without(read, slot) };
			if (slot === '$modifiers') continue;
			for (const [how, changed] of slot === '$value' ? valueChanges(value) : slotChanges(value)) yield { path, at, how, input: { ...read, [slot]: changed } };
		}
	}
}

function* swappedCases(path: string, reads: readonly Structure[], pool: readonly unknown[]): Iterable<InputCase> {
	const holders = new Map<string, Structure>();
	for (const read of reads) for (const slot of Object.keys(read)) if (!slot.startsWith('$') && !holders.has(slot)) holders.set(slot, read);
	for (const [slot, read] of holders)
		for (const value of pool) yield { path, at: `${path}.${slot}`, how: nameOf(value), input: { ...read, [slot]: Array.isArray(read[slot]) ? [value] : value } };
}

interface LeafPlace {
	readonly at: string;
	readonly holder?: string;
	readonly held: string | Structure;
	readonly text?: true;
	readonly put: (value: unknown) => unknown;
}

function* leafPlaces(structure: Structure, path: string, holder?: string): Iterable<LeafPlace> {
	const { $value: text } = structure;
	if (typeof text === 'string') {
		if (holder === undefined) yield { at: path, held: text, text: true, put: (item) => item };
		yield { at: `${path}.$value`, holder, held: text, text: true, put: ($value) => ({ ...structure, $value }) };
	}
	for (const [slot, value] of Object.entries(structure)) {
		if (slot.startsWith('$')) continue;
		const at = `${path}.${slot}`;
		const list = Array.isArray(value);
		for (const [i, held] of (list ? value : [value]).entries()) {
			const put = (item: unknown): Structure => ({ ...structure, [slot]: list ? value.with(i, item) : item });
			if (typeof held === 'string' || (isStructure(held) && '$value' in held)) yield { at, holder, held, put };
			if (isStructure(held)) for (const inner of leafPlaces(held, held.$path, at)) yield { ...inner, put: (item) => put(inner.put(item)) };
		}
	}
}

const callOf = (path: string, input: unknown): string => `build${path.split('.').map((name) => `[${JSON.stringify(name)}]`).join('')}(${sourceOf(input)})`;

function* leafCases(path: string, built: readonly Structure[], functions: ReadonlyMap<string, BuildFunction>, words: readonly string[], everyWord: boolean, tried: Set<string>): Iterable<InputCase> {
	const build = functions.get(path)!;
	for (const read of built)
		for (const { at, holder, held, text, put } of leafPlaces(read, path)) {
			const place = holder === undefined ? at : `a structure's ${at}`;
			const name = typeof held === 'string';
			const leaf = name ? { path: NAME_PATH, input: NAME } : { path: held.$path, input: held };
			const key = `${holder} ${at} ${leaf.path}`;
			if (tried.has(key) || (name && !('node' in builtFrom(build, put(NAME))))) continue;
			tried.add(key);
			const made = text === undefined && functions.has(leaf.path) ? builtFrom(functions.get(leaf.path)!, leaf.input) : undefined;
			if (made !== undefined && 'node' in made && isObject(made.node)) yield { path, at: place, how: `a built ${leaf.path}`, input: put(made.node), source: sourceOf(put({ [CALL]: callOf(leaf.path, leaf.input) })) };
			if (!name) continue;
			const refused = words.filter((word) => !('node' in builtFrom(build, put(word))));
			const [first] = refused;
			for (const word of everyWord ? words : words.filter((word) => word === first || !refused.includes(word))) yield { path, at: place, how: 'a word', input: put(word) };
		}
}

function typeRefusals(grammar: string, cases: readonly InputCase[]): ReadonlyMap<number, string> {
	const dir = grammarPackageDir(grammar as GrammarName);
	const refusals = new Map<number, string>();
	const calls = cases.map(({ path, input, source }) => `${callOf(path, source === undefined ? input : { [CALL]: source })};`);
	for (let from = 0; from < cases.length; from += CALLS_PER_PROBE) {
		const text = [`import { portableBuild as build } from '${join(dir, 'src/portable/build.ts')}';`, ...calls.slice(from, from + CALLS_PER_PROBE)].join('\n');
		for (const { file, line, head, message } of probeDiagnostics({ extends: join(dir, 'tsconfig.json'), sources: { [PROBE]: text } }, REPO_ROOT)) {
			if (file?.endsWith(PROBE) !== true || line === undefined || line < 2) throw new Error(`the inputs of ${grammar} fail other than by a refused call: ${head}`);
			refusals.set(from + line - 2, message);
		}
	}
	return refusals;
}

type Built = { readonly node: unknown } | { readonly refusal: string };

const builtFrom = (build: BuildFunction, input: unknown): Built => {
	try {
		return { node: build(input) };
	} catch (error) {
		return { refusal: (error as Error).message.split('\n')[0]! };
	}
};

const wordsOf = (grammar: string): readonly string[] => [...new Set((generatedTable<PortableBuildTable>(grammar as GrammarName, PORTABLE_TABLE_FILE).slotWords ?? []).flatMap((list) => Object.keys(list)))].sort();

export async function inputCensus(grammar: string, given: readonly Given[] = []): Promise<InputCensus> {
	const language = (await languageByName(grammar)) as Language<PortableLanguageAPI>;
	using strict = await createEngine(language, { api: 'strict' });
	using portable = await createEngine(language, { api: 'portable' });
	const reads = readsByPath(
		loadCorpusEntries(grammar).flatMap(({ source }) => {
			const root = strict.parse(source) as unknown as QueriedNode;
			return [root, ...root.$query().$descendants].map((node) => portable.project(node as never));
		})
	);
	const functions = functionsByPath(portable.build);
	const buildable = new Map([...functions].map(([path, build]) => [path, (reads.get(path) ?? []).filter((read) => 'node' in builtFrom(build, read))] as const));
	const smallest = [...reads].map(([path, own]) => (buildable.get(path) ?? own)[0]);
	const pool = given.includes('everyRead') ? [...SCALARS, ...smallest.filter((read) => read !== undefined && sourceOf(read).length < LONGEST_SWAPPED)] : [];
	const cases = new Map<string, InputCase>();
	const words = wordsOf(grammar);
	const tried = new Set<string>();
	for (const [path, built] of buildable)
		for (const made of [...ownCases(path, reads.get(path) ?? [], built), ...swappedCases(path, built, pool), ...leafCases(path, built, functions, words, given.includes('everyWord'), tried)]) {
			const text = `${made.path} ${made.source ?? sourceOf(made.input)}`;
			if (text.length <= LONGEST_INPUT && !cases.has(text)) cases.set(text, made);
		}
	const made = [...cases.values()];
	const byType = typeRefusals(grammar, made);
	const rows: Record<Side, InputRow[]> = { onlyType: [], onlyBuild: [] };
	const counts = { taken: 0, refused: 0 };
	for (const [i, { path, at, how, input, source = sourceOf(input) }] of made.entries()) {
		const build = functionAt(portable.build, path);
		const [type, built] = [byType.get(i), build === undefined ? { refusal: `no step leads to ${path}` } : builtFrom(build, input)];
		if ('node' in built) {
			if (type === undefined) counts.taken++;
			else rows.onlyBuild.push({ at, how, input: source, refusal: type, outcome: String(portable.render(built.node as never)) });
		} else if (type === undefined) rows.onlyType.push({ at, how, input: source, refusal: built.refusal, outcome: built.refusal });
		else counts.refused++;
	}
	return { grammar, paths: functions.size, unread: [...functions.keys()].filter((path) => !reads.has(path)).sort(), ...counts, ...rows };
}

export const inputExceptions = (): Readonly<Record<string, InputExceptions>> => JSON.parse(readFileSync(EXCEPTIONS_FILE, 'utf8'));

const TAKEN_BY: Readonly<Record<Side, string>> = { onlyType: 'only the type takes', onlyBuild: 'only the build takes' };

export function censusChanges(census: InputCensus, exceptions: InputExceptions, given: readonly Given[] = []): readonly string[] {
	const changes = SIDES.flatMap((side) => {
		const found = new Map(census[side].map((row) => [`${row.at}, ${row.how}: ${row.outcome}`, row]));
		const listed = new Set(
			[exceptions[side], ...given.map((cases) => exceptions[cases][side])].flatMap((reasons) => Object.values(reasons).flatMap((places) => Object.entries(places).flatMap(([place, outcomes]) => outcomes.map((outcome) => `${place}: ${outcome}`))))
		);
		return [
			...[...found].flatMap(([key, { input, refusal }]) => (listed.has(key) ? [] : [`${TAKEN_BY[side]} ${key}\n    ${input}\n    ${refusal}`])),
			...[...listed].flatMap((key) => (found.has(key) ? [] : [`${TAKEN_BY[side]} no longer ${key}: take it off the list`]))
		];
	});
	const [unread, listed] = [new Set(census.unread), new Set(exceptions.unread)];
	return [
		...changes,
		...[...unread].flatMap((path) => (listed.has(path) ? [] : [`no corpus source reads as ${path}, so its build function isn't compared`])),
		...[...listed].flatMap((path) => (unread.has(path) ? [] : [`a corpus source reads as ${path} now: take it off the list`]))
	];
}

export interface PortableInputCensusOptions {
	readonly grammars?: readonly string[];
	readonly everyRead?: boolean;
	readonly everyWord?: boolean;
	readonly rows?: boolean;
}

const NONE: Listed = { onlyType: {}, onlyBuild: {} };

export async function run({ grammars, everyRead = false, everyWord = false, rows = false }: PortableInputCensusOptions = {}): Promise<number> {
	const exceptions = inputExceptions();
	const given: readonly Given[] = [...(everyRead ? (['everyRead'] as const) : []), ...(everyWord ? (['everyWord'] as const) : [])];
	let code = 0;
	for (const grammar of grammars ?? Object.keys(exceptions)) {
		const census = await inputCensus(grammar, given);
		const { paths, unread, taken, refused } = census;
		const [onlyType, onlyBuild] = SIDES.map((side) => census[side].length) as [number, number];
		const changes = censusChanges(census, exceptions[grammar] ?? { ...NONE, everyRead: NONE, everyWord: NONE, unread: [] }, given);
		process.stdout.write(
			`${grammar}: ${paths} build functions, ${unread.length} with no corpus read; ${taken + refused + onlyType + onlyBuild} inputs: ${taken} both take, ${refused} both refuse, ${onlyType} only the type takes, ${onlyBuild} only the build takes; ${changes.length} not as listed\n${changes.map((change) => `  ${change}\n`).join('')}`
		);
		if (rows) for (const side of SIDES) for (const row of census[side]) process.stdout.write(`${JSON.stringify({ grammar, side, ...row })}\n`);
		if (changes.length > 0) code = 1;
	}
	return code;
}
