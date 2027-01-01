import { describe, expect, it } from 'vitest';
import { assembleUnsurfaced, predictedRawGrammarOf } from '../../__tests__/helpers/linked.ts';
import { layoutNodeOf } from '../../compiler/model/node-map.ts';
import type { RawGrammar } from '../../compiler/types.ts';
import type { Body } from '@semmetree/model/render-body';
import { renderBodyOf } from '../templates.ts';

const SYM = (name: string) => ({ type: 'SYMBOL', name });
const STRING = (value: string) => ({ type: 'STRING', value });
const PATTERN = (value: string) => ({ type: 'PATTERN', value });
const SEQ = (...members: unknown[]) => ({ type: 'SEQ', members });
const FIELD = (name: string, content: unknown) => ({ type: 'FIELD', name, content });
const ALIAS = (content: unknown, value: string) => ({ type: 'ALIAS', content, named: true, value });

const qualified = (name: string) => SEQ(FIELD('qualifier', SYM('word')), STRING('::'), FIELD('name', SYM(name)));

const { nodeMap } = assembleUnsurfaced({
	...predictedRawGrammarOf({
		program: SEQ(ALIAS(SYM('scoped'), 'path'), ALIAS(SYM('scoped_type'), 'path'), ALIAS(SYM('scoped'), 'shown')),
		scoped: qualified('word'),
		scoped_type: qualified('type_word'),
		word: PATTERN('[a-z]+'),
		type_word: PATTERN('[A-Z][a-z]*')
	}),
	bindingEffects: [{ kind: 'merge', name: 'path', kinds: ['scoped', 'scoped_type'] }]
} as RawGrammar);

describe('an alias of a kind under a fold', () => {
	it('lays out as the fold, through its storage', () => {
		expect(layoutNodeOf(nodeMap.nodes.get('shown')!)).toBe(nodeMap.nodes.get('path'));
	});

	it("renders by the fold's body, as each kind under the fold does", () => {
		const body: Body = [{ kind: 'text', text: '::' }];
		const bodies = new Map([['path', body]]);
		expect(['shown', 'scoped', 'scoped_type', 'path'].map((kind) => renderBodyOf(bodies, nodeMap, kind))).toEqual([body, body, body, body]);
	});
});
