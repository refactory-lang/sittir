import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { allGrammars, REPO_ROOT } from '@sittir/codegen/grammars';

/** The private top-level functions of a module that no exported declaration reaches. */
function unreached(source: string): readonly string[] {
	const starts = [...source.matchAll(/^(export )?(?:async )?(function\*?|const|let|var|class|type|interface) ([\w$]+)/gm)];
	const text = new Map<string, string>();
	for (const [at, start] of starts.entries()) text.set(start[3]!, (text.get(start[3]!) ?? '') + source.slice(start.index, starts[at + 1]?.index));
	const reached = new Set(starts.filter((start) => start[1] !== undefined).map((start) => start[3]!));
	for (const [, names] of source.matchAll(/^export \{([^}]*)\}/gm)) for (const [name] of names!.matchAll(/[\w$]+/g)) reached.add(name);
	for (const at of reached) for (const [word] of text.get(at)?.matchAll(/[\w$]+/g) ?? []) if (text.has(word)) reached.add(word);
	return starts.filter((start) => start[1] === undefined && start[2]!.startsWith('function') && !reached.has(start[3]!)).map((start) => start[3]!).filter((name, at, all) => all.indexOf(name) === at);
}

describe('a generated module', () => {
	it.each(allGrammars())('%s: declares no private function its exports never call', (grammar) => {
		const factories = join(REPO_ROOT, 'packages', grammar, 'src/factories');
		const files = readdirSync(factories).filter((file) => file.endsWith('.ts'));
		expect(files).toContain('coerce.ts');
		expect(files.flatMap((file) => unreached(readFileSync(join(factories, file), 'utf8')).map((name) => `${file}: ${name}`))).toEqual([]);
	});
});
