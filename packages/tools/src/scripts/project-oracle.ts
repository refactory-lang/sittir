import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

import { byteLength, sourceSpans, type ByteSpan } from '@sittir/common';

export const UNRESOLVED_REASONS = [
	'dynamic',
	'external',
	'member',
	'undeclared',
	'unclassified',
	'ambiguous',
	'missing context'
] as const;

type UnresolvedReason = (typeof UNRESOLVED_REASONS)[number];

export interface Site {
	readonly root: string;
	readonly span: ByteSpan;
}

type Expectation =
	| { readonly declares: string }
	| { readonly uses: string }
	| { readonly unresolved: UnresolvedReason };

export type LabeledSite = Site & Expectation & { readonly label: string };

export interface ProjectCase {
	readonly name: string;
	readonly sources: ReadonlyMap<string, string>;
	readonly sites: readonly LabeledSite[];
}

interface WrittenSite {
	readonly label: string;
	readonly text: string;
	readonly at: readonly [start: number, end: number];
	readonly declares?: string;
	readonly uses?: string;
	readonly unresolved?: string;
}

interface WrittenRoot {
	readonly label: string;
	readonly file: string;
	readonly sites: readonly WrittenSite[];
}

interface Bound {
	readonly declarations: readonly Site[];
	readonly uses: readonly Site[];
	readonly unresolved?: never;
}

interface Unbound {
	readonly unresolved: UnresolvedReason;
	readonly declarations?: never;
	readonly uses?: never;
}

export type ResolvedSite = Site & (Bound | Unbound);

export interface ServedSite extends Site {
	readonly definitions: readonly Site[] | undefined;
}

interface ServerComparison {
	readonly agreements: number;
	readonly unresolved: Readonly<Partial<Record<UnresolvedReason, number>>>;
	readonly excluded: number;
	readonly unanswered: readonly string[];
	readonly partial: readonly string[];
	readonly disagreements: readonly string[];
}

export type PositionEncoding = 'utf-8' | 'utf-16' | 'utf-32';

interface ServerPosition {
	readonly line: number;
	readonly character: number;
}

interface ServerRange {
	readonly start: ServerPosition;
	readonly end: ServerPosition;
}

interface Binding {
	readonly declarations: Site[];
	readonly uses: Site[];
}

const NAMES = new Intl.ListFormat('en-GB', { type: 'conjunction' });

const isReason = (text: string): text is UnresolvedReason => (UNRESOLVED_REASONS as readonly string[]).includes(text);
const placeText = ({ root, span }: Site): string => `${root} ${span.start}..${span.end}`;
const placesOf = (sites: readonly Site[]): string[] => sites.map(placeText).sort();
const directoriesIn = (directory: string): string[] =>
	readdirSync(directory, { withFileTypes: true })
		.filter((entry) => entry.isDirectory())
		.map((entry) => entry.name)
		.sort();

function expectationOf(site: string, { declares, uses, unresolved }: WrittenSite): Expectation {
	if ([declares, uses, unresolved].filter((given) => given !== undefined).length !== 1)
		throw new Error(`${site}: give one of declares, uses and unresolved`);
	if (declares !== undefined) return { declares };
	if (uses !== undefined) return { uses };
	if (!isReason(unresolved!)) throw new Error(`${site}: ${unresolved} is not a reason a name stays unresolved`);
	return { unresolved };
}

function bindingsOf(sites: readonly LabeledSite[]): Map<string, Binding> {
	const bindings = new Map<string, Binding>();
	const of = (name: string): Binding => {
		if (!bindings.has(name)) bindings.set(name, { declarations: [], uses: [] });
		return bindings.get(name)!;
	};
	for (const site of sites) {
		if ('declares' in site) of(site.declares).declarations.push(site);
		else if ('uses' in site) of(site.uses).uses.push(site);
	}
	return bindings;
}

