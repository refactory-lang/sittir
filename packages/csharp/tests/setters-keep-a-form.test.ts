import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import csharp from '../src/index.ts';

const engines = await Promise.all(
	(['object', 'arena'] as const)
		.flatMap((nodeStorage) => (['compileTimeOnly', 'runtime'] as const).map((verifyStructure) => ({ nodeStorage, verifyStructure })))
		.map(async (options) => ({ ...options, engine: await sharedEngine(() => createEngine(csharp, { ...options })) }))
);

describe.each(engines)('a C# setter given what its slot already holds ($nodeStorage storage, $verifyStructure)', ({ engine: cs, verifyStructure }) => {
	it.each(['$"hello"', '$@"hello"', '$"""hello"""'])('leaves the string %s as it is', (text) => {
		const string = cs.parse(`class A { string a = ${text}; }\n`).$query().$descendants.ofType(cs.kinds.InterpolatedStringExpression).at(0)!;
		expect(String(string.$with.interpolatedStringContents(...string.interpolatedStringContents()))).toBe(text);
		expect(String(string.$with.interpolatedVerbatimStringContents(...string.interpolatedVerbatimStringContents()))).toBe(text);
		expect(String(string.$with.interpolatedRawStringContents(...string.interpolatedRawStringContents()))).toBe(text);
	});

	it('clears only the slot it names, and the string keeps its form', () => {
		const string = cs.parse('class A { string a = $"hello"; }\n').$query().$descendants.ofType(cs.kinds.InterpolatedStringExpression).at(0)!;
		expect(String(string.$with.interpolatedStringContents())).toBe('$""');
	});

	it.runIf(verifyStructure === 'compileTimeOnly')('takes an empty array as an empty accessor list, and no value as none', () => {
		const indexer = cs.parse('class A { int this[int x] => x; }\n').$query().$descendants.ofType(cs.kinds.IndexerDeclaration).at(0)!;
		expect(String(indexer.$with.accessors([])).replace(/\s+/g, '')).toBe('intthis[intx]{}');
		expect(String(indexer.$with.accessors()).replace(/\s+/g, '')).toBe('intthis[intx]=>x;');
	});

	it.each(['managed', 'unmanaged[Cdecl]'])('leaves the calling convention %s as it is', (text) => {
		const convention = cs.parse(`unsafe class A { delegate* ${text}<int, void> p; }\n`).$query().$descendants.ofType(cs.kinds.CallingConvention).at(0)!;
		expect(String(convention.$with.callingConventionArm(convention.callingConventionArm()))).toBe(text);
	});

	it('puts the managed keyword in the place of a list, and makes a list of the keywords a list holds', () => {
		const convention = cs.parse('unsafe class A { delegate* unmanaged[Cdecl]<int, void> p; }\n').$query().$descendants.ofType(cs.kinds.CallingConvention).at(0)!;
		expect(String(convention.$with.callingConventionArm(cs.kinds.ManagedKeyword))).toBe('managed');
		expect(String(convention.$with.callingConventionArm(cs.kinds.StdcallKeyword))).toBe('unmanaged [ Stdcall ]');
	});
});
