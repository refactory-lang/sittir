import { describe, expect, it } from 'vitest';
import { bootstrapDir, isBootstrapped } from '../../../bootstrap/bootstrap.ts';
import type { RenderOptionsEmitInput } from '../../inputs/render-options.ts';
import { emitThroughPin } from './support.ts';

const empty: RenderOptionsEmitInput = {
	spacingSites: [],
	delimiterSites: [],
	edgeSites: [],
	edgeRows: [null, 0],
	kindFlags: [0, 8],
	leafEdges: [257],
	indentId: 0,
	dedentId: 0,
	depthSites: [],
	whitespace: [{ id: 3, text: '\n' }],
	gaps: [{ bit: 1, id: 3 }],
	seatTables: [],
	runTables: [],
	seatWrappers: [{ via: 'field', field: 7 }],
	separatorSites: [],
	tokenSeams: [{ member: 'TIGHT' }, { bits: 120 }],
	newline: '\n',
	indent: '',
	indentChars: ' \t',
	newlineArms: ['\n'],
	width: true,
	docComments: [],
	lineMayEndAfter: [],
	linesEndInBracketsOnly: true,
	addresses: [],
	tests: { refused: { json: '{"a":1}', error: 'options: no "a"' } }
};

describe.skipIf(!isBootstrapped(bootstrapDir()))('the render options through the pinned builders', () => {
	it('writes the tables, the whitespace and the resolve tests from the input alone', () => {
		const { text, diagnostics } = emitThroughPin('src/render/options.rs', empty);
		expect(diagnostics).toEqual([]);
		for (const line of [
			'use ::semmetree_core::types::{Delimiter, EdgeRow, FieldId, FlankId, KindId, SiteId};',
			'pub static EDGE_ROWS: &[Option<EdgeRow>] = &[None, Some(EdgeRow(0))];',
			'pub const LEAF_EDGES: &[u16] = &[257];',
			'KindId(3) => "\\n",',
			'pub static SEAT_WRAPPERS: &[Option<SeatPath>] = &[Some(SeatPath::Field(FieldId(7)))];',
			'Some(::semmetree_core::layout_kinds::LayoutKinds::TIGHT), Some(::semmetree_core::layout_kinds::LayoutKinds::from_bits(120))',
			'..ResolvedOptions::default()',
			'lines_end_in_brackets_only: true',
			'fn a_value_the_site_does_not_admit_is_refused_with_its_path()',
			'Err("options: no \\"a\\"".to_string())'
		]) {
			expect(text).toContain(line);
		}
		expect(text).not.toContain('indent: "');
		expect(text).toContain('#[cfg(test)]\nmod resolve_tests {');
		expect(text).not.toContain('fn an_unbalanced_indent_is_refused');
	});
});
