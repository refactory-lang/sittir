import { describe, expect, it } from 'vitest';
import { compileGrammar } from '../../../compiler/compile.ts';
import { grammarPackage } from '../../../grammars.ts';
import { emitReadyModel } from '../../../__tests__/helpers/emit-ready-model.ts';
import { deriveSurface, exportedIrKeyOf, irSurfaceOf, surfaceOf } from '../surface.ts';

describe('the surface', () => {
	it('keeps an unexported key on the model and hides it from the surface', async () => {
		const { nodeMap } = await emitReadyModel('typescript');
		const { exported } = irSurfaceOf(nodeMap);
		const unexported = [...nodeMap.nodes.values()].filter((node) => node.irKey !== undefined && !exported.has(node.kind));
		expect(unexported.length).toBeGreaterThan(0);
		for (const node of unexported) expect(exportedIrKeyOf(node, nodeMap)).toBeUndefined();
	});

	it('refuses a read before the surface is written', async () => {
		const { nodeMap } = await compileGrammar({ package: grammarPackage('python') });
		expect(() => surfaceOf(nodeMap.nodes.get('module')!)).toThrow(/surface/);
		expect(() => irSurfaceOf(nodeMap)).toThrow(/surface/);
	});

	it('refuses a second write', async () => {
		const compilation = await compileGrammar({ package: grammarPackage('python') });
		deriveSurface(compilation);
		expect(() => deriveSurface(compilation)).toThrow(/surface/);
	});
});
