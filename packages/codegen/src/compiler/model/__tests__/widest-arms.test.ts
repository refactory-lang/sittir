import { describe, expect, it } from 'vitest';
import { widestArms } from '../widest-arms.ts';

describe('widestArms', () => {
	it('merges arms that together admit every config of their keys', () => {
		expect(widestArms([[['body'], []], [['body', 'semi'], ['semi']]])).toEqual([[['body', 'semi'], []]]);
	});

	it('keeps arms whose keys exclude each other', () => {
		const arms = [
			[['left'], ['left']],
			[['right'], ['right']]
		] as const;
		expect(widestArms<string>(arms)).toEqual(arms);
	});

	it('keeps a key needed when no arm admits the config without it', () => {
		const arms = [
			[['name', 'value'], ['name', 'value']],
			[['name'], ['name']]
		] as const;
		expect(widestArms<string>(arms)).toEqual([[['name', 'value'], ['name']]]);
	});

	it('asks about the keys its arms disagree on, not about every filling: thirty optional keys take no longer than three', () => {
		const optional = Array.from({ length: 30 }, (_, i) => `k${i}`);
		expect(widestArms([[optional, []], ...optional.map((key) => [[...optional, 'needed'], [key, 'needed']] as const), [['needed'], ['needed']]])).toEqual([[[...optional, 'needed'], []]]);
	});

	it('drops an arm another arm covers, and one of two equal arms', () => {
		expect(
			widestArms<string>([
				[['a'], ['a']],
				[['a', 'b'], ['a']],
				[['a', 'b'], ['a']]
			])
		).toEqual([[['a', 'b'], ['a']]]);
	});

	it('admits no config the arms refused together', () => {
		const arms = [
			[['a', 'b'], ['a']],
			[['b', 'c'], ['c']]
		] as const;
		expect(widestArms<string>(arms)).toEqual(arms);
	});
});
