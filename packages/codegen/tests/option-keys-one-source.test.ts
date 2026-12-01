import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { structure as typescriptStructure } from '../../typescript/src/utils.ts';
import { structure as pythonStructure } from '../../python/src/utils.ts';
import { structure as rustStructure } from '../../rust/src/utils.ts';
import { structure as scmStructure } from '../../scm/src/utils.ts';
import { structure as regexStructure } from '../../regex/src/utils.ts';

const grammars = [
	['typescript', typescriptStructure],
	['python', pythonStructure],
	['rust', rustStructure],
	['scm', scmStructure],
	['regex', regexStructure]
] as const;

const guardsOf = (name: string): Map<string, string[]> => {
	const source = readFileSync(new URL(`../../${name}/src/factories/coerce.ts`, import.meta.url), 'utf8');
	const table = source.slice(source.indexOf('const _optionGuards'));
	const guards = new Map<string, string[]>();
	for (const match of table.matchAll(/^\t\t"?(\w+)"?: \(rest: object, block: object \| undefined\) => \{\n([\s\S]*?)^\t\t\},?$/gm)) {
		guards.set(match[1]!, [...match[2]!.matchAll(/if \('([^']+)' in rest\)/g)].map((key) => key[1]!));
	}
	return guards;
};

describe.each(grammars)('the option keys of %s have one source', (name, structure) => {
	it('gives each guard the keys its structure row declares', () => {
		const guards = guardsOf(name);
		const rows = new Map(Object.values(structure).map((row) => [row.kind, row]));
		for (const [kind, keys] of guards) expect(rows.get(kind)?.options ?? [], kind).toEqual(keys);
		const optioned = [...rows.values()].filter((row) => (row.options?.length ?? 0) > 0);
		if (optioned.length > 0) expect(guards.size).toBeGreaterThan(0);
	});
});
