import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { transform } from 'esbuild';
import { describe, expect, it } from 'vitest';
import { allGrammars, grammarPackageDir } from '@semmetree/codegen/grammars';

const IMPORTED = ['./raw.js', './comments.js', '../kinds.js', '../refused-words.js', '@semmetree/common/utils'];
const PATTERN = /^const _(?:pattern|spelling)_\w+ = \/.+\/[a-z]*;$/;

describe('the loose builders read no table', () => {
	const modulesOf = (grammar: string): readonly string[] => ['coerce.ts', 'comments.ts'].map((file) => join(grammarPackageDir(grammar), 'src/factories', file)).filter((path) => existsSync(path));

	it.each(allGrammars())('%s: the modules hold imports, functions and patterns alone', async (grammar) => {
		for (const path of modulesOf(grammar)) {
			const { code } = await transform(readFileSync(path, 'utf8'), { loader: 'ts', target: 'esnext' });
			const statements = code.split('\n').filter((line) => /^[^\s})]/.test(line));

			expect(statements.filter((line) => !/^(?:import|export|function) /.test(line) && !PATTERN.test(line))).toEqual([]);
			expect([...code.matchAll(/^(?:import .*|\}) from "([^"]+)";$/gm)].map(([, from]) => from).filter((from) => !IMPORTED.includes(from!))).toEqual([]);
		}
	});
});

const TEXT = String.raw`"(?:[^"\\]|\\.)*"`;
const LISTS = {
	'kind ids': /\[TSKindId\.\w+(?:, TSKindId\.\w+)*\](?!:)/g,
	'texts and kind ids': new RegExp(String.raw`\[\[${TEXT}, TSKindId`, 'g'),
	'texts searched': new RegExp(String.raw`\[${TEXT}(?:, ${TEXT})*\]\.(?:includes|find|some)\(`, 'g'),
	'property names': new RegExp(String.raw`keys: \[|isGroupConfig\(\w+, \[|Object\.hasOwn\(\w+, key\)|\{(?: \w+: ${TEXT},?)+ \}\)?\[key\]`, 'g'),
	'names': new RegExp(String.raw`(?<=[(,:=] ?)\[${TEXT}(?:, ${TEXT})*\](?=[,);])`, 'g'),
	'sets': /new (?:Set|Map)\(/g,
	'slots': /\[\{ accessor: /g,
	'readers': /hoistRead\([^;]*\[(?:function|\()/g
};

describe('the strict builders, the setters and the readers walk no list', () => {
	it.each(allGrammars().flatMap((grammar) => ['objects/build.ts', 'objects/views.ts', 'objects/read.ts', 'records/build.ts', 'records/views.ts', 'records/read.ts', 'factories/overlays/routes.ts'].map((file) => [grammar, file] as const)))('%s: %s', async (grammar, file) => {
		const source = readFileSync(join(grammarPackageDir(grammar), 'src', file), 'utf8');
		const { code } = await transform(source, { loader: 'ts', target: 'esnext', minifySyntax: false });
		const flat = code.replace(/\s+/g, ' ').replace(/\[ /g, '[').replace(/ \]/g, ']');

		expect(Object.fromEntries(Object.entries(LISTS).map(([name, list]) => [name, flat.match(list)?.slice(0, 3) ?? []]))).toEqual({ 'kind ids': [], 'texts and kind ids': [], 'texts searched': [], 'property names': [], names: [], sets: [], slots: [], readers: [] });
	});
});

describe('no package ships a table that only the tools read', () => {
	it.each(allGrammars())('%s', (grammar) => {
		const src = join(grammarPackageDir(grammar), 'src');
		const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.ts'));

		expect(files.filter((file) => ['records.ts', 'reparse-hosts.ts'].includes(file))).toEqual([]);
		expect(files.filter((file) => /\b(?:_factoryMap|TOKEN_INTERIORS|REPARSE_HOSTS)\b/.test(readFileSync(join(src, file), 'utf8')))).toEqual([]);
	});
});
