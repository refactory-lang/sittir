import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { assemblePredicted, rawIdTablesOf, withFixtureLexicalRanks } from '../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { emitTypesModules } from '../types.ts';
import { emitIs } from '../is.ts';

const UPSTREAM = {
	extras: '/\\s/',
	rules: [
		'source: ($) => repeat($.dyn)',
		"dyn: ($) => seq('dyn', field('bounds', $.bounds))",
		"bounds: ($) => seq($.word, repeat1(seq('+', $.word)))",
		'word: () => /[a-z]+/'
	].join(', ')
};

const CHECK = `import type { Bounds, Dyn } from './types.ts';
import { TSKindId } from './kinds.ts';

declare const dyn: Dyn.Parsed;
declare function bounds(...args: Bounds.LooseArgs): Bounds.Bound;

const [a] = dyn.bounds().words();
const b = a;
const c = a;

bounds(a, b);
bounds(a, b, c);
bounds([a, b]);
dyn.$with.bounds(a, b);
dyn.$with.bounds([a, b, c]);

declare const middle: typeof a[];
declare const prebuilt: Bounds.Bound;
bounds(prebuilt);
bounds(a, ...middle, b);
bounds([a, ...middle, b]);
dyn.$with.bounds(a, ...middle, b);
dyn.$with.bounds([a, ...middle, b]);

const pair: Bounds.LooseConfig = { words: [a, b] };
const taggedPair: Dyn.LooseConfig = { bounds: { $type: TSKindId.Bounds, words: [a, b] } };

// @ts-expect-error a config's list of one item is refused as well
const lone: Bounds.LooseConfig = { words: [a] };
// @ts-expect-error a config's lone value is no list of two items
const scalar: Bounds.LooseConfig = { words: a };
// @ts-expect-error a nested kind-tagged config's lone value is refused
const taggedScalar: Dyn.LooseConfig = { bounds: { $type: TSKindId.Bounds, words: a } };
// @ts-expect-error a nested kind-tagged config's list of one item is refused
const taggedLone: Dyn.LooseConfig = { bounds: { $type: TSKindId.Bounds, words: [a] } };

// @ts-expect-error a list whose rule needs two items refuses one
bounds(a);
// @ts-expect-error a list whose rule needs two items refuses one in one array
bounds([a]);
// @ts-expect-error a list whose rule needs two items refuses none
bounds();
// @ts-expect-error a list whose rule needs two items refuses one in \`$with\`
dyn.$with.bounds(a);
// @ts-expect-error a list whose rule needs two items refuses one in one array of \`$with\`
dyn.$with.bounds([a]);
`;

const FINAL_UPSTREAM = {
	extras: '/\\s/',
	rules: [
		'source: ($) => repeat($.dyn)',
		"dyn: ($) => seq('dyn', field('bounds', $.bounds))",
		"bounds: ($) => seq(repeat1(seq($.word, '+')), choice($.word, $.last))",
		'word: () => /[a-z]+/',
		'last: () => /[A-Z]+/'
	].join(', ')
};

const FINAL_CHECK = `import type { Bounds, Last, Word } from './types.ts';

declare function bounds(...args: Bounds.LooseArgs): Bounds.Bound;

declare const word: Word.Parsed;
declare const last: Last.Parsed;
declare const middle: Word.Parsed[];

bounds(word, word);
bounds(word, last);
bounds(word, ...middle, last);

// @ts-expect-error a repeated item and a final item are two items, so a lone word is refused
bounds(word);
// @ts-expect-error the final kind alone is refused
bounds(last);
// @ts-expect-error the final kind alone in one array is refused
bounds([last]);
`;

async function typeCheck(upstream: typeof UPSTREAM, check: string): Promise<void> {
	const raw = await evaluateTempGrammar(upstream, '');
	const { nodeMap, generatedIdTables } = assemblePredicted(raw, withFixtureLexicalRanks(rawIdTablesOf(raw)));
	const root = fileURLToPath(new URL('../../../../..', import.meta.url));
	const dir = mkdtempSync(join(root, '.list-minimum-'));
	try {
		const modules = emitTypesModules({ grammar: 'demo', nodeMap, generatedIdTables });
		if (modules.kinds === undefined) throw new Error('the synthetic grammar emitted no kinds module');
		writeFileSync(join(dir, 'kinds.ts'), modules.kinds);
		writeFileSync(join(dir, 'types.ts'), modules.types);
		writeFileSync(join(dir, 'types-internal.ts'), modules.internal);
		writeFileSync(join(dir, 'is.ts'), emitIs({ grammar: 'demo', nodeMap, generatedIdTables }));
		writeFileSync(join(dir, 'check.ts'), check);
		writeFileSync(
			join(dir, 'tsconfig.json'),
			JSON.stringify({ extends: '../tsconfig.json', compilerOptions: { noEmit: true, types: ['node'] }, include: ['*.ts'], references: [] })
		);
		const compiler = join(dirname(createRequire(import.meta.url).resolve('typescript/package.json')), 'bin', 'tsc');
		const result = spawnSync(process.execPath, [compiler, '-p', join(dir, 'tsconfig.json'), '--pretty', 'false'], { encoding: 'utf8', timeout: 60_000 });
		expect(result.error).toBeUndefined();
		expect(result.stdout + result.stderr).toBe('');
		expect(result.status).toBe(0);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

it('a list whose rule needs two items takes two or more, as items or as one array, and refuses one in every form', () => typeCheck(UPSTREAM, CHECK), 120_000);

it('a list of repeated items and a required final item needs both, and refuses the final item alone', () => typeCheck(FINAL_UPSTREAM, FINAL_CHECK), 120_000);
