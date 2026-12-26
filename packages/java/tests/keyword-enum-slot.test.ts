import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import java from '../src/index.ts';

const jv = await sharedEngine(() => createEngine(java));

describe('a keyword member of a mixed enum slot passes through as itself', () => {
	it('keeps a keyword given by its kind beside the annotation branch instead of wrapping it', () => {
		expect(jv.build.modifiers(jv.kinds.PublicKeyword).$render()).toBe('public');
	});

	it('still takes the keyword text and the branch', () => {
		expect(jv.build.modifiers('public', 'static').$render()).toBe('public static');
	});
});
