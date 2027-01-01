import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import type { Node as TSNode } from 'web-tree-sitter';
import { sourceSpans, type ByteSpan, type SourceSpans } from '@semmetree/common';
import { REPO_ROOT, assertGrammar, grammarPackageDir, semmetreeDirOf } from '@semmetree/codegen/grammars';
import { load } from '../codegen-surface.ts';
import { repoTreeNamed, type RepoTree } from './repo-tree.ts';

export interface NamedSpan {
	readonly kind: string;
	readonly start: number;
	readonly end: number;
	readonly children: NamedSpan[];
}

interface Disagreement {
	readonly count: number;
	readonly files: number;
	readonly examples: readonly string[];
}

interface OverlapGroup extends Disagreement {
	readonly baseKind: string;
	readonly headKind: string;
	readonly within: string;
}

interface KindReading extends Disagreement {
	readonly headKinds: string;
}

interface SplitKind {
	readonly baseKinds: string;
	readonly spans: number;
	readonly readings: readonly KindReading[];
}

interface NewKind extends Disagreement {
	readonly headKinds: string;
}

interface RenamedKind extends Disagreement {
	readonly baseKinds: string;
	readonly headKinds: string;
}

interface OneSidedError {
	readonly line: string;
	readonly files: readonly string[];
}

interface FileTotals {
	readonly found: number;
	readonly notSampled: number;
	readonly tooLarge: number;
	readonly outOfTime: number;
	readonly cleanOnBoth: number;
	readonly errorOnBoth: number;
	readonly errorOnlyOnBase: number;
	readonly errorOnlyOnHead: number;
}

export interface ParserComparison {
	readonly base: string;
	readonly head: string;
	readonly files: FileTotals;
	readonly restructuredFiles: readonly string[];
	readonly rereadFiles: readonly string[];
	readonly overlaps: readonly OverlapGroup[];
	readonly splitKinds: readonly SplitKind[];
	readonly renamedKinds: readonly RenamedKind[];
	readonly newKinds: readonly NewKind[];
	readonly addedFiles: readonly string[];
	readonly errorsOnlyOnBase: readonly OneSidedError[];
	readonly errorsOnlyOnHead: readonly OneSidedError[];
}

export function namedSpans(root: TSNode, spans: SourceSpans): NamedSpan {
	const cursor = root.walk();
	const spanHere = (): ByteSpan => spans.toSpan({ start: cursor.startIndex, end: cursor.endIndex });
	try {
		const top: NamedSpan = { kind: cursor.nodeType, ...spanHere(), children: [] };
		const open = [top];
		if (!cursor.gotoFirstChild()) return top;
		for (;;) {
			let own = open[open.length - 1]!;
			if (cursor.nodeIsNamed) {
				const span: NamedSpan = { kind: cursor.nodeType, ...spanHere(), children: [] };
				own.children.push(span);
				own = span;
			}
			if (cursor.gotoFirstChild()) {
				open.push(own);
				continue;
			}
			while (!cursor.gotoNextSibling()) {
				cursor.gotoParent();
				if (open.length === 1) return top;
				open.pop();
			}
		}
	} finally {
		cursor.delete();
	}
}

function partialOverlaps(base: NamedSpan, head: NamedSpan, hit: (base: NamedSpan, head: NamedSpan, headParent: NamedSpan) => void): void {
	const visit = (span: NamedSpan, parent: NamedSpan, holder: NamedSpan): void => {
		if (span.end > span.start) {
			for (;;) {
				const inner = holder.children.find((child) => child.start <= span.start && child.end >= span.end);
				if (inner === undefined) break;
				holder = inner;
			}
			for (const other of holder.children) {
				if (other.start >= span.end) break;
				const straddlesStart = other.start < span.start && span.start < other.end && other.end < span.end;
				const straddlesEnd = span.start < other.start && other.start < span.end && span.end < other.end;
				if (straddlesStart || straddlesEnd) {
					hit(other, span, parent);
					break;
				}
			}
		}
		for (const child of span.children) visit(child, span, holder);
	};
	visit(head, head, base);
}

function kindsBySpan(root: NamedSpan): Map<string, string> {
	const kinds = new Map<string, string>();
	const visit = (span: NamedSpan): void => {
		if (span.end > span.start) {
			const key = `${span.start}:${span.end}`;
			const outer = kinds.get(key);
			kinds.set(key, outer === undefined ? span.kind : `${outer}>${span.kind}`);
		}
		for (const child of span.children) visit(child);
	};
	visit(root);
	return kinds;
}

