import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import language from '../src/index.ts';

const engines = {
	record: await sharedEngine(() => createEngine(language)),
	object: await sharedEngine(() => createEngine(language, { nodeStorage: 'object' }))
};

describe.each(Object.entries(engines))('%s source file', (_, { build, kinds }) => {
	const statements = () => [build.breakStatement(), build.breakStatement()] as const;

	it('holds its package clause apart from its imports, declarations and statements', () => {
		expect(build.sourceFile({ package: build.packageClause({ name: 'main' }), statements: statements() }).$render()).toBe('package main\n\nbreak\nbreak\n');
		expect(build.sourceFile({ statements: statements() }).$render()).toBe('break\nbreak\n');
	});

	it('takes them through its setters', () => {
		const file = build.sourceFile({ statements: statements() });
		expect(file.$with.package(build.packageClause({ name: 'main' })).$render()).toBe('package main\n\nbreak\nbreak\n');
	});

	it('ends its package clause with a semicolon where told to', () => {
		const clause = build.packageClause({ name: 'main', terminator: kinds.Semi });
		expect(build.sourceFile({ package: clause, statements: statements() }).$render().replace(/\s+/g, '')).toBe('packagemain;breakbreak');
	});
});

describe.each(Object.entries(engines))('%s source text', (_, engine) => {
	it('takes one package clause, before everything else', () => {
		const errors = (source: string): number => engine.parse(source).$errors.length;
		for (const source of ['package p', 'package p\n', 'package p; import "a"', 'package p // c\n\nimport "a"\n', '// c\n\npackage p\n\nvar a = 1\n', 'var a = 1\n']) expect([source, errors(source)]).toEqual([source, 0]);
		for (const source of ['import "a"\npackage p\n', 'package p\npackage q\n']) expect([source, errors(source) > 0]).toEqual([source, true]);
	});

	it('keeps one blank line after its package clause, however often it is edited', () => {
		const edited = (source: string): string => {
			const file = engine.parse(source);
			return file.$with.statements(file.statements()!).$render();
		};
		for (const source of ['package p\n\nimport "a"\n\nfunc f() {}\n', '// c\n\npackage p\n\nvar x = 1\n', 'package p\n\n// doc\nfunc f() {}\n', 'package p;\n\nvar x = 1\n', 'package p; var x = 1\n'])
			expect([source, edited(edited(source))]).toEqual([source, edited(source)]);
		expect(edited('package p\n\nvar x = 1\n')).toBe('package p\n\nvar x = 1\n');
	});

	it('gives the semicolon that ends its package clause to the clause', () => {
		for (const source of ['package p;', 'package p;\n\nvar x = 1\n', 'package p; var x = 1\n']) expect(engine.parse(source).package()!.$render()).toBe('package p;');
	});
});
