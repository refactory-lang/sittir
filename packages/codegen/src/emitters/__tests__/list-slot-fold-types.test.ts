import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { assemblePredicted, rawIdTablesOf, withFixtureLexicalRanks } from '../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { configErrorLines } from '../../__tests__/helpers/typecheck-ceiling.ts';
import { bootstrapDir, isBootstrapped } from '../../bootstrap/bootstrap.ts';
import { emitThroughPin } from '../pinned/__tests__/support.ts';
import { emitTypesModules, printTypesInput } from '../types.ts';
import { isEmitInput } from '../is.ts';
import { IR_STAND_IN } from '../../__tests__/helpers/ir-stand-in.ts';

const UPSTREAM = {
	extras: '/\\s/',
	rules: [
		'source: ($) => repeat(choice($.call, $.dyn))',
		"call: ($) => seq(field('function', $.scoped), '(', ')')",
		"dyn: ($) => seq('dyn', field('bounds', $.bounds))",
		"bounds: ($) => seq($.scoped_type, repeat(seq('+', $.scoped_type)))",
		"scoped: ($) => seq(field('qualifier', $.word), '::', field('name', choice($.word, $.super)))",
		"scoped_type: ($) => seq(field('qualifier', $.word), '::', field('name', $.type_word))",
		"super: () => 'super'",
		'type_word: () => /[A-Z][a-z]*/'
	].join(', ')
};

const CHECK = `import type { Bounds, Call, Dyn } from './types.ts';

declare const dyn: Dyn.Parsed;
declare const call: Call.Parsed;
declare function bounds(...args: Bounds.BuildArgs): Bounds.Bound;

const read = dyn.bounds();
const [first] = read;
const many = [...read];
const scoped = call.function();

dyn.$with.bounds(first);
dyn.$with.bounds(...read);
dyn.$with.bounds(read);
dyn.$with.bounds([first, ...read]);
dyn.$with.bounds(...many, first);
dyn.$with.bounds(first, ...many);
bounds(first);
bounds(read);
bounds(...many, first);

// @ts-expect-error a path that may end in super is no bound
dyn.$with.bounds(scoped);
// @ts-expect-error a path that may end in super is no bound in one array either
dyn.$with.bounds([scoped]);
// @ts-expect-error a path that may end in super is no bound
bounds(scoped);
// @ts-expect-error a path that may end in super is no bound in one array either
bounds([scoped]);
// @ts-expect-error a list of bounds is never empty
bounds([]);
// @ts-expect-error an array of unknown length may be empty
dyn.$with.bounds(...many);
// @ts-expect-error an array of unknown length may be empty
bounds(many);
`;

it.skipIf(!isBootstrapped(bootstrapDir()))('a list slot holding folded kinds takes the narrowed value, its items or one array of them, and refuses the other forms of the fold', async () => {
	const raw = await evaluateTempGrammar(UPSTREAM, '', { bindings: "edits: { scoped: [{ '.': merge('path', ['scoped', 'scoped_type'], { scoped: 'ExpressionPath', scoped_type: 'TypePath' }) }] }" });
	const { nodeMap, generatedIdTables } = assemblePredicted(raw, withFixtureLexicalRanks(rawIdTablesOf(raw)));
	const root = fileURLToPath(new URL('../../../../..', import.meta.url));
	const dir = mkdtempSync(join(root, '.list-slot-fold-'));
	try {
		const modules = emitTypesModules({ grammar: 'demo', nodeMap, generatedIdTables });
		writeFileSync(join(dir, 'kinds.ts'), emitThroughPin('src/kinds.ts', modules.kinds).text!);
		writeFileSync(join(dir, 'types.ts'), printTypesInput(modules.types));
		writeFileSync(join(dir, 'types-internal.ts'), printTypesInput(modules.internal));
		writeFileSync(join(dir, 'is.ts'), emitThroughPin('src/is.ts', isEmitInput({ grammar: 'demo', nodeMap, generatedIdTables })).text!);
		writeFileSync(join(dir, 'ir.ts'), IR_STAND_IN);
		writeFileSync(join(dir, 'check.ts'), CHECK);
		writeFileSync(
			join(dir, 'tsconfig.json'),
			JSON.stringify({ extends: '../tsconfig.json', compilerOptions: { noEmit: true, types: ['node'] }, include: ['*.ts'], references: [] })
		);
		expect(configErrorLines(join(dir, 'tsconfig.json'), root)).toEqual([]);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}, 120_000);
