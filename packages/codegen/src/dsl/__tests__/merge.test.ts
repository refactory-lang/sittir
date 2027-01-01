import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { evaluateDsl } from '../evaluate.ts';
import { FULL_PIPELINE_TIMEOUT } from '@semmetree/model/timeouts';
import { runTreeSitterCliCapturing } from '../../transpile/tree-sitter-cli.ts';
import { verbCtxOf } from '../verbs/copy.ts';
import type { MergeEntry } from '../primitives/merge.ts';
import { applyMerges } from '../verbs/merge.ts';
import { installFakeDsl, restoreFakeDsl } from './_test-helpers.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const chain = (name: string): string => resolve(here, 'fixtures/layer-chain', name);

const SYM = (name: string) => ({ type: 'SYMBOL', name });
const STRING = (value: string) => ({ type: 'STRING', value });
const SEQ = (...members: unknown[]) => ({ type: 'SEQ', members });
const CHOICE = (...members: unknown[]) => ({ type: 'CHOICE', members });
const ALIAS = (content: unknown, value: string) => ({ type: 'ALIAS', content, named: true, value });

const ctxOf = (rules: Record<string, unknown>, supertypes: string[] = []) => verbCtxOf({ name: 'g', rules, supertypes, inline: [] } as never);

beforeAll(() => installFakeDsl());
afterAll(restoreFakeDsl);

describe('applyMerges: every reference to a merged kind becomes its display', () => {
	const rules = () => ({
		program: SEQ(SYM('a'), SYM('b'), STRING(';')),
		_either: CHOICE(SYM('a'), SYM('b'), SYM('c')),
		a: SEQ(STRING('('), SYM('a'), STRING(')')),
		b: SEQ(SYM('c'), STRING('.')),
		c: STRING('c')
	});

	it('aliases each reference in a shown rule, a hidden rule and a merged kind itself, and leaves the bodies and other kinds alone', () => {
		const ctx = ctxOf(rules());
		applyMerges([{ name: 'ab', kinds: ['a', 'b'] }], ctx);
		expect(ctx.rules.program).toEqual(SEQ(ALIAS(SYM('a'), 'ab'), ALIAS(SYM('b'), 'ab'), STRING(';')));
		expect(ctx.rules._either).toEqual(CHOICE(ALIAS(SYM('a'), 'ab'), ALIAS(SYM('b'), 'ab'), SYM('c')));
		expect(ctx.rules.a).toEqual(SEQ(STRING('('), ALIAS(SYM('a'), 'ab'), STRING(')')));
		expect(ctx.rules.b).toEqual(rules().b);
		expect(ctx.diagnostics).toEqual([]);
	});

	it('keeps a reference an alias already shows, and records an alias effect per reference scoped to a shown rule, then the merge', () => {
		const ctx = ctxOf({ program: SEQ(ALIAS(SYM('a'), 'shown'), SYM('b')), _h: SYM('a'), a: STRING('a'), b: STRING('b') });
		applyMerges([{ name: 'ab', kinds: ['a', 'b'] }], ctx);
		expect(ctx.rules.program).toEqual(SEQ(ALIAS(SYM('a'), 'shown'), ALIAS(SYM('b'), 'ab')));
		expect(ctx.effects).toEqual([
			{ kind: 'alias', from: 'b', to: 'ab', scope: 'program' },
			{ kind: 'alias', from: 'a', to: 'ab' },
			{ kind: 'merge', name: 'ab', kinds: ['a', 'b'] }
		]);
	});

	it('shows a copy that is shown as a merged kind under the display too, and keeps one shown under another name', () => {
		const ctx = ctxOf({
			program: SEQ(ALIAS(SYM('_a_program'), 'a'), ALIAS(SYM('_a_other'), 'other'), ALIAS(SYM('c'), 'a')),
			_a_program: SEQ(STRING('('), ALIAS(SYM('_a_program'), 'a'), STRING(')')),
			_a_other: STRING('a'),
			a: STRING('a'),
			b: STRING('b'),
			c: STRING('c')
		});
		applyMerges([{ name: 'ab', kinds: ['a', 'b'] }], ctx, { _a_program: 'a', _a_other: 'a' });
		expect(ctx.rules.program).toEqual(SEQ(ALIAS(SYM('_a_program'), 'ab'), ALIAS(SYM('_a_other'), 'other'), ALIAS(SYM('c'), 'a')));
		expect(ctx.rules._a_program).toEqual(SEQ(STRING('('), ALIAS(SYM('_a_program'), 'ab'), STRING(')')));
		expect(ctx.effects).toEqual([
			{ kind: 'alias', from: '_a_program', to: 'ab', scope: 'program' },
			{ kind: 'alias', from: '_a_program', to: 'ab' },
			{ kind: 'merge', name: 'ab', kinds: ['a', 'b'] }
		]);
	});

	it('gives a reference under a supertype no scope', () => {
		const ctx = ctxOf({ program: SYM('any'), any: CHOICE(SYM('a'), SYM('b')), a: STRING('a'), b: STRING('b') }, ['any']);
		applyMerges([{ name: 'ab', kinds: ['a', 'b'] }], ctx);
		expect(ctx.effects.filter((effect) => effect.kind === 'alias')).toEqual([
			{ kind: 'alias', from: 'a', to: 'ab' },
			{ kind: 'alias', from: 'b', to: 'ab' }
		]);
	});
});

