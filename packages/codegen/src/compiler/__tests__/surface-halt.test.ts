import { describe, expect, it } from 'vitest';
import { buildUnsurfacedNodeMap } from '../../__tests__/helpers/synth-node-map.ts';
import { EmitHaltedError } from '../../types/diagnostics.ts';
import type { GrammarDiagnostic } from '@semmetree/model/diagnostics';
import { FIELD, OPTIONAL, PATTERN, SEQ, STRING, SYMBOL } from '@semmetree/model/rule-types'; // @rule-type-consts
import { deriveSurface } from '../model/surface.ts';
import { carryingRecords } from '../compile.ts';

const word = (name: string) => ({ type: FIELD, name, content: { type: PATTERN, value: '[a-z]+' } });

describe('a refusal raised by the surface pass during compile', () => {
	it('carries the grammar records beside the blocking ones and names the grammar', () => {
		const assembled = buildUnsurfacedNodeMap({
			root: { type: SEQ, members: [{ type: STRING, value: 'x' }, { type: SYMBOL, name: 'arm' }] },
			arm: { type: SEQ, members: [{ type: FIELD, name: 'pattern', content: { type: SYMBOL, name: 'arm_pattern' } }, { type: STRING, value: '=>' }, word('value')] },
			arm_pattern: {
				type: SEQ,
				members: [word('pattern'), { type: OPTIONAL, content: { type: SEQ, members: [{ type: STRING, value: 'if' }, word('condition')] } }],
				annotations: { hoisted: true }
			}
		});
		const known: GrammarDiagnostic = { scope: 'grammar', code: 'known', severity: 'warning', grammar: 'synth', message: 'known', canProceed: true };
		let halted: EmitHaltedError | undefined;
		try {
			carryingRecords({ grammar: 'synth', records: [known] }, () => deriveSurface(assembled));
		} catch (error) {
			halted = error as EmitHaltedError;
		}
		expect(halted).toBeInstanceOf(EmitHaltedError);
		expect(halted!.records).toEqual([known]);
		expect((halted!.blocking as readonly GrammarDiagnostic[]).map((record) => [record.code, record.grammar])).toEqual([['seat-key-spells-seat', 'synth']]);
	});
});
