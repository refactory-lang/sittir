// A comment set beside any node of the corpus is refused by name or reads back
// as a comment: it never becomes text of the program. A place in `known` still
// takes one that is lost: its kind stands both where a comment is read and
// where none is, or the parser refuses valid source there. The lists may only
// shrink.
import { expect } from 'vitest';
import { createEngine } from '@sittir/common';
import { languageByName } from '../../src/languages.ts';
import { loadCorpusEntries } from '../../src/validate/common.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
const NOTE = 'zqnote';
const PLACES_PER_SIDE = 10;

export interface Case {
	/** Sources with the pieces of tokens the corpus has none or few of. */
	readonly sources: readonly string[];
	readonly known: readonly string[];
	/** A comment that ends its line breaks a statement in two, so only its reading as text is judged. */
	readonly endsLine?: true;
}

const commentOf = (grammar: string, engine: any): unknown => (grammar === 'java' ? engine.build.blockComment(` ${NOTE} `) : grammar === 'python' ? `# ${NOTE}` : grammar === 'scm' ? `; ${NOTE}` : `/* ${NOTE} */`);
const nodesOf = (root: any): readonly any[] => [root, ...root.$query().$descendants];
const COMMENT = /comment/i;

export async function expectCommentsReadBack(grammar: string, { sources, known, endsLine }: Case): Promise<void> {
	using engine: any = await createEngine((await languageByName(grammar)) as any, { nodeStorage: 'object' });
	const names = new Map(Object.entries(engine.kinds).map(([name, id]) => [id, name]));
	const met = new Map<string, number>();
	const lost = new Map<string, string>();
	let refused = 0;
	let kept = 0;
	for (const source of [...sources, ...[...loadCorpusEntries(grammar)].map((entry) => entry.source)]) {
		const read = engine.parse(source);
		if (read.$errors.length > 0 || typeof read.$query !== 'function') {
			expect(sources, 'an own source of the test parses').not.toContain(source);
			continue;
		}
		for (const [at, node] of nodesOf(read).entries()) {
			if (at === 0 || typeof node !== 'object') continue;
			for (const side of ['leading', 'trailing']) {
				const place = `${names.get(node.$type)} ${side}`;
				met.set(place, (met.get(place) ?? 0) + 1);
				if (met.get(place)! > PLACES_PER_SIDE) continue;
				const root = engine.parse(source);
				try {
					nodesOf(root)[at].$update((draft: any) => void draft.$trivia.with({ [side]: [commentOf(grammar, engine)] }));
				} catch (error) {
					expect((error as Error).message, place).toContain('holds no comment');
					refused++;
					continue;
				}
				const printed = engine.render(root).toString();
				const again = engine.parse(printed);
				const broken = again.$errors.length > 0 || typeof again.$query !== 'function';
				const inText = !broken && nodesOf(again).some((held) => typeof held === 'object' && typeof held.$query !== 'function' && typeof held.$text === 'function' && !COMMENT.test(names.get(held.$type)!) && held.$text().includes(NOTE));
				if (inText || (broken && endsLine !== true)) lost.set(place, printed.slice(Math.max(0, printed.indexOf(NOTE) - 30), printed.indexOf(NOTE) + 30));
				else kept++;
			}
		}
	}
	expect([...lost].filter(([place]) => !known.includes(place))).toEqual([]);
	expect(known.filter((place) => !lost.has(place)), 'a place that lost its fault leaves the list').toEqual([]);
	expect(refused).toBeGreaterThan(0);
	expect(kept).toBeGreaterThan(0);
}
