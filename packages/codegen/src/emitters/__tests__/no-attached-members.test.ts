import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { allGrammars } from '../../grammars.ts';

const read = (grammar: string, file: string): string => readFileSync(`packages/${grammar}/src/${file}`, 'utf8');

const ATTACHERS = /\b(?:withMethods|withAccessors|withListView|withListSlots|withGroupSeat|withElementsSeat|bindEngine)\(/;
const PER_NODE_DEFINITIONS = /Object\.defineProperty|^\s*(?:get|set)\s+[\w[\]'"]+\s*\(|\bget:\s*(?:function|\()/m;
const NODE_LITERAL = /^([ \t]*)const node = \{\n([\s\S]*?)\n\1\};$/gm;
const CLOSURE = /=>|\bfunction\s*[\w$]*\s*\(|^\s*[\w$]+\s*\([^)]*\)\s*(?::[^{]*)?\{/;

const closuresIn = (source: string): string[] =>
	[...source.matchAll(NODE_LITERAL)].flatMap(([, , body]) => body!.split('\n').filter((line) => CLOSURE.test(line)));

describe('no node has a member attached after it is built', () => {
	for (const grammar of allGrammars()) {
		it(`${grammar}/objects/build.ts: no member is attached`, () => {
			const source = read(grammar, 'objects/build.ts');
			expect(source).not.toMatch(ATTACHERS);
			expect(source).not.toMatch(PER_NODE_DEFINITIONS);
		});

		for (const file of ['objects/views.ts', 'records/views.ts']) {
			it(`${grammar}/${file}: every member is written in the node's literal`, () => {
				const source = read(grammar, file);
				expect(source).not.toMatch(ATTACHERS);
				expect(source).not.toMatch(PER_NODE_DEFINITIONS);
			});

			it(`${grammar}/${file}: no node literal writes a closure; each member is a function its kind shares`, () => {
				const source = read(grammar, file);
				expect(source).toMatch(NODE_LITERAL);
				expect(closuresIn(source)).toEqual([]);
			});
		}
	}
});
