import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { assemblePredicted, rawIdTablesOf, withFixtureLexicalRanks } from '../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { emitTypesModules, printTypesInput } from '../types.ts';
import { isEmitInput } from '../is.ts';
import { emitThroughPin } from '../pinned/__tests__/support.ts';
import { IR_STAND_IN } from '../../__tests__/helpers/ir-stand-in.ts';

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
const spreadPair: Bounds.LooseConfig = { words: [a, ...middle, b] };
const taggedSpread: Dyn.LooseConfig = { bounds: { $type: TSKindId.Bounds, words: [a, ...middle, b] } };
const leadingSpread: Dyn.LooseConfig = { bounds: { $type: TSKindId.Bounds, words: [...middle, a, b] } };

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

async function typeCheck(upstream: typeof UPSTREAM, check: string): Promise<void> {
	const raw = await evaluateTempGrammar(upstream, '');
	const { nodeMap, generatedIdTables } = assemblePredicted(raw, withFixtureLexicalRanks(rawIdTablesOf(raw)));
	const root = fileURLToPath(new URL('../../../../..', import.meta.url));
	const dir = join(root, '.list-minimum-check');
	rmSync(dir, { recursive: true, force: true });
	mkdirSync(dir);
	try {
		const modules = emitTypesModules({ grammar: 'demo', nodeMap, generatedIdTables });
		const kinds = emitThroughPin('src/kinds.ts', modules.kinds);
		const is = emitThroughPin('src/is.ts', isEmitInput({ grammar: 'demo', nodeMap, generatedIdTables }));
		expect(kinds.diagnostics).toEqual([]);
		expect(is.diagnostics).toEqual([]);
		writeFileSync(join(dir, 'kinds.ts'), kinds.text!);
		writeFileSync(join(dir, 'types.ts'), printTypesInput(modules.types));
		writeFileSync(join(dir, 'types-internal.ts'), printTypesInput(modules.internal));
		writeFileSync(join(dir, 'is.ts'), is.text!);
		writeFileSync(join(dir, 'ir.ts'), IR_STAND_IN);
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

