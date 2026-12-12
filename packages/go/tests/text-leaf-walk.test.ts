import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import language from '../src/index.ts';

const engines = [
	['object', await sharedEngine(() => createEngine(language, { nodeStorage: 'object' }))],
	['arena', await sharedEngine(() => createEngine(language, { nodeStorage: 'arena' }))]
] as const;

const TERMINATED: [string, string][] = [
	['an import list', 'package p\n\nimport (\n\t"x"\n)\n'],
	['a struct', 'package p\n\ntype S struct {\n\ta int\n}\n'],
	['an interface', 'package p\n\ntype I interface {\n\tM()\n}\n'],
	['a type group', 'package p\n\ntype (\n\tA int\n)\n']
];

describe.each(engines)('a walk over a list whose last member ends in a newline (%s)', (_, engine) => {
	it.each(TERMINATED)('takes the terminator arm of %s as its one token', (_, source) => {
		const root = engine.parse(source);
		const [arm, ...others] = [...root.$query().$descendants.ofType(engine.kinds.ImportSpecListArm)];
		expect(others).toEqual([]);
		expect([...engine.query(arm!).$descendants]).toEqual([]);
		expect([...root.$query().$descendants.ofType(engine.kinds.SourceFileText)]).toHaveLength(2);
	});
});

describe('a walk over a list whose last member ends in a newline', () => {
	it.each(TERMINATED)('meets the same nodes in %s in both storages', (_, source) => {
		const [object, arena] = engines.map(([, engine]) => [...engine.parse(source).$query().$descendants].map((node) => (typeof node === 'number' ? node : node.$type)));
		expect(arena).toEqual(object);
	});
});
