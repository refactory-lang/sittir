import { describe, expect, it } from 'vitest';
import { cellFormatOf, createNativeEngine } from '@semmetree/common/engine';
import { getActiveBackend } from '../../rust/src/backend.ts';

const backend = getActiveBackend();
if (backend.name !== 'native') throw new Error(backend.reason);
const addon = { ...(backend.native as object) } as Record<string, unknown>;
const version = addon['RECORD_CODEC_VERSION'] as number;
const without = (...names: string[]) => Object.fromEntries(Object.entries(addon).filter(([name]) => !names.includes(name)));
const started = (native: object, nodeStorage: 'arena' | 'object') =>
	createNativeEngine({ getActiveBackend: () => ({ name: 'native', native }), rebuildWrappers: new Set() } as never, { nodeStorage });

describe('the version of the arena’s words', () => {
	it('starts an arena engine on an addon of its own version', () => {
		expect(cellFormatOf(addon)).toBeDefined();
		expect(started(addon, 'arena').engine).not.toBeNull();
	});

	it.each([
		['a later addon', { ...addon, RECORD_CODEC_VERSION: version + 1 }, `version ${version + 1}`],
		['an earlier addon', { ...addon, RECORD_CODEC_VERSION: version - 1 }, `version ${version - 1}`],
		['an addon that names none', without('RECORD_CODEC_VERSION'), 'version none']
	])('refuses %s in arena storage and names both versions, and starts on it in object storage', (_, native, named) => {
		const { engine, reason } = started(native, 'arena');
		expect(engine).toBeNull();
		expect(reason).toContain(named);
		expect(reason).toContain(`version ${version}:`);
		expect(started(native, 'object').engine).not.toBeNull();
	});

	it('refuses an addon that lacks a constant, by the constant’s name', () => {
		expect(started(without('HELD_DROPPED', 'SIDE_FIELD_AT'), 'arena').reason).toBe('the native addon exports no HELD_DROPPED, SIDE_FIELD_AT, which reading arena records needs');
	});

	it('says that the arena feature is missing only for an addon with none of the constants', () => {
		const bare = Object.fromEntries(Object.entries(addon).filter(([, value]) => typeof value !== 'number'));
		expect(cellFormatOf(bare)).toBeUndefined();
		expect(started(bare, 'arena').reason).toContain('`arena` feature');
	});
});
