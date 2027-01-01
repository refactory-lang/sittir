import { describe, expect, it } from 'vitest';
import { grammarInput, resolveRoutes, type GrammarInput } from '@semmetree/codegen/bindings';
import { compileGrammarOf, evaluateGrammar, invoke } from '../../src/codegen-surface.ts';
import { loadInputs } from '../../src/inventory/index.ts';

const slotNames = (input: GrammarInput, kind: string): string[] =>
	(resolveRoutes(input).slots.get(kind) ?? []).map((m) => m.name).sort();

describe('the unbound base grammar\'s model', () => {
	it('gives each claimed kind the slots the bound model gives it, uncaptured grammar slots included', async () => {
		const [bound] = await loadInputs(['python']);
		const base = await evaluateGrammar('python', { unbound: true });
		const { nodeMap, generatedIdTables } = await compileGrammarOf('python', { unbound: true });
		const unbound = await grammarInput('python', base, await invoke('nodeModel', 'buildNodeModel', nodeMap, generatedIdTables));
		expect(unbound).toBeDefined();
		for (const kind of ['assignment_untyped', 'assignment_typed']) expect(slotNames(unbound!, kind)).toEqual(slotNames(bound!, kind));
		expect(slotNames(unbound!, 'assignment_typed')).toContain('type');
		expect(slotNames(unbound!, 'assignment_untyped')).not.toContain('type');
	}, 300_000);

	it("compiles where a witness is judged by our parser, which the package's built one does", async () => {
		const { nodeMap } = await compileGrammarOf('go', { unbound: true });
		expect(nodeMap.unbound).toBe(true);
	}, 300_000);
});
