import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { languageAt } from '../../../engine-loader.ts';
import { grammarPackage } from '../../../grammars.ts';
import { leavesOf, ParseOracle, standsAtSeam } from '../join-seams/oracle.ts';

const sittir = join(grammarPackage('rust').dir, '.sittir');
const { rules } = JSON.parse(readFileSync(join(sittir, 'src/grammar.json'), 'utf8'));
const oracle = new ParseOracle(await languageAt(join(sittir, 'parser.wasm')));
afterAll(() => oracle[Symbol.dispose]());

const RANGES = ['range_expression_bounded', 'range_expression_lower_bounded', 'range_expression_upper_bounded'];
const view = {
	rules,
	tables: { idsByName: new Map(RANGES.map((name, id) => [name, [id]])), visible: Uint8Array.from(RANGES, () => 1) }
} as unknown as Parameters<typeof standsAtSeam>[0];

const seamsAt = (source: string, previous: string, next: string, nth: number, seams: readonly string[]): readonly string[] => {
	using tree = oracle.parse(source);
	expect(tree.root.hasError, source).toBe(false);
	const leaves = leavesOf(tree.root);
	const at = leaves.flatMap((leaf, k) => (leaf.text === previous && leaves[k + 1]?.text === next ? [k] : []))[nth]!;
	return seams.filter((seam) => standsAtSeam(view, seam, leaves[at]!, leaves[at + 1]!));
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

	it('takes a seam of an owner the tree never shows', () => {
		expect(seamsAt('fn f() { a..b; }', 'a', '..', 0, ['_hidden:members.1'])).toEqual(['_hidden:members.1']);
	});
});
