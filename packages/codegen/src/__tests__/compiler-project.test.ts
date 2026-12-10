import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const CODEGEN = resolve(import.meta.dirname, '../..');

function readJson(path: string): { compilerOptions: { composite: boolean }; exclude: string[]; scripts: Record<string, string> } {
	return JSON.parse(readFileSync(resolve(CODEGEN, path), 'utf8'));
}

describe('the compiler project', () => {
	it('lists no emitter and runs in type-check', () => {
		const project = readJson('tsconfig.compiler.json');
		expect(project.compilerOptions.composite).toBe(true);
		expect(project.exclude).toContain('src/emitters');
		expect(project.exclude).toContain('src/bindings');
		expect(readJson('package.json').scripts['type-check']).toContain('tsrs -p tsconfig.compiler.json');
	});
});
