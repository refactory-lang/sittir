import { afterAll, expect, it, vi } from 'vitest';
import { _fromMap } from '../../python/src/factories/coerce.ts';
import { TSKindId } from '../../python/src/types.ts';
import { validateFrom } from '../src/validate/from.ts';
import { validateTemplateCoverage } from '../src/validate/template-coverage.ts';
import { disposeNativeEngines } from '../src/validate/common.ts';

afterAll(disposeNativeEngines);

it('validates both Python lambda kinds through the one factory of the fold they are merged into', async () => {
	const fold = vi.spyOn(_fromMap, 'lambda_expression');
	const result = await validateFrom('python');
	expect(fold).toHaveBeenCalledWith(expect.objectContaining({ $type: TSKindId.LambdaExpression }));
	fold.mockRestore();
	expect(result.errors).toEqual([]);
	expect(result.total).toBe(182);
	expect(result.pass).toBe(182);
	expect(result.excluded.filter((entry) => entry.kind === 'lambda_expression')).toEqual([]);
}, 120000);

it('checks the Python lambda fold\'s template', () => {
	const result = validateTemplateCoverage('python');
	expect(result.issues).toEqual([]);
	expect(result.total).toBe(154);
	expect(result.pass).toBe(154);
	expect(result.excluded.filter((entry) => entry.entry === 'lambda_expression')).toEqual([]);
});
