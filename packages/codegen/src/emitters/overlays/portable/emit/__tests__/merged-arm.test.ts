import { describe, expect, it } from 'vitest';
import type { PortableBuildArm, PortableBuildTable, PortableSeat, PortableSlotRoute, PortableSlotStep } from '../../../../../../../types/src/portable-build.ts';
import type { PortableEmitInput, PortableEmitSlot } from '../../emit-input.ts';
import { runPinned } from '../../../../../bindings/read.ts';

const seat = (holder: number, key: string, kinds: readonly number[]): PortableSeat => ({ at: [holder, key], kinds });
const word = (holder: number, key: string): PortableSeat => ({ ...seat(holder, key, [1]), leaf: 'identifier', texts: [1] });
const route = (name: string, steps: readonly PortableSlotStep[], seats: readonly PortableSeat[], more: Partial<PortableSlotRoute> = {}): PortableSlotRoute => ({ name, steps, multiple: false, seats, ...more });
const arm = (kind: number, builder: string, slots: readonly PortableSlotRoute[], more: Partial<PortableBuildArm> = {}): PortableBuildArm => ({ kind, builder, when: [], slots, presets: [], flags: {}, ...more });
const exact = (paths: readonly string[], optional = false): PortableEmitSlot => ({ paths, texts: [], unmapped: [], string: false, scalars: [], optional });

const CALL = 10;
const MEMBER = 20;
const table: PortableBuildTable = {
	builders: { call: 'config', 'call.arm': 'config', identifier: 'text' },
	paths: {
		identifier: { root: true, arms: [arm(1, 'identifier', [])] },
		'expression.member': {
			root: true,
			arms: [arm(MEMBER, 'call.arm', [route('object', [{ key: 'object' }], [word(MEMBER, 'object')]), route('property', [{ key: 'property' }], [word(MEMBER, 'property')])], { mounted: { call: 'merge', key: 'content', holder: CALL } })]
		},
		'expression.call.member': {
			root: true,
			arms: [
				arm(CALL, 'call', [
					route('function', [{ key: 'content' }], [seat(CALL, 'content', [MEMBER])]),
					route('typeArguments', [{ key: 'content', builder: 'call.arm', mounted: { call: 'merge', key: 'content' }, kinds: [MEMBER] }, { key: 'typeArguments', optional: true }], [word(MEMBER, 'typeArguments')], { requires: [['function']] })
				])
			]
		}
	}
};
const input: PortableEmitInput<PortableBuildTable> = {
	grammar: 'g',
	map: 'GMap',
	node: 'GNode',
	imports: { vocabulary: '@sittir/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@sittir/common/portable/utils', nodes: '@sittir/common/utils', types: '../types.js' },
	table,
	slots: {
		'expression.call.member': { function: exact(['expression.member']), typeArguments: exact(['identifier'], true) },
		'expression.member': { object: exact(['identifier']), property: exact(['identifier']) }
	},
	viewed: ['expression.call.member', 'expression.member', 'identifier'],
	textPaths: ['identifier'],
	textInputs: [],
	textValues: ['identifier'],
	textKinds: [],
	flags: {},
	facts: {},
	holes: [],
	decided: {}
};

describe('the generated build of an arm whose slot a merge mount fills', () => {
	it('builds a structure in the whole route through the mount, with the routes that reach through it, and a built node in the slot itself', async () => {
		const { text, diagnostics } = await runPinned('portableBuild', input);
		expect(diagnostics.filter((diagnostic) => diagnostic.path === 'expression.call.member')).toEqual([]);
		const builder = text.slice(text.indexOf('const expression_call_member$10 ='), text.indexOf('\nconst ', text.indexOf('const expression_call_member$10 =') + 1));
		expect(builder).toContain("if (!(input.typeArguments === undefined)) throw new Error('expression.call.member: no form of arm 10 takes the slots it states together');");
		expect(builder).toContain('return b.call({ content: ');
		expect(builder).toContain("case 'expression.member':");
		expect(builder).toContain("unroutedIn(function$given, ['object', 'property'])");
		expect(builder).toContain('return b.call.arm({ object: ');
		for (const read of ['expression_member$20$10_object(function$given.object)', 'expression_member$20$10_property(function$given.property)', 'expression_call_member$10_typeArguments(input.typeArguments)'])
			expect(builder).toContain(read);
	});
});
