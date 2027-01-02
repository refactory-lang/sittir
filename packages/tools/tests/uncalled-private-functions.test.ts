import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { allGrammars, REPO_ROOT } from '@semmetree/codegen/grammars';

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

/** The names a module imports and never names again, a re-export from another module not being a use. */
function unusedImports(source: string): readonly string[] {
	const imported = [...source.matchAll(/^import (?:type )?(?:\* as ([\w$]+)|\{([^}]*)\}) from [^;]+;/gm)].flatMap(([, whole, names]) =>
		whole !== undefined ? [whole] : [...names!.matchAll(/(?:type )?([\w$]+)(?: as ([\w$]+))?/g)].map(([, name, local]) => local ?? name!)
	);
	const rest = source.replace(/^import (?:type )?(?:\* as [\w$]+|\{[^}]*\}) from [^;]+;/gm, '').replace(/^export (?:type )?\{[^}]*\} from [^;]+;/gm, '').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
	const named = new Set([...rest.matchAll(/[\w$]+/g)].map(([word]) => word));
	return imported.filter((name) => !named.has(name));
}

describe('a generated module', () => {
	const generated = (grammar: string): readonly (readonly [file: string, source: string])[] => {
		const factories = join(REPO_ROOT, 'packages', grammar, 'src/factories');
		return readdirSync(factories).filter((file) => file.endsWith('.ts')).map((file) => [file, readFileSync(join(factories, file), 'utf8')] as const);
	};

	it.each(allGrammars())('%s: imports no name it never uses', (grammar) => {
		const files = generated(grammar);
		expect(files.map(([file]) => file)).toContain('coerce.ts');
		expect(files.flatMap(([file, source]) => unusedImports(source).map((name) => `${file}: ${name}`))).toEqual([]);
	});

	it.each(allGrammars())('%s: declares no private function its exports never call', (grammar) => {
		const files = generated(grammar);
		expect(files.map(([file]) => file)).toContain('coerce.ts');
		expect(files.flatMap(([file, source]) => unreached(source).map((name) => `${file}: ${name}`))).toEqual([]);
	});
});
