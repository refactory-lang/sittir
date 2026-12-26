import { afterAll, expect, it } from 'vitest';
import { validateFrom } from '../src/validate/from.ts';
import { validateTemplateCoverage } from '../src/validate/template-coverage.ts';
import { disposeNativeEngines, loadCoercers } from '../src/validate/common.ts';

afterAll(disposeNativeEngines);

it('validates both Python lambda kinds through the one factory of the fold they are merged into', async () => {
	const result = await validateFrom('python');
	expect(result.casesByKind.lambda_expression).toBeGreaterThan(0);
	const coercers = await loadCoercers('python');
	expect(Object.keys(coercers).filter((kind) => kind.startsWith('lambda'))).toEqual(['lambda_expression', 'lambda_parameters']);
	expect(result.errors).toEqual([]);
	expect(result.total).toBe(184);
	expect(result.pass).toBe(184);
	expect(result.excluded.filter((entry) => entry.kind === 'lambda_expression')).toEqual([]);
}, 120000);

it('checks the Python lambda fold\'s template', () => {
	const result = validateTemplateCoverage('python');
	expect(result.issues).toEqual([]);
	expect(result.total).toBe(158);
	expect(result.pass).toBe(158);
	expect(result.excluded.filter((entry) => entry.entry === 'lambda_expression')).toEqual([]);
});