export function projectCase(name: string, roots: readonly WrittenRoot[], read: (file: string) => string): ProjectCase {
	const sources = new Map<string, string>();
	const sites: LabeledSite[] = [];
	const labels = new Map<string, string>();
	for (const { label: root, file, sites: written } of roots) {
		if (sources.has(root)) throw new Error(`${name}: two roots are labeled "${root}"`);
		const source = read(file);
		const bytes = Buffer.from(source);
		sources.set(root, source);
		for (const site of written) {
			const { label, text } = site;
			const [start, end] = site.at;
			const named = `${name} "${label}"`;
			if (start >= end || bytes.indexOf(text, start) !== start || start + byteLength(text) !== end)
				throw new Error(
					`${named}: "${text}" is not the text at ${file} ${start}..${end}, which reads "${bytes.subarray(start, end)}"`
				);
			const place = placeText({ root, span: { start, end } });
			const beside = labels.get(place);
			if (beside !== undefined) throw new Error(`${name}: "${beside}" and "${label}" label one place`);
			if (sites.some((other) => other.label === label)) throw new Error(`${name}: two sites are labeled "${label}"`);
			labels.set(place, label);
			sites.push({ root, span: { start, end }, label, ...expectationOf(named, site) });
		}
	}
	const bindings = bindingsOf(sites);
	for (const site of sites) {
		if ('uses' in site && bindings.get(site.uses)!.declarations.length === 0)
			throw new Error(`${name} "${site.label}": nothing declares ${site.uses}`);
	}
	return { name, sources, sites };
}

export function projectCases(directory: string): ProjectCase[] {
	return directoriesIn(directory).flatMap((grammar) =>
		directoriesIn(join(directory, grammar)).map((name) => {
			const read = (file: string): string => readFileSync(join(directory, grammar, name, file), 'utf8');
			return projectCase(`${grammar}/${name}`, JSON.parse(read('expected.json')).roots, read);
		})
	);
}

const samePlaces = (some: readonly Site[], others: readonly Site[]): boolean =>
	isDeepStrictEqual(placesOf(some), placesOf(others));

const timesAnswered = (times: number): string => (times === 0 ? 'never answered' : `answered ${times} times`);

function isPartOf(some: readonly Site[], all: readonly Site[]): boolean {
	const places = new Set(placesOf(some));
	return places.size === some.length && places.isSubsetOf(new Set(placesOf(all)));
}

function comparing<A extends Site>({ name, sites }: ProjectCase, answers: readonly A[]) {
	const labels = new Map(sites.map((site) => [placeText(site), `"${site.label}"`]));
	const bindings = bindingsOf(sites);
	const given = Map.groupBy(answers, placeText);
	const named = (places: readonly Site[]): string =>
		places.length === 0
			? 'none'
			: NAMES.format(places.map((place) => labels.get(placeText(place)) ?? placeText(place)));
	return {
		named,
		wanted: (what: string, places: readonly Site[]): string =>
			places.length === 0 ? `no ${what}s` : `the ${what}${places.length === 1 ? '' : 's'} ${named(places)}`,
		bindingAt: (site: Exclude<LabeledSite, { readonly unresolved: UnresolvedReason }>): Binding =>
			bindings.get('declares' in site ? site.declares : site.uses)!,
		bySite: sites.map((site) => ({ site, at: `${name} "${site.label}"`, found: given.get(placeText(site)) ?? [] })),
		misplaced: [...given.keys()]
			.filter((place) => !labels.has(place))
			.map((place) => `${name} ${place}: answered, but the case labels no name there`)
	};
}

