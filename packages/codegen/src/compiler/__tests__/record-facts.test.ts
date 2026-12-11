import { beforeAll, describe, expect, it } from 'vitest';
import { compileGrammar, type Compilation } from '../compile.ts';
import { grammarPackage } from '../../grammars.ts';

describe("the record's facts, on the compiled python model", () => {
	let python: Compilation;
	beforeAll(async () => {
		python = await compileGrammar({ package: grammarPackage('python') });
	}, 120_000);

	it('holds the map facts on the node map', () => {
		expect([...python.nodeMap.layout]).toContain('_newline');
		expect(python.nodeMap.spelledTrivia).toEqual({ reason: "ir.comment is one kind, 'comment'" });
		expect(python.nodeMap.reservedWordsets.global).toContain('def');
	});
});
