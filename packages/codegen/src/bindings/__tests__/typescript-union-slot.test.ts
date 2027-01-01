import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { grammarPackage, nodeModelPath } from '../../grammars.ts';
import { PORTABLE_NODE_MODEL_FILE } from '@semmetree/model/grammars';

const dir = grammarPackage('typescript').dir;
const read = (...parts: string[]): string => readFileSync(join(dir, ...parts), 'utf8');

type SlotRecord = { readonly name: string; readonly route: string; readonly slot?: string; readonly except?: readonly string[]; readonly path?: unknown };
const slots = (): readonly SlotRecord[] => {
	const model = JSON.parse(readFileSync(nodeModelPath('typescript', PORTABLE_NODE_MODEL_FILE), 'utf8')) as { kinds: Record<string, { slots?: readonly SlotRecord[] }> };
	return model.kinds.import_clause?.slots ?? [];
};

describe('the TypeScript import clause, a union slot', () => {
	it('has no patch entry for the rule', () => {
		expect(read('grammar.bindings.ts').match(/import_clause:.*/g)).toEqual(["import_clause: 'clause_import_declaration',"]);
	});

	it('has no specifiers field in the generated rule', () => {
		const grammar = JSON.parse(read('.smtree', 'src', 'grammar.json')) as { rules: Record<string, unknown> };
		expect(JSON.stringify(grammar.rules.import_clause)).not.toContain('"type":"FIELD"');
	});

	it('reports no union-slot-routed diagnostic', () => {
		expect(read('.smtree', 'grammar-diagnostics.json')).not.toContain('union-slot-routed');
	});

	it('routes the specifiers to the content grammar slot, except the default import', () => {
		expect(slots().find((m) => m.name === 'specifiers' && m.route === 'slot')).toEqual({
			name: 'specifiers',
			route: 'slot',
			slot: 'content',
			except: ['import_clause_default_import'],
			path: [{ owner: 'import_clause', slot: 'content' }]
		});
	});

	it('routes the nested specifiers through the default import', () => {
		expect(slots().find((m) => m.name === 'specifiers' && m.route === 'nested')).toMatchObject({
			route: 'nested',
			via: [{ kind: 'import_clause_group' }, { kind: 'import_clause_default_import' }],
			parent: 'import_clause_group',
			slot: 'content',
			path: [
				{ owner: 'import_clause', slot: 'content' },
				{ owner: 'import_clause_default_import', slot: 'import_clause_group' },
				{ owner: 'import_clause_group', slot: 'content' }
			]
		});
	});
});