interface Tally {
	count: number;
	readonly files: Set<string>;
	readonly examples: string[];
}

const NO_NODE = '(no node)';
const EXAMPLES = 3;

function add(tallies: Map<string, Tally>, key: string, file: string, example: () => string): void {
	let tally = tallies.get(key);
	if (tally === undefined) tallies.set(key, (tally = { count: 0, files: new Set(), examples: [] }));
	tally.count += 1;
	tally.files.add(file);
	if (tally.examples.length < EXAMPLES) tally.examples.push(example());
}

const flat = (text: string): string => text.replace(/\s+/g, ' ');

const disagreementOf = ({ count, files, examples }: Tally): Disagreement => ({ count, files: files.size, examples });

export function createSpanComparison(): {
	add(file: string, source: string, base: NamedSpan, head: NamedSpan): void;
	overlaps(): readonly OverlapGroup[];
	splitKinds(): readonly SplitKind[];
	renamedKinds(): readonly RenamedKind[];
	newKinds(): readonly NewKind[];
	addedFiles(): ReadonlySet<string>;
	restructuredFiles(): ReadonlySet<string>;
	rereadFiles(): ReadonlySet<string>;
} {
	const overlaps = new Map<string, Tally>();
	const readings = new Map<string, Map<string, Tally>>();
	const added = new Map<string, Tally>();
	const filesOf = (tallies: Iterable<Tally>): ReadonlySet<string> => new Set([...tallies].flatMap((tally) => [...tally.files]));
	return {
		restructuredFiles: () => filesOf(overlaps.values()),
		rereadFiles: () => filesOf([...readings.values()].flatMap((row) => [...row.values()].sort((a, b) => b.count - a.count).slice(1))),
		addedFiles: () => filesOf(added.values()),
		newKinds: () => [...added].map(([headKinds, tally]) => ({ headKinds, ...disagreementOf(tally) })).sort((a, b) => b.count - a.count),
		renamedKinds: () =>
			[...readings]
				.flatMap(([baseKinds, row]) => {
					const [only, ...others] = [...row];
					return only === undefined || others.length > 0 || only[0] === baseKinds ? [] : [{ baseKinds, headKinds: only[0], ...disagreementOf(only[1]) }];
				})
				.sort((a, b) => a.baseKinds.localeCompare(b.baseKinds)),
		add(file, source, base, head) {
			const text = sourceSpans(source);
			const at = (span: NamedSpan): string => flat(text.slice(span)).slice(0, 90);
			partialOverlaps(base, head, (baseSpan, headSpan, headParent) => {
				add(overlaps, JSON.stringify([baseSpan.kind, headSpan.kind, headParent.kind]), file, () => `${file}  base «${at(baseSpan)}»  head «${at(headSpan)}»`);
			});
			const inContext = (span: string) => (): string => {
				const [first, last] = span.split(':').map(Number) as [number, number];
				const { start, end } = text.toIndices({ start: first, end: last });
				return `${file} «${flat(source.slice(Math.max(0, start - 30), start))}⟦${flat(source.slice(start, end)).slice(0, 80)}⟧${flat(source.slice(end, end + 15))}»`;
			};
			const baseKindsAt = kindsBySpan(base);
			const headKindsAt = kindsBySpan(head);
			for (const [span, baseKinds] of baseKindsAt) {
				let row = readings.get(baseKinds);
				if (row === undefined) readings.set(baseKinds, (row = new Map()));
				add(row, headKindsAt.get(span) ?? NO_NODE, file, inContext(span));
			}
			for (const [span, headKinds] of headKindsAt) {
				if (!baseKindsAt.has(span)) add(added, headKinds, file, inContext(span));
			}
		},
		overlaps() {
			return [...overlaps]
				.map(([key, tally]) => {
					const [baseKind, headKind, within] = JSON.parse(key) as [string, string, string];
					return { baseKind, headKind, within, ...disagreementOf(tally) };
				})
				.sort((a, b) => b.count - a.count);
		},
		splitKinds() {
			return [...readings]
				.filter(([, row]) => row.size > 1)
				.map(([baseKinds, row]) => ({
					baseKinds,
					spans: [...row.values()].reduce((total, tally) => total + tally.count, 0),
					readings: [...row].map(([headKinds, tally]) => ({ headKinds, ...disagreementOf(tally) })).sort((a, b) => b.count - a.count)
				}))
				.sort((a, b) => a.baseKinds.localeCompare(b.baseKinds));
		}
	};
}

