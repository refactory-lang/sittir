import { describe, expect, it } from 'vitest';
import {
	disposeNativeEngines,
	loadNativeRender,
	loadNativeEngine,
	parseRenderOptions,
	useValidationRenderOptions
} from '../src/validate/common.ts';

describe('the render options a validation run renders with', () => {
	it('reads an object of render options, and refuses anything else', () => {
		expect(parseRenderOptions('{"layout":{"width":1}}')).toEqual({ layout: { width: 1 } });
		expect(() => parseRenderOptions('[1]')).toThrow(/render options '\[1\]' are not an object/);
		expect(() => parseRenderOptions('{')).toThrow(/render options '\{' are not JSON/);
	});

	it('reaches every render of the run, and is chosen before the first engine loads', async () => {
		useValidationRenderOptions(parseRenderOptions('{"layout":{"width":12}}'));
		const render = await loadNativeRender('rust');
		const build = (await loadNativeEngine('rust')).build as any;
		const call = build.callExpression({
			function: build.identifier('send'),
			arguments: build.arguments({ elements: [build.identifier('alpha'), build.identifier('beta')] })
		});

		expect(render(call)).toBe('send(\n    alpha,\n    beta,\n)');
		expect(() => useValidationRenderOptions(undefined)).toThrow(/before the first engine loads/);
		await disposeNativeEngines();
	});
});
