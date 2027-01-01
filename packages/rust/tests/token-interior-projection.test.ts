import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { projectInterior } from '@semmetree/common/utils';
import type { NodeModelRecord } from '@semmetree/model/node-model';

const model = JSON.parse(readFileSync(new URL('../.smtree/node-model.json5', import.meta.url), 'utf8')) as NodeModelRecord;
const interiorOf = (kind: string) => model.nodes.flatMap((node) => ('tokenInterior' in node && node.kind === kind ? [node.tokenInterior!] : []))[0]!;

describe('token interior projection: slots match left to right, each greedy', () => {
	const project = (kind: 'integer_literal_decimal' | 'integer_literal_hex', text: string) =>
		projectInterior(text, interiorOf(kind), kind);

	it('reads a decimal with a type suffix as content and suffix', () => {
		expect(project('integer_literal_decimal', '1u8')).toEqual({ content: '1', suffix: 'u8' });
	});

	it('reads a hex spelling whose digits look like a suffix as content alone, as rustc does', () => {
		expect(project('integer_literal_hex', '0x1f32')).toEqual({ content: '0x1f32', suffix: undefined });
	});
});
