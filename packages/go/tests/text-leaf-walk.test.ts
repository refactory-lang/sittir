import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import language from '../src/index.ts';

const engines = [
	['object', await sharedEngine(() => createEngine(language, { nodeStorage: 'object' }))],
	['arena', await sharedEngine(() => createEngine(language, { nodeStorage: 'arena' }))]
] as const;

const TERMINATED: [string, string, 'ImportSpecs' | 'FieldDeclarations' | 'InterfaceElems' | 'TypeSpecs', 'ImportSpec' | 'FieldDeclarationNamed' | 'MethodElem' | 'TypeSpec'][] = [
	['an import list', 'package p\n\nimport (\n\t"x"\n)\n', 'ImportSpecs', 'ImportSpec'],
	['a struct', 'package p\n\ntype S struct {\n\ta int\n}\n', 'FieldDeclarations', 'FieldDeclarationNamed'],
	['an interface', 'package p\n\ntype I interface {\n\tM()\n}\n', 'InterfaceElems', 'MethodElem'],
	['a type group', 'package p\n\ntype (\n\tA int\n)\n', 'TypeSpecs', 'TypeSpec']
];

describe.each(engines)('a walk over a list whose last member ends in a newline (%s)', (_, engine) => {
	it.each(TERMINATED)('meets the member of %s, and no token for that newline', (_, source, list, member) => {
		const [held, ...others] = [...engine.parse(source).$query().$descendants.ofType(engine.kinds[list])];
		expect(others).toEqual([]);
		const met = [...engine.query(held!).$descendants].map((node) => (typeof node === 'number' ? node : node.$type));
		expect(met[0]).toBe(engine.kinds[member]);
		expect(met).not.toContain(engine.kinds.SourceFileText);
	});
});

describe('a walk over a list whose last member ends in a newline', () => {
	it.each(TERMINATED)('meets the same nodes in %s in both storages', (_, source) => {
		const [object, arena] = engines.map(([, engine]) => [...engine.parse(source).$query().$descendants].map((node) => (typeof node === 'number' ? node : node.$type)));
		expect(arena).toEqual(object);
	});
});