function sourceFiles(directory: string, extensions: ReadonlySet<string>): string[] {
	return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
		const path = join(directory, entry.name);
		if (entry.isDirectory()) return entry.name === '.git' ? [] : sourceFiles(path, extensions);
		return entry.isFile() && extensions.has(extname(entry.name).slice(1)) ? [path] : [];
	});
}

export interface CompareParsersOptions {
	readonly grammar: string;
	readonly base: string;
	readonly head?: string;
	readonly directories: readonly string[];
	readonly extensions?: readonly string[];
	readonly timeoutSeconds: number;
	readonly maxBytes: number;
	readonly every: number;
}

function parserDir(grammar: string): string {
	assertGrammar(grammar);
	return semmetreeDirOf({ dir: grammarPackageDir(grammar) });
}

const parserBytes = (grammar: string, tree: RepoTree): Uint8Array => tree.read(relative(REPO_ROOT, join(parserDir(grammar), 'parser.wasm')));

function fileTypesOf(grammar: string): readonly string[] {
	const config = join(parserDir(grammar), 'tree-sitter.json');
	const types = existsSync(config) ? (JSON.parse(readFileSync(config, 'utf8')) as { grammars: { 'file-types'?: string[] }[] }).grammars[0]?.['file-types'] : undefined;
	if (types === undefined || types.length === 0) throw new Error(`${grammar}: ${config} names no file types; give --ext`);
	return types;
}

export async function compareParsers(options: CompareParsersOptions): Promise<ParserComparison> {
	const { languageOf, treeParser, errorNodesOf } = await load('engineLoader');
	const { grammar, base, head, directories, timeoutSeconds, maxBytes, every } = options;
	const baseTreeOfRepo = repoTreeNamed(base);
	const headTreeOfRepo = repoTreeNamed(head);
	using baseParser = treeParser(await languageOf(parserBytes(grammar, baseTreeOfRepo)));
	using headParser = treeParser(await languageOf(parserBytes(grammar, headTreeOfRepo)));
	const extensions = new Set(options.extensions ?? fileTypesOf(grammar));
	const found = directories.flatMap((directory) => sourceFiles(directory, extensions)).sort();
	const sampled = found.filter((_, index) => index % every === 0);
	const totals = { tooLarge: 0, outOfTime: 0, cleanOnBoth: 0, errorOnBoth: 0, errorOnlyOnBase: 0, errorOnlyOnHead: 0 };
	const spans = createSpanComparison();
	const onlyBase = new Map<string, string[]>();
	const onlyHead = new Map<string, string[]>();
	const noteError = (into: Map<string, string[]>, file: string, source: string, root: TSNode): void => {
		const first = errorNodesOf(root).reduce((a, b) => (b.startIndex < a.startIndex ? b : a));
		const line = flat(source.split('\n')[first.startPosition.row] ?? '').trim().slice(0, 150);
		into.set(line, [...(into.get(line) ?? []), `${file}:${first.startPosition.row + 1}`]);
	};
	const deadline = Date.now() + timeoutSeconds * 1000;
	for (const [index, file] of sampled.entries()) {
		if (Date.now() >= deadline) {
			totals.outOfTime = sampled.length - index;
			break;
		}
		if (statSync(file).size > maxBytes) {
			totals.tooLarge += 1;
			continue;
		}
		const source = readFileSync(file, 'utf8');
		using baseTree = baseParser.parse(source);
		using headTree = headParser.parse(source);
		if (!baseTree.root.hasError && !headTree.root.hasError) {
			totals.cleanOnBoth += 1;
			const text = sourceSpans(source);
			spans.add(file, source, namedSpans(baseTree.root, text), namedSpans(headTree.root, text));
		} else if (baseTree.root.hasError && headTree.root.hasError) {
			totals.errorOnBoth += 1;
		} else if (headTree.root.hasError) {
			totals.errorOnlyOnHead += 1;
			noteError(onlyHead, file, source, headTree.root);
		} else {
			totals.errorOnlyOnBase += 1;
			noteError(onlyBase, file, source, baseTree.root);
		}
	}
	const errors = (from: Map<string, string[]>): OneSidedError[] => [...from].map(([line, files]) => ({ line, files })).sort((a, b) => b.files.length - a.files.length);
	const oneSided = [...onlyBase.values(), ...onlyHead.values()].flatMap((places) => places.map((place) => place.slice(0, place.lastIndexOf(':'))));
	const restructured = new Set([...spans.restructuredFiles(), ...oneSided]);
	return {
		base: baseTreeOfRepo.label,
		head: headTreeOfRepo.label,
		restructuredFiles: [...restructured].sort(),
		rereadFiles: [...spans.rereadFiles()].filter((file) => !restructured.has(file)).sort(),
		files: { found: found.length, notSampled: found.length - sampled.length, ...totals },
		overlaps: spans.overlaps(),
		splitKinds: spans.splitKinds(),
		renamedKinds: spans.renamedKinds(),
		newKinds: spans.newKinds(),
		addedFiles: [...spans.addedFiles()].sort(),
		errorsOnlyOnBase: errors(onlyBase),
		errorsOnlyOnHead: errors(onlyHead)
	};
}

