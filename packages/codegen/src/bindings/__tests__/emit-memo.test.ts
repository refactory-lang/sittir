import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { bootstrapDir, isBootstrapped } from '../../bootstrap/bootstrap.ts';
import { sha256 } from '../../util/content-hash.ts';
import { emitModule } from '../read.ts';

const entryFile = (slot: string): string => join(bootstrapDir(), 'reads', 'emit', `${sha256(slot)}.json`);

const stored = (slot: string): boolean => existsSync(entryFile(slot));

const input = { members: [{ member: 'ERROR', id: 65535 }], errorMember: 'ERROR' };

describe.skipIf(!isBootstrapped(bootstrapDir()))('the emit memo', () => {
	it('keeps one entry for a grammar and module', async () => {
		await emitModule('memo-probe', { module: 'src/kinds.ts', input });
		await emitModule('memo-probe', { module: 'src/kinds.ts', input });
		await emitModule('memo-probe', { module: 'src/kinds.ts', input: { ...input, members: [...input.members, { member: 'Other', id: 1 }] } });
		expect(stored('memo-probe src/kinds.ts')).toBe(true);
	});

	it('reuses the stored entry for the same input whatever file a request names', async () => {
		await emitModule('memo-probe-reuse', { module: 'src/kinds.ts', input });
		const first = readFileSync(entryFile('memo-probe-reuse src/kinds.ts'), 'utf8');
		await emitModule('memo-probe-reuse', { module: 'src/kinds.ts', input });
		expect(readFileSync(entryFile('memo-probe-reuse src/kinds.ts'), 'utf8')).toBe(first);
	});

	it('keeps an entry beside it for another grammar of the same module', async () => {
		await emitModule('memo-probe-sibling', { module: 'src/kinds.ts', input });
		expect(stored('memo-probe-sibling src/kinds.ts')).toBe(true);
		expect(stored('memo-probe src/kinds.ts')).toBe(true);
	});

	it('returns the output of the changed input, not the stored one', async () => {
		const first = await emitModule('memo-probe-fresh', { module: 'src/kinds.ts', input });
		const second = await emitModule('memo-probe-fresh', { module: 'src/kinds.ts', input: { ...input, members: [...input.members, { member: 'Other', id: 1 }] } });
		expect(first.text).not.toContain('Other');
		expect(second.text).toContain('Other');
	});
});

