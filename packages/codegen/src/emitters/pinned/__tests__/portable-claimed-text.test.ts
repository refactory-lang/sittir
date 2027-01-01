import { describe, expect, it } from 'vitest';
import type { PortableSlotRoute } from '@semmetree/model/portable-table';
import { bootstrapDir, isBootstrapped } from '../../../bootstrap/bootstrap.ts';
import { projectThroughPin, readArm } from './support.ts';

const [FILE, TYPE, WORD] = [7, 8, 9];
const PATH = 'type.primitive.string';

const type: PortableSlotRoute = { name: 'type', steps: [{ key: 'type' }], multiple: false, seats: [{ at: [FILE, 'type'], kinds: [TYPE] }] };

describe.skipIf(!isBootstrapped(bootstrapDir()))('an arm whose text its claim fixes', () => {
	it('reads as that text', () => {
		const arm = readArm(TYPE, []);
		const { text, diagnostics } = projectThroughPin({
			root: FILE,
			arms: [readArm(FILE, [type]), { ...arm, path: PATH, arm: { ...arm.arm, presets: [{ steps: [{ key: 'content' }], text: 'str', builder: 'word' }], text: 'str' } }],
			querySlots: { [FILE]: [['type', 0, undefined, '_type']], [TYPE]: [['content', 0, undefined, '_content']] },
			slots: { [FILE]: { type: { number: 0, kinds: [TYPE] } }, [TYPE]: { content: { number: 0, kinds: [WORD] } } }
		});
		expect(diagnostics).toEqual([]);
		const read = text!.slice(text!.indexOf('const type_primitive_string$8 = '));
		expect(read.slice(read.indexOf('=> {'), read.indexOf('\n};') + 3).replace(/\s+/g, ' ').replaceAll('"', "'")).toBe("=> { return 'str'; };");
	}, 150_000);
});
