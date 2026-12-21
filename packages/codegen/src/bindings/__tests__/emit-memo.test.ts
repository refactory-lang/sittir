import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { bootstrapDir, isBootstrapped } from '../../bootstrap/bootstrap.ts';
import { emitModule } from '../read.ts';

const entries = (): number => {
	const dir = join(bootstrapDir(), 'reads', 'emit');
	return existsSync(dir) ? readdirSync(dir).length : 0;
};

describe.skipIf(!isBootstrapped(bootstrapDir()))('the emit memo', () => {
	it('keeps one entry per grammar and module, whatever file a request names and whatever its input', async () => {
		const input = { members: [{ member: 'ERROR', id: 65535 }], errorMember: 'ERROR' };
		await emitModule('memo-probe', { module: 'src/kinds.ts', file: 'one/kinds.ts', input });
		const held = entries();
		await emitModule('memo-probe', { module: 'src/kinds.ts', file: 'two/kinds.ts', input });
		await emitModule('memo-probe', { module: 'src/kinds.ts', file: 'three/kinds.ts', input: { ...input, members: [{ member: 'ERROR', id: 65535 }, { member: 'Other', id: 1 }] } });
		expect(entries()).toBe(held);
	});

	it('keeps an entry for each grammar of one module', async () => {
		const input = { members: [{ member: 'ERROR', id: 65535 }], errorMember: 'ERROR' };
		await emitModule('memo-probe', { module: 'src/kinds.ts', file: 'a/kinds.ts', input });
		const held = entries();
		await emitModule('memo-probe-sibling', { module: 'src/kinds.ts', file: 'a/kinds.ts', input });
		expect(entries()).toBe(held + 1);
	});
});
