import { afterAll, describe, expect, it } from 'vitest';
import { FULL_PIPELINE_TIMEOUT } from '@semmetree/model/timeouts';
import { disposeNativeEngines, loadLanguageForGrammar, loadNativeEngine, readNodeOf, readRoot, treeParser, useValidationNodeStorage } from '../../src/validate/common.ts';
import { loadRenderReparseContext, renderReparse, validateReadRenderParse } from '../../src/validate/read-render-parse.ts';
import { RoundtripProfile } from '../../src/validate/roundtrip-profile.ts';

afterAll(async () => {
	await disposeNativeEngines();
	useValidationNodeStorage('object');
});

describe('arena validators read through engine.parse', () => {
	it('give the memory of a parse back when the read is released', async () => {
		useValidationNodeStorage('arena');
		const engine = await loadNativeEngine('python');
		const readNode = await readNodeOf('python');
		const source = 'x = 1\ny = f(x, x)\n'.repeat(40);
		const taken = () => engine.diagnostics.arenaMemory!()!.chunks;
		const parse = (times: number) => {
			for (let i = 0; i < times; i++) {
				using read = readRoot(engine, readNode, source);
				read.root();
			}
		};
		parse(50);
		const settled = taken();
		parse(50);
		expect(taken()).toBeLessThan(settled * 1.5);
	});

	it('dump a candidate whose comments were taken off', async () => {
		useValidationNodeStorage('arena');
		const engine = await loadNativeEngine('python');
		using parser = treeParser(await loadLanguageForGrammar('python'));
		const context = await loadRenderReparseContext('python', parser, (node) => engine.render(node).toString());
		const [statement] = (engine.parse('# c\nx = 1\n') as unknown as { statements(): readonly unknown[] }).statements();
		expect(() => renderReparse(statement as never, 'expression_statement', 'expression_statement', null, false, context, undefined, 'dump')).not.toThrow();
	}, FULL_PIPELINE_TIMEOUT);

	it.each(['object', 'arena'] as const)('count making the root they read as a read, %s storage', async (storage) => {
		await disposeNativeEngines();
		useValidationNodeStorage(storage);
		const profile = new RoundtripProfile();
		const { total } = await validateReadRenderParse('scm', { profile });
		expect(total).toBeGreaterThan(0);
		expect(profile.phases.read.calls).toBeGreaterThan(0);
	}, FULL_PIPELINE_TIMEOUT);
});
