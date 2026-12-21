import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { bootstrapDir, isBootstrapped } from '../../bootstrap/bootstrap.ts';
import { sha256 } from '../../util/content-hash.ts';
import { emitModule } from '../read.ts';

const stored = (slot: string): boolean => existsSync(join(bootstrapDir(), 'reads', 'emit', `${sha256(slot)}.json`));

const input = { members: [{ member: 'ERROR', id: 65535 }], errorMember: 'ERROR' };

describe.skipIf(!isBootstrapped(bootstrapDir()))('the emit memo', () => {
	it('keeps the entry of a grammar and module, and none named for the file a request names', async () => {
		const files = [1, 2, 3].map(() => `${randomUUID()}/kinds.ts`);
		await emitModule('memo-probe', { module: 'src/kinds.ts', file: files[0]!, input });
		await emitModule('memo-probe', { module: 'src/kinds.ts', file: files[1]!, input });
		await emitModule('memo-probe', { module: 'src/kinds.ts', file: files[2]!, input: { ...input, members: [...input.members, { member: 'Other', id: 1 }] } });
		expect(stored('memo-probe src/kinds.ts')).toBe(true);
		for (const file of files) expect(stored(file)).toBe(false);
	});

	it('keeps an entry beside it for another grammar of the same module', async () => {
		await emitModule('memo-probe-sibling', { module: 'src/kinds.ts', file: 'a/kinds.ts', input });
		expect(stored('memo-probe-sibling src/kinds.ts')).toBe(true);
		expect(stored('memo-probe src/kinds.ts')).toBe(true);
	});

	it('returns the output of the changed input, not the stored one', async () => {
		const file = `${randomUUID()}/kinds.ts`;
		const first = await emitModule('memo-probe-fresh', { module: 'src/kinds.ts', file, input });
		const second = await emitModule('memo-probe-fresh', { module: 'src/kinds.ts', file, input: { ...input, members: [...input.members, { member: 'Other', id: 1 }] } });
		expect(first.text).not.toContain('Other');
		expect(second.text).toContain('Other');
	});
});

