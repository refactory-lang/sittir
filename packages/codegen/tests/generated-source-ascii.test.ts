import { describe, it, expect } from 'vitest';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { writeFile } from '../src/run-codegen.ts';
import { GENERATED_HEADER, asciiJson } from '../src/emitters/generated-source.ts';
import { emitVocabularyPaths } from '../src/bindings/vocabulary-paths.ts';
import { stringLiteral } from '../src/util/string-literal.ts';

const isAscii = (text: string): boolean => [...text].every((char) => char.charCodeAt(0) <= 0x7f);

describe('a generated module is ASCII', () => {
	it('is refused at the write when it holds a character above 0x7F, naming where', async () => {
		const dir = mkdtempSync(join(tmpdir(), 'sittir-ascii-'));
		const path = join(dir, 'module.rs');
		try {
			await expect(writeFile(path, 'const A: u8 = 1;\n// x — y\n')).rejects.toThrow(`${path}:2:6: U+2014`);
			expect(existsSync(path)).toBe(false);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it('is written when every character is ASCII', async () => {
		const dir = mkdtempSync(join(tmpdir(), 'sittir-ascii-'));
		const path = join(dir, 'module.rs');
		try {
			await writeFile(path, '// x - y\n');
			expect(readFileSync(path, 'utf8')).toBe('// x - y\n');
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it('writes a value past ASCII as escapes that read back as the same value', () => {
		const value = { text: '﷐\n', expected: 'buildIdentifier(…)', astral: '\u{1F600}' };
		const text = asciiJson(value);
		expect(isAscii(text)).toBe(true);
		expect(JSON.parse(text)).toEqual(value);
	});

	it('quotes a string literal past ASCII as escapes that read back as the same text', () => {
		const text = '﷑\n';
		const literal = stringLiteral(text);
		expect(isAscii(literal)).toBe(true);
		expect(JSON.parse(literal)).toBe(text);
	});

	it('opens with an ASCII header', () => {
		expect(isAscii(GENERATED_HEADER)).toBe(true);
		const paths = emitVocabularyPaths({ kinds: new Map(), namespaces: new Set(), aliases: [] } as unknown as Parameters<typeof emitVocabularyPaths>[0]);
		expect(paths.startsWith(`${GENERATED_HEADER}\n`)).toBe(true);
	});
});