export function compareResolver(project: ProjectCase, answers: readonly ResolvedSite[]): readonly string[] {
	const { named, wanted, bindingAt, bySite, misplaced } = comparing(project, answers);
	const wrongAt = (site: LabeledSite, [answer, ...more]: readonly ResolvedSite[]): string | undefined => {
		if (answer === undefined || more.length > 0) return timesAnswered(answer === undefined ? 0 : more.length + 1);
		const got = [
			...(answer.declarations === undefined ? [] : [named(answer.declarations)]),
			...(answer.unresolved === undefined ? [] : [`no binding (${answer.unresolved})`])
		].join(' beside ');
		if ('unresolved' in site)
			return answer.declarations === undefined && answer.unresolved === site.unresolved
				? undefined
				: `expected no binding (${site.unresolved}), got ${got}`;
		const { declarations, uses } = bindingAt(site);
		if (answer.unresolved !== undefined || !samePlaces(answer.declarations, declarations))
			return `expected ${wanted('declaration', declarations)}, got ${got}`;
		return samePlaces(answer.uses, uses) ? undefined : `expected ${wanted('use', uses)}, got ${named(answer.uses)}`;
	};
	const wrong = bySite.flatMap(({ site, at, found }) => {
		const why = wrongAt(site, found);
		return why === undefined ? [] : [`${at}: ${why}`];
	});
	return [...wrong, ...misplaced];
}

export function compareServer(project: ProjectCase, answers: readonly ServedSite[]): ServerComparison {
	const { named, wanted, bindingAt, bySite, misplaced } = comparing(project, answers);
	const unresolved: Partial<Record<UnresolvedReason, number>> = {};
	const unanswered: string[] = [];
	const partial: string[] = [];
	const disagreements: string[] = [];
	let agreements = 0;
	let excluded = 0;
	for (const { site, at, found } of bySite) {
		const definitions = found[0]?.definitions;
		if (found.length !== 1) disagreements.push(`${at}: ${timesAnswered(found.length)}`);
		else if (definitions === undefined) excluded++;
		else if ('unresolved' in site) {
			const reason = site.unresolved;
			if (definitions.length === 0) unresolved[reason] = (unresolved[reason] ?? 0) + 1;
			else if (reason === 'external' && definitions.every(({ root }) => !project.sources.has(root))) agreements++;
			else disagreements.push(`${at}: expected no binding (${reason}), got ${named(definitions)}`);
		} else {
			const { declarations } = bindingAt(site);
			if (definitions.length === 0) unanswered.push(at);
			else if (samePlaces(definitions, declarations)) agreements++;
			else if (isPartOf(definitions, declarations))
				partial.push(`${at}: got ${named(definitions)}, of ${declarations.length} declarations`);
			else disagreements.push(`${at}: expected ${wanted('declaration', declarations)}, got ${named(definitions)}`);
		}
	}
	return { agreements, unresolved, excluded, unanswered, partial, disagreements: [...disagreements, ...misplaced] };
}

const UNITS: Readonly<Record<PositionEncoding, (character: string) => number>> = {
	'utf-8': byteLength,
	'utf-16': (character) => character.length,
	'utf-32': () => 1
};

export function serverSpans(source: string, encoding: PositionEncoding): (range: ServerRange) => ByteSpan {
	const spans = sourceSpans(source);
	const lines: { readonly from: number; readonly text: string }[] = [];
	let next = 0;
	for (const { index, 0: ending } of source.matchAll(/\r\n?|\n|$/g)) {
		lines.push({ from: next, text: source.slice(next, index) });
		next = index + ending.length;
	}
	const indexOf = ({ line, character }: ServerPosition): number => {
		const written = lines[line];
		if (written === undefined) throw new Error(`line ${line} is past the last line, ${lines.length - 1}`);
		if (!Number.isInteger(character) || character < 0)
			throw new Error(`character ${character} of line ${line} is not a position`);
		let index = written.from;
		let left = character;
		for (const held of written.text) {
			if (left === 0) break;
			left -= UNITS[encoding](held);
			if (left < 0) throw new Error(`character ${character} of line ${line} is inside "${held}"`);
			index += held.length;
		}
		return index;
	};
	return (range) => {
		const { start, end } = spans.toSpan({ start: indexOf(range.start), end: indexOf(range.end) });
		if (end < start) throw new Error(`the range ends at byte ${end}, before its start at ${start}`);
		return { start, end };
	};
}
