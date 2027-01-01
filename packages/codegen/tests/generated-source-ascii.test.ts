import { describe, it, expect } from 'vitest';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { writeFile } from '../src/run-codegen.ts';
import { GENERATED_HEADER, asciiJson, assertAsciiSource, isAscii, unicodeEscape } from '../src/util/generated-source.ts';
import { emitVocabularyPaths } from '../src/bindings/vocabulary-paths.ts';
import { rustCharLiteral, singleQuotedLiteral, stringLiteral } from '../src/util/string-literal.ts';
import { regexLiteral } from '../src/compiler/model/leaf-pattern.ts';

describe('a generated module is ASCII', () => {
	it('is refused at the write when it holds a character above 0x7F, naming where', async () => {
		const dir = mkdtempSync(join(tmpdir(), 'semmetree-ascii-'));
		const path = join(dir, 'module.rs');
		try {
			await expect(writeFile(path, 'const A: u8 = 1;\n// x — y\n')).rejects.toThrow(`${path}:2:6: U+2014`);
			expect(existsSync(path)).toBe(false);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it('is written when every character is ASCII', async () => {
		const dir = mkdtempSync(join(tmpdir(), 'semmetree-ascii-'));
		const path = join(dir, 'module.rs');
		try {
			await writeFile(path, '// x - y\n');
			expect(readFileSync(path, 'utf8')).toBe('// x - y\n');
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it('tells ASCII text from text past it, and escapes one UTF-16 code unit', () => {
		expect(['plain\n~\u007f', 'caf\u00e9', '\u2003', '\u{1F600}', ''].map(isAscii)).toEqual([true, false, false, false, true]);
		expect(['\u00e9', '\u2003', '\ud83d', '\ufdd0'].map(unicodeEscape)).toEqual(['u00e9', 'u2003', 'ud83d', 'ufdd0']);
	});

	it('writes a value past ASCII as escapes that read back as the same value', () => {
		const value = { text: '﷐\n', expected: 'buildIdentifier(…)', astral: '\u{1F600}' };
		const text = asciiJson(value);
		expect(isAscii(text)).toBe(true);
		expect(JSON.parse(text)).toEqual(value);
	});

	it('quotes in either quote, the other quote left as it is', () => {
		const text = `it's "\u00e9" \\ \n`;
		const single = singleQuotedLiteral(text);
		expect(isAscii(single)).toBe(true);
		expect(new Function(`return ${single};`)()).toBe(text);
		expect(single).toContain(`"`);
	});

	it('quotes a string literal past ASCII as escapes that read back as the same text', () => {
		const text = '﷑\n';
		const literal = stringLiteral(text);
		expect(isAscii(literal)).toBe(true);
		expect(JSON.parse(literal)).toBe(text);
	});

	it('serializes what JSON.stringify serializes, undefined included', () => {
		expect(asciiJson(undefined)).toBe(JSON.stringify(undefined));
	});

	it('writes a regex past ASCII so it matches and reads back as the same pattern', () => {
		expect(regexLiteral(/a+/g)).toBe('/a+/g');
		const pattern = new RegExp('[\u2003\u{1F600}]+', 'u');
		const literal = regexLiteral(pattern);
		expect(isAscii(literal)).toBe(true);
		const written = new Function(`return ${literal};`)() as RegExp;
		expect(written.source).toBe(pattern.source);
		expect(written.flags).toBe(pattern.flags);
		expect(written.test('\u2003\u{1F600}')).toBe(true);
	});

	it('writes a Rust character past ASCII as a braced unicode escape', () => {
		expect(rustCharLiteral('\u00a7')).toBe("'\\u{a7}'");
		expect(rustCharLiteral("'")).toBe("'\\''");
		expect(rustCharLiteral('"')).toBe("'\"'");
	});

	it('quotes a vocabulary path past ASCII as escapes', () => {
		const vocabulary = { kinds: new Map([['declaration.caf\u00e9', {}]]), namespaces: new Set(['declaration']), aliases: [], slots: () => new Map() };
		const source = emitVocabularyPaths(vocabulary as unknown as Parameters<typeof emitVocabularyPaths>[0]);
		expect(() => assertAsciiSource('vocabulary-paths.ts', source)).not.toThrow();
		expect(source).toContain("'declaration.caf\\u00e9'");
	});

	it('opens with an ASCII header', () => {
		expect(isAscii(GENERATED_HEADER)).toBe(true);
		const paths = emitVocabularyPaths({ kinds: new Map(), namespaces: new Set(), aliases: [] } as unknown as Parameters<typeof emitVocabularyPaths>[0]);
		expect(paths.startsWith(`${GENERATED_HEADER}\n`)).toBe(true);
	});
});
