// Two of the record-deduplication spec's Phase 6 items, counted in arena
// storage over the paired corpora, with no timing:
// - links: the link records the paired corpus edit writes (each root's
//   editable members set to their own values), counted at Arena.linkRow;
// - kept: the chunk bytes an engine still holds after it parsed a whole
//   corpus and released every read but each KEEP-th, beside what an engine
//   that parsed only the kept reads holds.
//
// Usage, from the repository root, with the grammar packages built:
//   pnpm exec tsx docs/superpowers/probes/2026-12-11-phase6-items/probe.mts [<grammar>...]
// SITTIR_TREE=<another checkout> measures that checkout's built packages instead.

import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const TREE = pathToFileURL(`${process.env.SITTIR_TREE ?? new URL('../../../../', import.meta.url).pathname}/`);
const load = async (path: string) => import(new URL(path, TREE).href);
const { default: python } = await load('packages/python/dist/index.js');
const { default: rust } = await load('packages/rust/dist/index.js');
const { default: typescript } = await load('packages/typescript/dist/index.js');
const { editableMembers, setMember } = await load('scripts/ci/paired-refs/corpus-batch.mjs');

const LANGUAGES = { rust, python, typescript } as const;
type Grammar = keyof typeof LANGUAGES;
const ADOPT = { adoptStyle: true };
const KEEP = 8;
const LINK_WORDS = 5;

const sourcesOf = (grammar: Grammar): string[] =>
	(JSON.parse(readFileSync(new URL(`../../../../scripts/ci/paired-refs/corpus-${grammar}.json`, import.meta.url), 'utf8')) as { source: string }[]).map((entry) => entry.source);

type Engine = { readonly diagnostics: unknown };
const memoryOf = (engine: Engine): { chunks: number; live: number } => (engine.diagnostics as any).arenaMemory();

async function links(grammar: Grammar) {
	using engine = await LANGUAGES[grammar].createEngine({ nodeStorage: 'arena' });
	const roots: any[] = sourcesOf(grammar).map((source) => engine.parse(source, ADOPT));
	const proto = Object.getPrototypeOf((roots[0] as any).$tree.arena);
	const linkRow = proto.linkRow;
	let written = 0;
	proto.linkRow = function (this: unknown, ...args: unknown[]) {
		written++;
		return linkRow.apply(this, args);
	};
	const before = memoryOf(engine).chunks;
	const changed: any[] = [];
	try {
		for (const root of roots) for (const [, setter, read] of editableMembers(root)) changed.push(setMember(root, setter, read.call(root)));
	} finally {
		proto.linkRow = linkRow;
	}
	const grown = memoryOf(engine).chunks - before;
	for (const node of changed) engine.release(node);
	for (const root of roots) engine.release(root);
	return { grammar, roots: roots.length, edits: changed.length, links: written, linkBytes: written * LINK_WORDS * 4, grownBytes: grown };
}

async function kept(grammar: Grammar) {
	const sources = sourcesOf(grammar);
	const keptAt = (at: number) => at % KEEP === 0;
	let whole: number;
	let after: number;
	{
		using engine = await LANGUAGES[grammar].createEngine({ nodeStorage: 'arena' });
		const roots: any[] = sources.map((source) => engine.parse(source, ADOPT));
		whole = memoryOf(engine).chunks;
		roots.forEach((root, at) => keptAt(at) || engine.release(root));
		after = memoryOf(engine).chunks;
	}
	using alone = await LANGUAGES[grammar].createEngine({ nodeStorage: 'arena' });
	const keptSources = sources.filter((_, at) => keptAt(at));
	keptSources.forEach((source) => alone.parse(source, ADOPT));
	const own = memoryOf(alone).chunks;
	const sourceBytes = (list: string[]) => list.reduce((sum, source) => sum + Buffer.byteLength(source), 0);
	return { grammar, reads: sources.length, kept: keptSources.length, wholeBytes: whole, afterBytes: after, keptAloneBytes: own, excessBytes: after - own, releasedSourceBytes: sourceBytes(sources.filter((_, at) => !keptAt(at))) };
}

const named = process.argv.slice(2).filter((arg): arg is Grammar => arg in LANGUAGES);
for (const grammar of named.length > 0 ? named : (Object.keys(LANGUAGES) as Grammar[])) {
	console.log(JSON.stringify(await links(grammar)));
	console.log(JSON.stringify(await kept(grammar)));
}
