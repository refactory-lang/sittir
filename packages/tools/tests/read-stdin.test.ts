import { Readable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { readStdin } from '../src/read-stdin.ts';

describe('reading the text on standard input', () => {
	it('gives the same text whether the stream hands over bytes or decoded strings', async () => {
		const bytes = Buffer.from('fn main() { "é"; }\n');
		const parts = [bytes.subarray(0, 14), bytes.subarray(14)];
		expect(await readStdin(Readable.from(parts))).toBe(bytes.toString('utf8'));
		const decoded = Readable.from(parts, { objectMode: false });
		decoded.setEncoding('utf8');
		expect(await readStdin(decoded)).toBe(bytes.toString('utf8'));
	});
});
