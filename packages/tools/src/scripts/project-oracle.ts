import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

import { byteLength, sliceSpan, sourceSpans, type ByteSpan, type IndexRange } from '@sittir/common';

const UNRESOLVED_REASONS = [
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

type SiteAnswer =
	| { readonly declarations: readonly Site[]; readonly uses: readonly Site[] | undefined }
	| { readonly unresolved: UnresolvedReason };

export interface AnsweredSite extends Site {
	readonly answer: SiteAnswer | undefined;
}

interface Comparison {
	readonly agreements: number;
	readonly unresolved: Readonly<Partial<Record<UnresolvedReason, number>>>;
	readonly disagreements: readonly string[];
	readonly partial: readonly string[];
	readonly unanswered: readonly string[];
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
		sources.set(root, source);
		for (const site of written) {
			const { label, text } = site;
			const [start, end] = site.at;
			const named = `${name} "${label}"`;
			const spelled = sliceSpan(source, { start, end });
			if (spelled !== text) throw new Error(`${named}: ${file} ${start}..${end} reads "${spelled}", not "${text}"`);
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

function namesSomeOf(declarations: readonly Site[], answer: SiteAnswer): boolean {
	if ('unresolved' in answer || answer.uses !== undefined) return false;
	const places = new Set(placesOf(answer.declarations));
	return (
		places.size > 0 && places.size === answer.declarations.length && places.isSubsetOf(new Set(placesOf(declarations)))
	);
}

export function compareAnswers({ name, sites }: ProjectCase, answered: readonly AnsweredSite[]): Comparison {
	const labels = new Map(sites.map((site) => [placeText(site), `"${site.label}"`]));
	const listed = (places: readonly Site[]): string =>
		places.length === 0
			? 'none'
			: NAMES.format(places.map((place) => labels.get(placeText(place)) ?? placeText(place)));
	const wanted = (what: string, places: readonly Site[]): string =>
		places.length === 0 ? `no ${what}s` : `the ${what}${places.length === 1 ? '' : 's'} ${listed(places)}`;
	const given = (answer: SiteAnswer): string =>
		'unresolved' in answer ? `no binding (${answer.unresolved})` : listed(answer.declarations);
	const bindings = bindingsOf(sites);
	const answers = Map.groupBy(answered, placeText);
	const unresolved: Partial<Record<UnresolvedReason, number>> = {};
	const disagreements: string[] = [];
	const partial: string[] = [];
	const unanswered: string[] = [];
	let agreements = 0;

	for (const site of sites) {
		const at = `${name} "${site.label}"`;
		const disagree = (why: string): void => void disagreements.push(`${at}: ${why}`);
		const found = answers.get(placeText(site)) ?? [];
		const answer = found[0]?.answer;
		if (found.length !== 1) disagree(found.length === 0 ? 'never answered' : `answered ${found.length} times`);
		else if ('unresolved' in site) {
			const agrees = answer === undefined || ('unresolved' in answer && answer.unresolved === site.unresolved);
			if (agrees) unresolved[site.unresolved] = (unresolved[site.unresolved] ?? 0) + 1;
			else disagree(`expected no binding (${site.unresolved}), got ${given(answer)}`);
		} else if (answer === undefined) unanswered.push(at);
		else {
			const { declarations, uses } = bindings.get('declares' in site ? site.declares : site.uses)!;
			if ('unresolved' in answer || !samePlaces(answer.declarations, declarations)) {
				if (namesSomeOf(declarations, answer))
					partial.push(`${at}: got ${given(answer)}, of ${declarations.length} declarations`);
				else disagree(`expected ${wanted('declaration', declarations)}, got ${given(answer)}`);
			} else if (answer.uses !== undefined && !samePlaces(answer.uses, uses))
				disagree(`expected ${wanted('use', uses)}, got ${listed(answer.uses)}`);
			else agreements++;
		}
	}
	for (const place of answers.keys())
		if (!labels.has(place)) disagreements.push(`${name} ${place}: answered, but the case labels no name there`);
	return { agreements, unresolved, disagreements, partial, unanswered };
}

const UNITS: Readonly<Record<PositionEncoding, (character: string) => number>> = {
	'utf-8': byteLength,
	'utf-16': (character) => character.length,
	'utf-32': () => 1
};

export function serverSpans(source: string, encoding: PositionEncoding): (range: ServerRange) => ByteSpan {
	const spans = sourceSpans(source);
	const lines: IndexRange[] = [];
	let next = 0;
	for (const { index, 0: ending } of source.matchAll(/\r\n?|\n|$/g)) {
		lines.push({ start: next, end: index });
		next = index + ending.length;
	}
	const indexOf = ({ line, character }: ServerPosition): number => {
		const range = lines[line];
		if (range === undefined) throw new Error(`line ${line} is past the last line, ${lines.length - 1}`);
		let index = range.start;
		let left = character;
		for (const held of source.slice(range.start, range.end)) {
			if (left === 0) break;
			left -= UNITS[encoding](held);
			if (left < 0) throw new Error(`character ${character} of line ${line} is inside "${held}"`);
			index += held.length;
		}
		return index;
	};
	return ({ start, end }) => spans.toSpan({ start: indexOf(start), end: indexOf(end) });
}
