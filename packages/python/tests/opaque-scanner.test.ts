import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableRuntime } from '@sittir/common/engine';
import python from '../src/index.ts';
import { TSKindId } from '../src/kinds.ts';

describe('a string whose prefix the scanner accepts outside the prefix enum', () => {
	it('reads raw, carried as opaque, where a holder of a token the grammar lexes would be a defect', async () => {
		using engine = await createEngine(python, { api: 'strict' });
		const runtime = await portableRuntime(engine);
		const carried: string[] = [];
		const read = runtime.read(engine.parse('x = bf"a"\n') as never, (node, carry) => carried.push(`${engine.trivia.kindName(node.$type)}:${carry.reason}`));
		expect(carried).toEqual(['string:opaque']);
		const value = (read as { readonly statements: readonly { readonly value: object }[] }).statements[0]!.value;
		expect('$path' in value).toBe(false);
		expect(engine.trivia.kindName((value as { readonly $type: number }).$type)).toBe('string');
	});

	it('reads its scanner token raw too, when the token is read on its own', async () => {
		using engine = await createEngine(python, { api: 'strict' });
		const runtime = await portableRuntime(engine);
		const carried: string[] = [];
		runtime.read({ $type: TSKindId.StringStart, $verbatim: 'bf"' } as never, (node, carry) => carried.push(`${engine.trivia.kindName(node.$type)}:${carry.reason}`));
		expect(carried).toEqual(['string_start:opaque']);
	});
});
