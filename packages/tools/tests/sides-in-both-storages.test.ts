// A comment read from source stands on the same node, on the same side, in both
// storages. Every node of every corpus file of every grammar is asked for its
// sides, so a comment one storage puts on a token no node shows is found. Few
// corpus files end a block with a comment, so each is read a second time with one
// on a line of its own before every line that closes a bracket, and at the end.
import { expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { allGrammars } from '@semmetree/codegen/grammars';
import { languageByName } from '../src/languages.ts';
import { loadCorpusEntries } from '../src/validate/common.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
const SIDES = ['leading', 'trailing', 'inner'] as const;

const COMMENTS: Readonly<Record<string, string>> = { python: '# c', scm: '; c' };

const commentedAtEnds = (grammar: string, source: string): string => {
	const comment = COMMENTS[grammar] ?? '// c';
	return `${source.trimEnd().replace(/\n(?=([ \t]*)[)\]}])/g, `\n$1\t${comment}\n`)}\n${comment}\n`;
};

function sidesOf(engine: any, source: string): readonly string[] {
	const root = engine.parse(source);
	const nodes = typeof root.$query === 'function' ? [root, ...root.$query().$descendants] : [root];
	return nodes.flatMap((node: any, at) =>
		typeof node !== 'object'
			? []
			: SIDES.flatMap((side) => {
					const entries: readonly any[] = node.$trivia?.[side]?.call(node.$trivia) ?? [];
					return entries.length === 0 ? [] : [`node ${at} (kind ${node.$type}) ${side}: ${JSON.stringify(entries.map((entry) => (typeof entry === 'number' ? entry : [entry.$type, engine.render(entry).toString()])))}`];
				})
	);
}

it.each(allGrammars())('%s: each comment stands on the same node in both storages', async (grammar) => {
	const language: any = await languageByName(grammar);
	using object = await createEngine(language, { nodeStorage: 'object' });
	using arena = await createEngine(language, { nodeStorage: 'arena' });
	const differing: string[] = [];
	const entries = loadCorpusEntries(grammar).flatMap(({ name, source }) => [{ name, source }, ...(grammar === 'regex' ? [] : [{ name: `${name}, with comments at its ends`, source: commentedAtEnds(grammar, source) }])]);
	for (const { name, source } of entries) {
		const [inObject, inArena] = [sidesOf(object, source), sidesOf(arena, source)];
		const only = (some: readonly string[], others: readonly string[]) => some.filter((side) => !others.includes(side));
		const [objectOnly, arenaOnly] = [only(inObject, inArena), only(inArena, inObject)];
		if (objectOnly.length + arenaOnly.length > 0) differing.push(`${name}: object alone ${objectOnly.join('; ') || 'none'} | arena alone ${arenaOnly.join('; ') || 'none'}`);
	}
	expect(differing).toEqual([]);
}, 120_000);
