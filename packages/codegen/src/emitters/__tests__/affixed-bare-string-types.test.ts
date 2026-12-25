import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { assemblePredicted, rawIdTablesOf, withFixtureLexicalRanks } from '../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { bootstrapDir, isBootstrapped } from '../../bootstrap/bootstrap.ts';
import { emitThroughPin } from '../pinned/__tests__/support.ts';
import { emitTypesModules, printTypesInput } from '../types.ts';
import { isEmitInput } from '../is.ts';
import { IR_STAND_IN } from '../../__tests__/helpers/ir-stand-in.ts';

const UPSTREAM = {
	extras: '/\\s/',
	rules: [
		'source: ($) => repeat(choice($.holder, $.tagged, $.metas))',
		"holder: ($) => seq('<', seq(repeat($.attr), choice($.meta, $.param)), repeat(seq(',', seq(repeat($.attr), choice($.meta, $.param)))), optional(','), '>')",
		"attr: ($) => seq('#', $.word)",
		'meta: () => /\\$[a-z]+/',
		"param: ($) => seq(field('name', $.word), ':', field('type', $.word))",
		"tagged: ($) => seq('@', field('tag', $.meta))",
		"metas: ($) => seq('[', repeat1($.meta), ']')"
	].join(', ')
};

const CHECK = `import type { Holder, Item, Tagged, Metas, Meta, Param } from './types.ts';

declare const meta: Meta.Bound;
declare const param: Param.Bound;
declare function holder(...args: Holder.LooseArgs): Holder.Bound;
declare function item(...args: Item.LooseArgs): Item.Bound;
declare function tagged(...args: Tagged.LooseArgs): Tagged.Bound;
declare function metas(...args: Metas.LooseArgs): Metas.Bound;

holder(meta, param, item({ content: meta }));
item({ content: meta });
tagged({ tag: meta });
metas(meta);

// @ts-expect-error no candidate of a list item is built from a bare word
holder('x');
// @ts-expect-error no candidate of a group's content is built from a bare word
item({ content: 'x' });
// @ts-expect-error a slot whose only candidate is affixed takes no bare word
tagged({ tag: 'x' });
// @ts-expect-error a list whose only element kind is affixed takes no bare word
metas('x');
`;

it.skipIf(!isBootstrapped(bootstrapDir()))('a bare word reaches a slot only through an unaffixed candidate', async () => {
	const raw = await evaluateTempGrammar(UPSTREAM, 'groups: { item: ($) => seq(repeat($.attr), choice($.meta, $.param)) }', {
		bindings: "edits: { meta: { '.': regex(/\\$(?<name>[a-z]+)/) } }"
	});
	const { nodeMap, generatedIdTables } = assemblePredicted(raw, withFixtureLexicalRanks(rawIdTablesOf(raw)));
	const root = fileURLToPath(new URL('../../../../..', import.meta.url));
	const dir = mkdtempSync(join(root, '.affixed-bare-string-'));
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
		const compiler = join(dirname(createRequire(import.meta.url).resolve('typescript/package.json')), 'bin', 'tsc');
		const result = spawnSync(process.execPath, [compiler, '-p', join(dir, 'tsconfig.json'), '--pretty', 'false'], { encoding: 'utf8', timeout: 60_000 });
		expect(result.error).toBeUndefined();
		expect(result.stdout + result.stderr).toBe('');
		expect(result.status).toBe(0);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}, 120_000);
