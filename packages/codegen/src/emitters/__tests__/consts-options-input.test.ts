import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileForGeneration } from '../../generate.ts';
import { grammarPackage } from '../../grammars.ts';
import { loadPackageIdTables } from '../../compiler/generated-metadata.ts';
import { formatSource } from '../../format-source.ts';
import type { AssembledNonterminal } from '../../compiler/model/node-map.ts';
import { bitflagEnumsOf, constsEmitInput } from '../consts.ts';
import { bootstrapDir, isBootstrapped } from '../../bootstrap/bootstrap.ts';
import { emitThroughPin } from '../pinned/__tests__/support.ts';

const binding = (constName: string, values: readonly string[], extra: { kind?: string; nonEmptyRepeat?: boolean } = {}) => ({
	kind: extra.kind ?? 'modifiers',
	field: { name: 'flags' } as AssembledNonterminal,
	constName,
	values,
	nonEmptyRepeat: extra.nonEmptyRepeat ?? false
});

describe('bitflagEnumsOf', () => {
	it('sorts by const name, drops a repeated name and numbers each member by its place', () => {
		const enums = bitflagEnumsOf([binding('Zeta', ['b', 'a']), binding('Alpha', ['x', 'y']), binding('Zeta', ['c', 'd'])]);
		expect(enums.map(({ name }) => name)).toEqual(['Alpha', 'Zeta']);
		expect(enums[1]!.members).toEqual([
			{ name: 'B', shift: 0 },
			{ name: 'A', shift: 1 }
		]);
	});

	it('gives a set that may be empty a None member, and a non-empty repeat none', () => {
		const [open, nonEmpty] = bitflagEnumsOf([binding('Open', ['a', 'b']), binding('Required', ['a', 'b'], { nonEmptyRepeat: true })]);
		expect([open!.none, nonEmpty!.none]).toEqual([true, false]);
	});

	it('names a punctuation member by its mnemonic and a word by its pascal case', () => {
		const [flags] = bitflagEnumsOf([binding('Ops', ['<=', 'static_mut', '9lives'])]);
		expect(flags!.members.map(({ name }) => name)).toEqual(['Le', 'StaticMut', 'K9lives']);
	});
});

describe('constsEmitInput', () => {
	it('carries every fact of the committed consts of a grammar', async () => {
		const pkg = grammarPackage('scm');
		const compilation = await compileForGeneration({ package: pkg, generatedIdTables: await loadPackageIdTables(pkg) });
		const input = constsEmitInput({ grammar: 'scm', nodeMap: compilation.nodeMap });
		expect(input.interiors.map(({ kind }) => kind)).toEqual(['comment', 'escape_sequence']);
		expect(input.bitflags).toEqual([]);
		const committed = readFileSync(join(pkg.dir, 'src', 'consts.ts'), 'utf8');
		if (isBootstrapped(bootstrapDir())) expect(await formatSource('src/consts.ts', emitThroughPin('src/consts.ts', input).text!)).toBe(committed);
	}, 120_000);
});
