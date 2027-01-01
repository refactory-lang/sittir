// Every corpus source, read by the portable surface and printed as a literal of
// the grammar map's file type, for the compiler to judge. The literal is fresh,
// so a member or a path the type doesn't state is refused as well as a wrong one,
// and a node the read keeps has the type of its kind.
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { REPO_ROOT } from '@semmetree/codegen/grammars';
import { probeDiagnostics } from '../../../codegen/src/typecheck.ts';
import { loadCorpusEntries } from '../../src/validate/common.ts';
import python from '../../../python/src/index.ts';
import rust from '../../../rust/src/index.ts';
import typescript from '../../../typescript/src/index.ts';

type Node = { readonly $type: number };
type Source = readonly [name: string, literal: string];

const isNode = (value: object): value is Node => '$type' in value;

function literalOf(value: unknown, broken: ReadonlySet<unknown>): string {
	if (typeof value === 'bigint') return `${value}n`;
	if (typeof value !== 'object' || value === null) return JSON.stringify(value);
	if (Array.isArray(value)) return `[${value.map((item) => literalOf(item, broken)).join(', ')}]`;
	if (isNode(value)) return broken.has(value) ? 'BROKEN' : `NODES[${value.$type}]`;
	return `{ ${Object.entries(value)
		.flatMap(([key, held]) => (held === undefined ? [] : [`${JSON.stringify(key)}: ${literalOf(held, broken)}`]))
		.join(', ')} }`;
}

function misfits(grammar: string, map: string, reads: readonly Source[]): readonly string[] {
	const at = (path: string): string => join(REPO_ROOT, 'packages', grammar, path);
	const head = [
		"import type * as V from '@semmetree/types/vocabulary';",
		`import type { ${map} as Map } from '${at('src/portable/map.ts')}';`,
		`import type { ParsedByKindId } from '${at('src/types.ts')}';`,
		"type File = V.Read<Map, 'file'>;",
		'declare const BROKEN: never;',
		'declare const NODES: ParsedByKindId;'
	];
	const text = [...head, ...reads.map(([, literal], index) => `export const read${index}: File = ${literal};`)].join('\n');
	return probeDiagnostics({ extends: at('tsconfig.json'), sources: { 'reads.ts': text } }, REPO_ROOT).map(({ head: heading, line, message }) => {
		const read = reads[(line ?? 0) - head.length - 1];
		if (read === undefined) throw new Error(`the reads do not compile: ${heading}`);
		return `${read[0]}: ${message}`;
	});
}

const NOT_IN_CORPUS: Readonly<Record<string, readonly string[]>> = {
	rust: ['pub static X: i32 = 1;\n', 'pub(crate) static mut Y: u8 = 0;\n'],
	typescript: ['#p in o;\n', 'enum E { #a = 1 }\n']
};

const readsOf = (grammar: string, project: (source: string, carried: (node: Node, reason: string) => void) => unknown): { readonly reads: readonly Source[]; readonly unread: readonly string[] } => {
	const reads: Source[] = [];
	const unread: string[] = [];
	for (const { name, source } of [...loadCorpusEntries(grammar), ...(NOT_IN_CORPUS[grammar] ?? []).map((source) => ({ name: source.trim(), source }))]) {
		const broken = new Set<unknown>();
		const read = project(source, (node, reason) => void (reason === 'error' && broken.add(node)));
		if (typeof read === 'object' && read !== null && isNode(read)) unread.push(name);
		else reads.push([name, literalOf(read, broken)]);
	}
	return { reads, unread };
};

describe('a portable read fits the type its grammar map gives it', () => {
	it('python', async () => {
		using strict = await createEngine(python, { api: 'strict' });
		using engine = await createEngine(python, { api: 'portable' });
		const { reads, unread } = readsOf('python', (source, carried) => engine.project(strict.parse(source), (node, { reason }) => carried(node, reason)));
		expect(unread).toEqual(['Async / await used as identifiers']);
		expect(misfits('python', 'PythonMap', reads)).toEqual([]);
	}, 300_000);

	it('rust', async () => {
		using strict = await createEngine(rust, { api: 'strict' });
		using engine = await createEngine(rust, { api: 'portable' });
		const { reads, unread } = readsOf('rust', (source, carried) => engine.project(strict.parse(source), (node, { reason }) => carried(node, reason)));
		expect(unread).toEqual(['Async Block', 'Gen Block', 'Trait impl signature']);
		expect(misfits('rust', 'RustMap', reads)).toEqual([]);
	}, 300_000);

	it('typescript', async () => {
		using strict = await createEngine(typescript, { api: 'strict' });
		using engine = await createEngine(typescript, { api: 'portable' });
		const { reads, unread } = readsOf('typescript', (source, carried) => engine.project(strict.parse(source), (node, { reason }) => carried(node, reason)));
		expect(unread).toEqual(['Existential types', 'Non-null assertion operator']);
		expect(misfits('typescript', 'TypeScriptMap', reads)).toEqual([]);
	}, 300_000);
});
