import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableRuntime } from '@sittir/common/engine';
import rust from '../src/index.ts';
import { TSKindId } from '../src/kinds.ts';

describe('a token the grammar lexes, read verbatim', () => {
	it('is a defect: the portable read names the grammar, the token and its text', async () => {
		using engine = await createEngine(rust, { api: 'strict' });
		const runtime = await portableRuntime(engine);
		expect(() => runtime.read({ $type: TSKindId.IntegerLiteralHex, $verbatim: '0xZZ' } as never)).toThrow(/rust[\s\S]*integer_literal_hex[\s\S]*"0xZZ"/);
	});
});