describe('applyMerges refusals', () => {
	const refused = (entry: MergeEntry, rules: Record<string, unknown>) => {
		const ctx = ctxOf(rules);
		applyMerges([entry], ctx);
		return { messages: ctx.diagnostics.map((diagnostic) => [diagnostic.code, diagnostic.message]), rules: ctx.rules };
	};
	const rules = { program: SEQ(SYM('a'), SYM('b')), a: STRING('a'), b: STRING('b'), taken: STRING('t') };

	it('refuses one kind, a kind that is no rule, and a display the grammar already names, changing nothing', () => {
		expect(refused({ name: 'ab', kinds: ['a'] }, rules).messages).toEqual([['merge-invalid', "merge 'ab': a merge names two or more kinds"]]);
		expect(refused({ name: 'ab', kinds: ['a', 'nope'] }, rules).messages).toEqual([['merge-invalid', "merge 'ab': 'nope' is no rule of the grammar"]]);
		const taken = refused({ name: 'taken', kinds: ['a', 'b'] }, rules);
		expect(taken.messages).toEqual([['merge-invalid', "merge 'taken': the grammar already names 'taken'"]]);
		expect(taken.rules).toEqual(rules);
	});

	it('records the narrowing each kind names, and refuses a name for a kind it does not hold or one name for two kinds', () => {
		const ctx = ctxOf(rules);
		applyMerges([{ name: 'ab', kinds: ['a', 'b'], places: { a: 'TypePath', b: 'Path' } }], ctx);
		expect(ctx.effects.at(-1)).toEqual({ kind: 'merge', name: 'ab', kinds: ['a', 'b'], places: { a: 'TypePath', b: 'Path' } });
		expect(refused({ name: 'ab', kinds: ['a', 'b'], places: { taken: 'TypePath' } }, rules).messages).toEqual([['merge-invalid', "merge 'ab': 'taken' has a name for its narrowing but is none of its kinds"]]);
		expect(refused({ name: 'ab', kinds: ['a', 'b'], places: { a: 'TypePath', b: 'TypePath' } }, rules).messages).toEqual([['merge-invalid', "merge 'ab': 'a' and 'b' both name their narrowing 'TypePath'"]]);
	});
});

describe('a merge in a layer above the first reaches both runtimes', () => {
	it('semmetree evaluates every reference as an alias of the display', async () => {
		const evaluated = (await evaluateDsl(chain('merge-layer2.ts'))) as { rules: Record<string, unknown> };
		const shown = JSON.stringify(evaluated.rules._expression);
		expect(shown.match(/"value":"operation"/g)?.length).toBe(2);
		expect(JSON.stringify(evaluated.rules.call_expression)).not.toContain('"value":"operation"');
	});

	it('tree-sitter generates the display as one node type over both kinds', () => {
		const dir = mkdtempSync(join(tmpdir(), 'semmetree-merge-cli-'));
		try {
			writeFileSync(join(dir, 'grammar.js'), `export { default } from ${JSON.stringify(pathToFileURL(chain('merge-layer2.ts')).href)};\n`);
			writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'tree-sitter-merge', type: 'module' }));
			const run = runTreeSitterCliCapturing(['generate', '--json-summary'], dir);
			expect(run.status).toBe(0);
			const nodeTypes = JSON.parse(readFileSync(join(dir, 'src/node-types.json'), 'utf8')) as { type: string; named: boolean }[];
			expect(nodeTypes.some((node) => node.type === 'operation' && node.named)).toBe(true);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	}, FULL_PIPELINE_TIMEOUT);
});
