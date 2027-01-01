import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createEngine } from '@semmetree/common';
import { FULL_PIPELINE_TIMEOUT } from '@semmetree/model/timeouts';
import { bindingsPath } from '../../bindings/facts.ts';
import { portableModuleInputsOf } from '../../emitters/projection-input.ts';
import { emittedPathReader } from '../../emitters/pinned/__tests__/support.ts';
import { generate } from '../../generate.ts';
import { REPO_ROOT, readPortableReadTable } from '../../grammars.ts';
import type { GrammarName } from '@semmetree/model/grammars';
import go from '../../../../go/src/index.ts';
import typescript from '../../../../typescript/src/index.ts';

const FUNCTION_VALUE_AS_FIELD = '(variable_declarator_plain value: (arrow_function)) @declaration.member.field';

vi.mock('../../bindings/input.ts', async (importOriginal) => {
	const actual = await importOriginal<typeof import('../../bindings/input.ts')>();
	return {
		...actual,
		grammarInput: async (...[grammar, raw, record, scmPath, vocabulary]: Parameters<typeof actual.grammarInput>) => {
			if (grammar !== 'typescript') return actual.grammarInput(grammar, raw, record, scmPath, vocabulary);
			const claimed = join(mkdtempSync(join(tmpdir(), 'semmetree-outside-base-')), 'bindings.scm');
			writeFileSync(claimed, `${readFileSync(scmPath ?? bindingsPath(grammar), 'utf8')}\n${FUNCTION_VALUE_AS_FIELD}\n`);
			return actual.grammarInput(grammar, raw, record, claimed, vocabulary);
		}
	};
});

type Node = { readonly $type: number };
type Language = typeof typescript;

async function readsOf(language: Language, grammar: GrammarName, kindName: string, sources: readonly string[]): Promise<readonly (string | undefined)[]> {
	const generated = await generate({ grammar, outputDir: join(mkdtempSync(join(tmpdir(), 'semmetree-outside-base-out-')), 'src') });
	using engine = await createEngine(language);
	const nodesOf = (source: string): Node[] => {
		const out: Node[] = [];
		const walk = (node: Node): void => {
			out.push(node);
			for (const child of (engine.query as unknown as (n: Node) => { readonly $children: Iterable<Node | number> })(node).$children) if (typeof child !== 'number') walk(child);
		};
		walk(engine.parse(source) as unknown as Node);
		return out;
	};
	const nodes = sources.map((source) => {
		const node = nodesOf(source).find((at) => engine.trivia.kindName(at.$type) === kindName);
		if (node === undefined) throw new Error(`no ${kindName} in ${JSON.stringify(source)}`);
		return node;
	});
	const { build, read } = generated.portableTables!;
	const own = readPortableReadTable(grammar)!;
	const kind = nodes[0]!.$type;
	const at = join(REPO_ROOT, 'packages', grammar);
	const changed = { ...own, entries: { ...own.entries, [kind]: read.entries[kind]! } };
	const { paths } = await portableModuleInputsOf(grammar, join(at, 'src'), join(at, '.smtree'), { read: changed, build }, { natives: join(at, 'src/wrap.ts'), paths: './paths.js', is: './is.js' });
	return nodes.map(await emittedPathReader(paths));
}

describe('a claim outside its kind\'s base path reads where its test holds', () => {
	it('typescript: a variable that holds an arrow function, claimed as declaration.member.field, reads so, and any other variable as the base', async () => {
		expect(await readsOf(typescript, 'typescript', 'variable_declarator_plain', ['const f = () => 1;', 'let g: F = () => 1;', 'const n = 1;', 'let m;'])).toEqual([
			'declaration.member.field',
			'declaration.member.field',
			'declaration.variable',
			'declaration.variable'
		]);
	}, FULL_PIPELINE_TIMEOUT);

	it('go: the address-of form reads as expression.reference, a negation as before', async () => {
		expect(await readsOf(go as unknown as Language, 'go', 'unary_expression', ['package p\nvar a = &x', 'package p\nvar a = -x'])).toEqual([
			'expression.reference',
			'expression.unary.negation'
		]);
	}, FULL_PIPELINE_TIMEOUT);
});