function listed<T>(rows: readonly T[], limit: number, format: (row: T) => readonly string[]): string[] {
	const omitted = rows.length - limit;
	return [...rows.slice(0, limit).flatMap(format), ...(omitted > 0 ? [`  … ${omitted} more not shown; --json writes all of them`] : [])];
}

export function formatParserComparison(comparison: ParserComparison, limit: number): string {
	const { files, overlaps, splitKinds, renamedKinds, newKinds, errorsOnlyOnBase, errorsOnlyOnHead } = comparison;
	const compared = files.cleanOnBoth + files.errorOnBoth + files.errorOnlyOnBase + files.errorOnlyOnHead;
	const newlyFailing = errorsOnlyOnHead.flatMap((row) => row.files).sort();
	const headline = [
		`of ${compared} files, ${comparison.restructuredFiles.length} differ in structure`,
		`${comparison.rereadFiles.length} more give a kind a less common reading`,
		`${comparison.addedFiles.length} have spans only the head has`,
		newlyFailing.length === 0 ? 'none newly fails to parse' : `${newlyFailing.length} newly fail to parse: ${newlyFailing.slice(0, 5).join(', ')}${newlyFailing.length > 5 ? ', …' : ''}`
	].join('; ');
	const errorRows = (rows: readonly OneSidedError[]): string[] => listed(rows, limit, (row) => [`  ${row.files.length}× ${row.line}`, `      ${row.files[0]}`]);
	return [
		headline,
		`base ${comparison.base}, head ${comparison.head}`,
		`files: ${files.found} found = ${files.notSampled} not sampled + ${files.tooLarge} too large + ${files.outOfTime} skipped at the time limit + ${compared} parsed with both`,
		`parsed: ${compared} = ${files.cleanOnBoth} clean on both + ${files.errorOnBoth} error on both + ${files.errorOnlyOnBase} error only on base + ${files.errorOnlyOnHead} error only on head`,
		'',
		`Spans that partly overlap: ${overlaps.reduce((total, row) => total + row.count, 0)} in ${overlaps.length} groups`,
		...listed(overlaps, limit, (row) => [`  ${row.count} in ${row.files} files  base ${row.baseKind} × head ${row.headKind} (in ${row.within})`, `      ${row.examples[0]}`]),
		'',
		`Base kinds whose spans the head reads in more than one way: ${splitKinds.length}`,
		...listed(splitKinds, limit, (row) => [`  ${row.baseKinds} (${row.spans} spans)`, ...row.readings.flatMap((reading) => [`    ${reading.count} in ${reading.files} files → ${reading.headKinds}`, `        ${reading.examples[0]}`])]),
		'',
		`Base kinds the head always reads as something else: ${renamedKinds.length}`,
		...listed(renamedKinds, limit, (row) => [`  ${row.baseKinds} → ${row.headKinds === NO_NODE ? 'gone' : row.headKinds}  (${row.count} spans in ${row.files} files)`, `      ${row.examples[0]}`]),
		'',
		`Head kinds at spans the base has no node for: ${newKinds.length}`,
		...listed(newKinds, limit, (row) => [`  ${row.count} in ${row.files} files  ${row.headKinds}`, `      ${row.examples[0]}`]),
		'',
		`Files only the head fails to parse: ${files.errorOnlyOnHead}, by the line the first error starts on`,
		...errorRows(errorsOnlyOnHead),
		'',
		`Files only the base fails to parse: ${files.errorOnlyOnBase}, by the line the first error starts on`,
		...errorRows(errorsOnlyOnBase)
	].join('\n');
}

export async function runCompareParsers(options: CompareParsersOptions & { readonly limit: number; readonly json?: string }): Promise<number> {
	const comparison = await compareParsers(options);
	console.log(formatParserComparison(comparison, options.limit));
	if (options.json !== undefined) writeFileSync(options.json, JSON.stringify(comparison, null, '\t'));
	return 0;
}
