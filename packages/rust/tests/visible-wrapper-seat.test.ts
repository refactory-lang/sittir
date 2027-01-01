import { readFileSync } from 'node:fs';
import { nodeModelPath } from '../../codegen/src/grammars.ts';
import { NODE_MODEL_FILE } from '@semmetree/model/grammars';
import { describe, expect, it } from 'vitest';
import rust from '../src/index.ts';
import { createEngine } from '@semmetree/common';

const rs = await createEngine(rust);
const rsStrict = await createEngine(rust, { api: 'strict' });

const structPattern = { $type: rs.kinds.StructPattern, type: 'T' } as const;

describe('a visible wrapper seated on its parent', () => {
	it('takes the wrapped pattern where the arm takes the wrapper', () => {
		expect(rs.build.matchArm.expression({ pattern: structPattern, body: rs.build.block({}) }).$render()).toBe('T {} => {},');
		expect(rs.build.matchArm.block({ pattern: structPattern, body: rs.build.block({}) }).$render()).toBe('T {} => {}');
		expect(rs.build.lastMatchArm({ pattern: structPattern, body: rs.build.block({}) }).$render()).toBe('T {} => {}');
	});

	it('takes the wrapper own condition beside the pattern', () => {
		expect(rs.build.matchArm.expression({ pattern: 'x', condition: rs.build.identifier('c'), body: rs.build.block({}) }).$render()).toBe(
			'x if c => {},'
		);
	});

	it('builds the strict spelling', () => {
		const arm = rsStrict.build.matchArm.expression({
			pattern: rsStrict.build.structPattern({ type: rsStrict.build.identifier('T') }),
			body: rsStrict.build.block({})
		});
		expect(arm.$render()).toBe('T {} => {},');
	});

	it('still builds the hand-spelled wrapper, as a config and as a built node', () => {
		const config = rs.build.matchArm.expression({ match: { pattern: structPattern }, body: rs.build.block({}) });
		const built = rsStrict.build.matchArm.expression({
			match: rsStrict.build.matchPattern({ pattern: rsStrict.build.structPattern({ type: rsStrict.build.identifier('T') }) }),
			body: rsStrict.build.block({})
		});
		expect(config.$render()).toBe('T {} => {},');
		expect(built.$render()).toBe('T {} => {},');
	});

	it('records the seat on every parent in the node model', () => {
		const model = JSON.parse(readFileSync(nodeModelPath('rust', NODE_MODEL_FILE), 'utf8')) as {
			nodes: { kind: string; slots?: { name: string; values: { seat?: { kind: string; shape: string } }[] }[] }[];
		};
		const seated = model.nodes
			.filter((n) => n.slots?.some((s) => s.values.some((v) => v.seat?.kind === 'match_pattern' && v.seat.shape === 'flatten')))
			.map((n) => n.kind)
			.sort();
		expect(seated).toEqual(['last_match_arm', 'match_arm_block', 'match_arm_expression']);
	});
});
