import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import { SOURCE, Source } from '@sittir/common/utils';
import java from '../src/index.ts';

const jv = await sharedEngine(() => createEngine(java));

describe('a keyword member of a mixed enum slot passes through as itself', () => {
	it('keeps a stored keyword node beside the annotation branch instead of wrapping it', () => {
		const public_ = { $type: jv.kinds.PublicKeyword, $text: 'public', [SOURCE]: Source.Factory } as never;
		expect(jv.build.modifiers(public_).$render()).toBe('public');
	});

	it('still takes the keyword text and the branch', () => {
		expect(jv.build.modifiers('public', 'static').$render()).toBe('public static');
	});
});
