import { describe, expect, it } from 'vitest';
import { bootstrapDir, isBootstrapped } from '../../../bootstrap/bootstrap.ts';
import { formatSource } from '../../../format-source.ts';
import type { OptionsEmitInput } from '../../inputs/consts-options.ts';
import { emitThroughPin } from './support.ts';

const written = async (input: OptionsEmitInput): Promise<string> => {
	const { text, diagnostics } = emitThroughPin('src/options.ts', input);
	expect(diagnostics).toEqual([]);
	return formatSource('src/options.ts', text!);
};

const input: OptionsEmitInput = {
	labels: [
		{
			key: 'body',
			body: { members: [{ key: 'after', hint: { alias: 'LayoutKindId' } }, { key: 'gap', hint: { members: [{ key: 'separator', hint: { alias: 'WhitespaceKindId' } }] } }] }
		},
		{
			key: 'statements',
			body: {
				members: [
					{
						key: 'terminator',
						hint: { arms: [{ form: 'kind', member: 'Semi' }, { form: 'blank' }, { form: 'nameless', id: 7 }, { form: 'delimiter', text: 'Delimiter.Trailing' }] }
					}
				]
			}
		}
	],
	indentChars: [' ', '\t'],
	newlineArms: ['\n', '\r\n'],
	width: true
};

describe.skipIf(!isBootstrapped(bootstrapDir()))('the options module through the pinned builders', () => {
	it('imports neither TSKindId nor Delimiter when no label arm uses one, and never, nothing to spell', async () => {
		const text = await written({ labels: [{ key: 'body', body: { members: [{ key: 'after', hint: { alias: 'LayoutKindId' } }] } }], indentChars: [], newlineArms: [], width: false });
		expect(text).toContain("import type { WhitespaceKindId, LayoutKindId } from './types.js';");
		expect(text).not.toContain('Delimiter');
		expect(text).toContain('export type IndentChar = never;');
		expect(text).toContain('export type LineEnding = never;');
		expect(text).toContain('export type Options = DerivedOptions<T.OptionsHintMap, IndentChar, LineEnding> & LabelOptions;');
		expect(await written({ labels: [], indentChars: [], newlineArms: [], width: false })).toMatch(/export interface LabelOptions \{\s*\}/);
	});

	it('writes the aliases, the character unions, the label options and Options', async () => {
		const text = await written(input);
		expect(text).toContain("import type { DerivedOptions } from '@semmetree/types';");
		expect(text).toContain("import { Delimiter } from '@semmetree/common/utils';");
		expect(text).toContain("import type { TSKindId, WhitespaceKindId, LayoutKindId } from './types.js';");
		expect(text).toContain("import type * as T from './types.js';");
		expect(text).toContain('export type { WhitespaceKindId, LayoutKindId };');
		expect(text).toContain("export type IndentChar = ' ' | '\\t';");
		expect(text).toContain("export type LineEnding = '\\n' | '\\r\\n';");
		expect(text).toContain('/// The virtual kinds the grammar declares beside its node kinds, by the sites bound to them.');
		expect(text).toMatch(/readonly after\?: LayoutKindId;\s*readonly gap\?: \{\s*readonly separator\?: WhitespaceKindId;?\s*\};?/);
		expect(text).toContain('readonly terminator?: TSKindId.Semi | null | 7 | Delimiter.Trailing;');
		expect(text).toContain('export type Options = DerivedOptions<T.OptionsHintMap, IndentChar, LineEnding, true> & LabelOptions;');
	});
});
