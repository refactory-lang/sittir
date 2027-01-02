import { isDeepStrictEqual } from 'node:util';
import type { AnyUntypedNode, PortableCarry } from '@semmetree/types';
import { createPortableNativeEngine, createStrictNativeEngine, loadCorpusEntries, loadDefaultWords, loadDelimiterSpellings, loadFlagTokens, loadLanguageForGrammar, loadNodeModel, loadPathReader, treeParser, type CorpusEntry, type TSNode, type ValidatorSkip } from './common.ts';
import { loadRenderReparseContext, renderReparse } from './read-render-parse.ts';

export type PortableRoundTripStage = 'read' | 'build' | 'render' | 'reparse' | 'ast';

export interface PortableRoundTripFailure {
	readonly entry: string;
	readonly stage: PortableRoundTripStage;
	readonly message: string;
	readonly rendered?: string;
}

export type PortableRoundTripCarry = PortableCarry & { readonly kind: string };

export interface PortableRoundTripCarried {
	readonly entry: string;
	readonly carries: readonly PortableRoundTripCarry[];
}

export interface PortableRoundTripArmless {
	readonly entry: string;
	readonly kind: string;
	readonly path: string;
}

export interface PortableRoundTripResult {
	readonly total: number;
	readonly pass: number;
	readonly astMatchPass: number;
	readonly spellingNormalized: number;
	readonly flagReordered: number;
	readonly carried: readonly PortableRoundTripCarried[];
	readonly erred: readonly PortableRoundTripCarried[];
	readonly armless: readonly PortableRoundTripArmless[];
	readonly excluded: readonly ValidatorSkip[];
	readonly errors: readonly PortableRoundTripFailure[];
	readonly astMismatches: readonly PortableRoundTripFailure[];
}

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

