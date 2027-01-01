import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import java from '../src/index.ts';

const jv = await sharedEngine(() => createEngine(java));

describe('a keyword member of a mixed enum slot passes through as itself', () => {
	it('keeps the kind id of a keyword beside the annotation branch instead of wrapping it', () => {
		expect(jv.build.modifiers(jv.kinds.PublicKeyword).$render()).toBe('public');
	});

	it('still takes the keyword text and the branch', () => {
		expect(jv.build.modifiers('public', 'static').$render()).toBe('public static');
	});
});
