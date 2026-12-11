import { describe, expect, it } from 'vitest';
import { compileGrammar } from '../../compile.ts';
import { grammarPackage } from '../../../grammars.ts';
import { deriveSurface, exportedIrKeyOf } from '../surface.ts';

describe('the surface', () => {
	it('is on the model when compile returns', async () => {
		const { nodeMap } = await compileGrammar({ package: grammarPackage('python') });
		expect(nodeMap.nodes.get('module')!.builderPath).toBeDefined();
		expect(nodeMap.irSurface.exported.has('module')).toBe(true);
	});

	it('keeps an unexported key on the model and hides it from the surface', async () => {
		const { nodeMap } = await compileGrammar({ package: grammarPackage('typescript') });
		const unexported = [...nodeMap.nodes.values()].filter((node) => node.irKey !== undefined && !node.exported);
		expect(unexported.length).toBeGreaterThan(0);
		for (const node of unexported) expect(exportedIrKeyOf(node)).toBeUndefined();
	});

	it('refuses a second write', async () => {
		const compilation = await compileGrammar({ package: grammarPackage('python') });
		expect(() => deriveSurface(compilation)).toThrow(/surface/);
	});
});
