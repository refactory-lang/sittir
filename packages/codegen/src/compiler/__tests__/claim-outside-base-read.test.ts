import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createEngine } from '@sittir/common';
import { classifierOf } from '@sittir/common/portable';
import type { PortableReadEntry, PortableRows } from '@sittir/types';
import { FULL_PIPELINE_TIMEOUT } from '@sittir/model/timeouts';
import { bindingsPath } from '../../bindings/facts.ts';
import { generate } from '../../generate.ts';
import go from '../../../../go/src/index.ts';
import { rows as goRows } from '../../../../go/src/portable/index.ts';
import typescript from '../../../../typescript/src/index.ts';
import { rows as typescriptRows } from '../../../../typescript/src/portable/index.ts';

const NAMES_ON_STATEMENT = '(import_statement module_specifier: (import_statement_clause_from)) @declaration.import.clause';

vi.mock('../../bindings/input.ts', async (importOriginal) => {
	const actual = await importOriginal<typeof import('../../bindings/input.ts')>();
	return {
		...actual,
		grammarInput: async (...[grammar, raw, record, scmPath, vocabulary]: Parameters<typeof actual.grammarInput>) => {
			if (grammar !== 'typescript') return actual.grammarInput(grammar, raw, record, scmPath, vocabulary);
			const claimed = join(mkdtempSync(join(tmpdir(), 'sittir-outside-base-')), 'bindings.scm');
			writeFileSync(claimed, `${readFileSync(scmPath ?? bindingsPath(grammar), 'utf8')}\n${NAMES_ON_STATEMENT}\n`);
			return actual.grammarInput(grammar, raw, record, claimed, vocabulary);
		}
	};
});

type Node = { readonly $type: number };
type Language = typeof typescript;

const generatedRows = (surface: string, kind: string): readonly PortableReadEntry[] => {
	const line = surface.split('\n').find((at) => at.trimStart().startsWith(`[TSKindId.${kind}]: [`));
	if (line === undefined) throw new Error(`no read entries for ${kind}`);
	const list = line.slice(line.indexOf(']: ') + 3).replace(/,\s*$/, '');
	return new Function(`return ${list}`)() as readonly PortableReadEntry[];
};

async function readsOf(language: Language, rows: PortableRows, grammar: string, kind: string, kindName: string, sources: readonly string[]): Promise<readonly (string | undefined)[]> {
	const generated = await generate({ grammar, outputDir: join(mkdtempSync(join(tmpdir(), 'sittir-outside-base-out-')), 'src') });
	const entries = generatedRows(generated.portable ?? '', kind);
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
	return sources.map((source) => {
		const node = nodesOf(source).find((at) => engine.trivia.kindName(at.$type) === kindName);
		if (node === undefined) throw new Error(`no ${kindName} in ${JSON.stringify(source)}`);
		const read = classifierOf({ ...rows, table: { ...rows.table, entries: { ...rows.table.entries, [node.$type]: entries } } });
		return read(node as never);
	});
}

describe('a claim outside its kind\'s base path reads where its test holds', () => {
	it('typescript: the form that imports names, claimed on import_statement as declaration.import.clause, reads so, and an import of a module alone as the base', async () => {
		expect(await readsOf(typescript, typescriptRows, 'typescript', 'ImportStatement', 'import_statement', ["import x from 'm';", "import { y } from 'm';", "import 'm';"])).toEqual([
			'declaration.import.clause',
			'declaration.import.clause',
			'statement.import'
		]);
	}, FULL_PIPELINE_TIMEOUT);

	it('go: the address-of form reads as expression.reference, a negation as before', async () => {
		expect(await readsOf(go as unknown as Language, goRows, 'go', 'UnaryExpression', 'unary_expression', ['package p\nvar a = &x', 'package p\nvar a = -x'])).toEqual([
			'expression.reference',
			'expression.unary.negation'
		]);
	}, FULL_PIPELINE_TIMEOUT);
});
