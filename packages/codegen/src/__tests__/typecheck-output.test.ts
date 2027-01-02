import { describe, expect, it } from 'vitest';
import { typeCheckOutput } from '../typecheck.ts';

const running = (script: string) => () => typeCheckOutput(process.execPath, ['-e', script, '--'], import.meta.dirname);

describe('what a type-checker command prints', () => {
	it('is the result of a command that fails with type errors', () => {
		expect(running("console.log('a.ts(1,1): error TS2322: no'); process.exit(2)")()).toContain('error TS2322');
	});

	it('is in the error of a command that fails without one, from both outputs', () => {
		expect(running("console.log('no-command'.replace('-', ' ')); console.error('out-of'.replace('-', ' ')); process.exit(1)")).toThrow(/no command[^]*out of/);
	});
});
