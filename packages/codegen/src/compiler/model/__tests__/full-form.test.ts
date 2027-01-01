import { diagnosePredicted } from '../../../__tests__/helpers/linked.ts';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { evaluateSemmetreeGrammar } from '../../../__tests__/helpers/semmetree-grammar.ts';
import { compileGrammar } from '../../compile.ts';
import { grammarPackage } from '../../../grammars.ts';
import { SEQ } from '@semmetree/model/rule-types'; // @rule-type-consts
import { stampFullForms } from '../full-form.ts';
import { AbstractAssembledCompound, storageNodeOf } from '../node-map.ts';
import type { NodeMap } from '../../types.ts';

const require = createRequire(import.meta.url);

const COMPILE_TIMEOUT = 120_000;
const compiled = new Map<string, Promise<NodeMap>>();

function nodeMapOf(grammar: string): Promise<NodeMap> {
	let nodeMap = compiled.get(grammar);
	if (nodeMap === undefined) {
		nodeMap = (async () =>
			(await compileGrammar({ package: grammarPackage(grammar) })).nodeMap)();
		compiled.set(grammar, nodeMap);
	}
	return nodeMap;
}

function fullFormOf(nodeMap: NodeMap, kind: string): unknown {
	const node = nodeMap.nodes.get(kind);
	const storage = node === undefined ? undefined : storageNodeOf(node);
	return storage instanceof AbstractAssembledCompound ? storage.fullForm : undefined;
}

describe('full form stamp', () => {
	it('takes the literal runs around one text content: a pattern, a pattern leaf, or text arms of the polymorph', async () => {
		const rust = await nodeMapOf('rust');
		expect(fullFormOf(rust, 'escape_sequence_hex')).toEqual({ open: { texts: ['\\'] }, close: { texts: [''] } });
		expect(fullFormOf(rust, 'lifetime')).toEqual({ open: { texts: ["'"] }, close: { texts: [''] } });
		expect(fullFormOf(rust, 'line_comment')).toEqual({ open: { texts: ['//'] }, close: { texts: [''] } });
		expect(fullFormOf(rust, 'block_comment')).toEqual({ open: { texts: ['/*'] }, close: { texts: ['*/'] } });
	}, COMPILE_TIMEOUT);

	it('records a spelling choice as alternatives of its slot, and whether the text alone decides which', async () => {
		const python = await nodeMapOf('python');
		expect(fullFormOf(python, 'integer_hex_plain')).toEqual({
			open: { texts: ['0x', '0X'], slot: 'radix_prefix', decided: true },
			close: { texts: [''] }
		});
		expect(fullFormOf(python, 'integer_hex_long')).toEqual({
			open: { texts: ['0x', '0X'], slot: 'radix_prefix', decided: true },
			close: { texts: ['L', 'l'], slot: 'marker', decided: true }
		});
		expect(fullFormOf(python, 'string_end')).toEqual({
			open: { texts: [''] },
			close: { texts: ['"', "'", '"""', "'''", '`'], slot: 'quote', decided: false }
		});
	}, COMPILE_TIMEOUT);

	it('stamps nothing around node content, around an optional delimiter, or across a word seam', async () => {
		const rust = await nodeMapOf('rust');
		expect(fullFormOf(rust, 'bracketed_type')).toBeUndefined();
		expect(fullFormOf(rust, 'char_literal_escaped')).toBeUndefined();
		expect(fullFormOf(rust, 'field_pattern_shorthand')).toBeUndefined();
		expect(fullFormOf(await nodeMapOf('python'), 'global_statement')).toBeUndefined();
		const typescript = await nodeMapOf('typescript');
		expect(fullFormOf(typescript, 'namespace_import')).toBeUndefined();
		expect(fullFormOf(typescript, 'number_bigint')).toBeUndefined();
		for (const arm of ['number_bigint_decimal', 'number_bigint_hex', 'number_bigint_binary', 'number_bigint_octal']) {
			expect(fullFormOf(typescript, arm)).toEqual({ open: { texts: [''] }, close: { texts: ['n'] } });
		}
	}, COMPILE_TIMEOUT);

	it('takes the literal runs around an enum that is the whole content', async () => {
		const raw = await evaluateSemmetreeGrammar(require.resolve('tree-sitter-go/grammar.js'), 'go');
		const { nodeMap } = diagnosePredicted(raw);
		expect(fullFormOf(nodeMap, 'rune_literal_arm2_arm5')).toEqual({ open: { texts: ["'\\"] }, close: { texts: ["'"] } });
		const runeNode = nodeMap.nodes.get('rune_literal_arm2_arm5');
		const content = runeNode === undefined ? undefined : storageNodeOf(runeNode).slots.find((slot) => slot.name === 'content');
		expect(content?.values.map((value) => ('value' in value ? [value.value, value.resolvedKind] : undefined))).toEqual(
			['a', 'b', 'f', 'n', 'r', 't', 'v', '\\', "'", '"'].map((text) => [text, undefined])
		);
	}, COMPILE_TIMEOUT);

	it('keeps what has to follow an opening, and stops where nothing can test it', async () => {
		const rust = await nodeMapOf('rust');
		const kind = 'block_comment_doc_outer';
		expect(fullFormOf(rust, kind)).toEqual({ open: { texts: ['*'], followedBy: '[^*\\/]' }, close: { texts: [''] } });
		const { nodes, normalizedRules: rules, wordMatcher } = rust;
		const rule = rules[kind]!;
		if (rule.type !== SEQ) throw new Error(`'${kind}' is no sequence`);
		const repeated = { ...rules, [kind]: { ...rule, members: [...rule.members, ...rule.members.slice(1)] } };
		try {
			expect(() => stampFullForms({ nodes, rules: repeated }, wordMatcher)).toThrow(`'${kind}' holds a text that counts only before certain text`);
		} finally {
			stampFullForms({ nodes, rules }, wordMatcher);
		}
	}, COMPILE_TIMEOUT);
});
