import { describe, expect, it } from 'vitest';
import { readVocabulary, textValued, VOCABULARY_DIR } from '@semmetree/codegen/bindings';
import { type PortableBuildTable, takesTextValue } from '@semmetree/model/portable-table';
import { readPortableTable } from '@semmetree/codegen/grammars';

const python = readPortableTable('python')!;
const rust = readPortableTable('rust')!;
const typescript = readPortableTable('typescript')!;

const TABLES: Readonly<Record<string, PortableBuildTable>> = { python, rust, typescript };

describe('a text $value', () => {
	it('is declared at exactly the paths a grammar builds from text alone, and builds no other value there', async () => {
		const vocabulary = await readVocabulary(VOCABULARY_DIR);
		const valueAt = (path: string) => (vocabulary.kinds.get(path)?.text === true ? undefined : vocabulary.kinds.has(path) ? vocabulary.slots(path).get('$value') : undefined);
		for (const [grammar, table] of Object.entries(TABLES)) {
			const paths = Object.entries(table.paths);
			const fromText = paths
				.filter(([path, built]) => built.arms.some((arm) => takesTextValue(table, arm)) && built.arms.every((arm) => arm.slots.length === 0) && (valueAt(path) === undefined || valueAt(path)?.text === true))
				.map(([path]) => path)
				.sort();
			const declared = paths.flatMap(([path]) => (textValued(vocabulary, path) ? [path] : [])).sort();
			expect(declared, grammar).toEqual(fromText);
		}
	});
});
