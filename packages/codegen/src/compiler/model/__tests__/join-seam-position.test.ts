import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { languageAt } from '../../../engine-loader.ts';
import { grammarPackage } from '../../../grammars.ts';
import { leavesOf, ParseOracle, standsAtSeam } from '../join-seams/oracle.ts';

const semmetree = join(grammarPackage('rust').dir, '.smtree');
const { rules } = JSON.parse(readFileSync(join(semmetree, 'src/grammar.json'), 'utf8'));
const oracle = new ParseOracle(await languageAt(join(semmetree, 'parser.wasm')));
afterAll(() => oracle[Symbol.dispose]());

const seamsAt = (source: string, previous: string, next: string, nth: number, seams: readonly string[]): readonly string[] => {
	using tree = oracle.parse(source);
	expect(tree.root.hasError, source).toBe(false);
	const leaves = leavesOf(tree.root);
	const at = leaves.flatMap((leaf, k) => (leaf.text === previous && leaves[k + 1]?.text === next ? [k] : []))[nth]!;
	return seams.filter((seam) => standsAtSeam(rules, seam, leaves[at]!, leaves[at + 1]!));
};
const BOUNDED = ['range_expression_bounded:members.1', 'range_expression_bounded:members.1/members.0', 'range_expression_bounded:members.3'];

describe('standsAtSeam', () => {
	it('tells the operator of a bounded range from the end after it', () => {
		expect(seamsAt('fn f() { a..b; }', 'a', '..', 0, BOUNDED)).toEqual(BOUNDED.slice(0, 2));
		expect(seamsAt('fn f() { a..b; }', '..', 'b', 0, BOUNDED)).toEqual([BOUNDED[2]]);
	});

	it('leaves out two tokens that meet inside a range nested in the owner', () => {
		expect(seamsAt('fn f() { a .. (.. ..); }', '..', '..', 0, BOUNDED)).toEqual([]);
	});

	it('leaves out an owner the text does not have', () => {
		expect(seamsAt('fn f() { return .. ..; }', '..', '..', 0, ['range_expression_lower_bounded:members.1'])).toEqual([]);
	});

	it('leaves out a seam of a hidden rule, whose place no tree shows', () => {
		expect(seamsAt('fn f() { [0; .. .. ..]; }', '..', '..', 0, ['_kw_operator:root'])).toEqual([]);
		expect(seamsAt('fn f() { a..b; }', 'a', '..', 0, ['_kw_operator:root'])).toEqual([]);
	});
});