const SEPARATOR_TOKENS = new Set([',', ';']);
const DELIMITER_TOKEN = /^[\p{L}#]*(['"`])\1*#*$/u;

const quoteOf = (node: TSNode): string | undefined => (node.childCount === 0 ? DELIMITER_TOKEN.exec(node.text)?.[1] : undefined);

export interface WatchedToken {
	readonly text: string;
	readonly defaultWord?: string;
}

export function watchedTokens(root: TSNode, defaultWords: Readonly<Record<string, ReadonlyMap<string, string>>> = {}): readonly WatchedToken[] {
	const tokens: WatchedToken[] = [];
	const watch = (node: TSNode, parent: string | undefined, delimiter: boolean): void => {
		if (node.childCount === 0) {
			if (!node.isNamed && SEPARATOR_TOKENS.has(node.text)) return;
			const text = delimiter ? node.text.replaceAll(/['"`]/g, '') : node.text;
			const defaultWord = node.isNamed || parent === undefined ? undefined : defaultWords[parent]?.get(text);
			if (text !== '') tokens.push(defaultWord === undefined ? { text } : { text, defaultWord });
			return;
		}
		const last = node.childCount - 1;
		const opened = last > 0 ? quoteOf(node.child(0)!) : undefined;
		const delimited = opened !== undefined && opened === quoteOf(node.child(last)!);
		for (let at = 0; at <= last; at++) watch(node.child(at)!, node.type, delimited && (at === 0 || at === last));
	};
	watch(root, undefined, false);
	return tokens;
}

export function keepsTokens(source: readonly WatchedToken[], built: readonly WatchedToken[]): boolean {
	return source.length === built.length && source.every(({ text, defaultWord }, at) => built[at]!.text === text || built[at]!.text === defaultWord);
}

function comparable(value: unknown): unknown {
	if (Array.isArray(value)) return value.map(comparable);
	if (typeof value !== 'object' || value === null) return value;
	if (!('$path' in value) && '$type' in value) {
		const carried = value as { readonly $type: unknown; $render(): unknown };
		return { $type: carried.$type, text: String(carried.$render()).trim() };
	}
	return Object.fromEntries(Object.entries(value).flatMap(([key, held]) => (typeof held === 'function' ? [] : [[key, comparable(held)]])));
}

export async function runPortableRoundTrip(grammar: string, entries: readonly CorpusEntry[] = loadCorpusEntries(grammar)): Promise<PortableRoundTripResult | undefined> {
	const pathOf = await loadPathReader(grammar);
	if (pathOf === undefined) return undefined;
	using engine = await createStrictNativeEngine(grammar);
	using portable = await createPortableNativeEngine(grammar);
	const buildFile = (portable.build as { readonly file?: (structure: object) => AnyUntypedNode }).file;
	using parser = treeParser(await loadLanguageForGrammar(grammar));
	const ctx = await loadRenderReparseContext(grammar, parser, (node) => portable.render(node).toString());
	const { listSeparators, root } = await loadNodeModel(grammar);
	if (root === undefined) throw new Error(`portable round trip: the ${grammar} node model names no root kind`);
	let pass = 0;
	let astMatchPass = 0;
	let spellingNormalized = 0;
	let flagReordered = 0;
	const delimiters = await loadDelimiterSpellings(grammar);
	const flags = await loadFlagTokens(grammar);
	const defaultWords = await loadDefaultWords(grammar);
	const errors: PortableRoundTripFailure[] = [];
	const astMismatches: PortableRoundTripFailure[] = [];
	const carried: PortableRoundTripCarried[] = [];
	const erred: PortableRoundTripCarried[] = [];
	const armless: PortableRoundTripArmless[] = [];
	const excluded: ValidatorSkip[] = [];
	const readsAlike = (structure: object, source: TSNode, rendered: string): boolean => {
		using again = parser.parse(rendered);
		return keepsTokens(watchedTokens(source, defaultWords), watchedTokens(again.root)) && isDeepStrictEqual(comparable(structure), comparable(portable.parse(rendered)));
	};
	for (const { name, source } of entries) {
		const carries: PortableRoundTripCarry[] = [];
		const faults: PortableRoundTripCarry[] = [];
		const parsed = engine.parse(source);
		portable.project(parsed, (node, carry) => {
			const kind = engine.trivia.kindName(node.$type);
			if (kind === undefined) throw new Error(`portable round trip: ${name} carries a node of kind ${node.$type}, which has no name`);
			(carry.reason === 'error' ? faults : carries).push({ kind, ...carry });
			const path = carry.reason === 'unclaimed' ? pathOf(node) : undefined;
			if (path !== undefined) armless.push({ entry: name, kind, path });
		});
		if (carries.length > 0) carried.push({ entry: name, carries });
		if (faults.length > 0) erred.push({ entry: name, carries: faults });
		if (parsed.$errors.length > 0) {
			excluded.push({ entry: name, reason: 'parse-error', input: source });
			continue;
		}
		let structure: object;
		try {
			structure = portable.parse(source);
		} catch (error) {
			errors.push({ entry: name, stage: 'read', message: messageOf(error) });
			continue;
		}
		let built: AnyUntypedNode;
		try {
			if (buildFile === undefined) throw new Error(`${grammar} builds no file`);
			built = buildFile(structure);
		} catch (error) {
			errors.push({ entry: name, stage: 'build', message: messageOf(error) });
			continue;
		}
		using tree = parser.parse(source);
		try {
			const tolerance = { listSeparators, tolerated: [], delimiters, flags, normalized: [] as string[], reordered: [] as string[] };
			const outcome = renderReparse(built, root, root, tree.root, true, ctx, tolerance);
			if (outcome.status === 'excluded') errors.push({ entry: name, stage: 'reparse', message: outcome.reason, rendered: outcome.rendered });
			else if (outcome.status === 'failed') errors.push({ entry: name, stage: 'reparse', message: outcome.message, rendered: outcome.rendered });
			else {
				const respelled = outcome.astDiff !== null && readsAlike(structure, tree.root, outcome.rendered);
				pass++;
				if (outcome.astDiff === null || respelled) {
					astMatchPass++;
					if (respelled || tolerance.normalized.length > 0) spellingNormalized++;
					if (tolerance.reordered.length > 0) flagReordered++;
				}
				else astMismatches.push({ entry: name, stage: 'ast', message: outcome.astDiff, rendered: outcome.rendered });
			}
		} catch (error) {
			errors.push({ entry: name, stage: 'render', message: messageOf(error) });
		}
	}
	return { total: entries.length - excluded.length, pass, astMatchPass, spellingNormalized, flagReordered, carried, erred, armless, excluded, errors, astMismatches };
}
