import { describe, expect, it } from 'vitest';
import { withGeneratedIdTablesNode } from '../../__tests__/helpers/node-map-fixtures.ts';
import { AssembledLexedPattern } from '../../compiler/model/node-map.ts';
import type { RenderRule } from '@semmetree/model/rule';
import { PATTERN, SEQ, STRING } from '@semmetree/model/rule-types';
import { isAffixedLeaf } from '../../compiler/model/bare-text.ts';

const bracketed = (extra: { readonly fieldName?: string }): RenderRule => ({
	type: SEQ,
	members: [
		{ type: STRING, value: '[' },
		{ type: PATTERN, value: '[a-z]+', fieldName: 'content' },
		{ type: STRING, value: ']' }
	],
	...extra
});

describe('isAffixedLeaf', () => {
	it.each([{}, { fieldName: 'tag' }])('reads the literals of the sequence a lexed kind writes, tagged %o', (extra) => {
		const rule = bracketed(extra);
		const node = withGeneratedIdTablesNode((kindEntries) => new AssembledLexedPattern('bracketed', rule, rule, { kindEntries }));
		expect(isAffixedLeaf(node)).toBe(true);
	});
});
