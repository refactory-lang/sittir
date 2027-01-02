import { describe, expect, it } from 'vitest';
import type { HoledSeat, PortableBuildArm, PortableSlotRoute } from '@semmetree/model/portable-table';
import { bootstrapDir, isBootstrapped } from '../../../bootstrap/bootstrap.ts';
import { emitThroughPin, projectThroughPin, readArm } from './support.ts';

const [CLASS, CONSTANT, METHOD, EMPTY, PLAIN, LED, LIST, WORD] = [8, 9, 6, 10, 11, 12, 13, 1];

const listOf = (name: string, key: string, kinds: readonly number[], more: Partial<PortableSlotRoute['seats'][number]> = {}): PortableSlotRoute => ({
	name,
	steps: [{ key, optional: true }],
	multiple: true,
	list: true,
	seats: [{ at: [CLASS, key], kinds, many: true, ...more }]
});
const constants = listOf('members', 'constants', [CONSTANT]);
const declarations = listOf('members', 'declarations', [METHOD, EMPTY], { tokens: { ';': EMPTY } });
const [before, after] = [listOf('members', 'before', [CONSTANT]), { ...listOf('members', 'after', [CONSTANT]), split: 'split' }];
const receiver = (key: string, builder: string, kind: number): PortableSlotRoute => ({ name: 'receiver', steps: [{ key: 'parameters', builder }, { key }], multiple: false, list: false, seats: [{ at: [kind, key], kinds: [kind] }] });

const nullary = (kind: number, builder: string) => ({ root: true as const, arms: [{ kind, builder, when: [], slots: [], presets: [], modifiers: {} }] });
const slotOf = (...paths: readonly string[]) => ({ paths, texts: [], unmapped: [], string: false, scalars: [], optional: true, narrowed: [] });

const emitted = (held: readonly string[], arm: Partial<PortableBuildArm>, texts = false, holes: readonly HoledSeat[] = []) =>
	emitThroughPin('src/portable/build.ts', {
		grammar: 'python',
		node: 'PythonNode',
		map: 'PythonMap',
		imports: { vocabulary: '@semmetree/types/vocabulary', builders: '../ir-strict.js', map: './map.js', utils: '@semmetree/common/portable/utils', nodes: '@semmetree/common/utils', types: '../types.js', internal: '../types-internal.js', surface: '@semmetree/types', words: '../refused-words.js' },
		table: {
			builders: { holder: 'config', constant: 'nullary', method: 'nullary', plain: 'nullary', led: 'nullary', plainParameters: 'config', ledParameters: 'config', tail: 'spread', word: 'text' },
			paths: {
				'declaration.type.enum': { root: true, arms: [{ kind: CLASS, builder: 'holder', when: [], slots: [], presets: [], modifiers: {}, ...arm }] },
				'declaration.constant': nullary(CONSTANT, 'constant'),
				'declaration.method': nullary(METHOD, 'method'),
				'expression.plain': nullary(PLAIN, 'plain'),
				'expression.led': nullary(LED, 'led')
			}
		},
		slots: { 'declaration.type.enum': { members: { ...slotOf(...held), string: texts }, receiver: slotOf('expression.plain', 'expression.led'), split: { ...slotOf(), scalars: ['number'] } } },
		viewed: ['declaration.type.enum', 'declaration.constant', 'declaration.method', 'expression.plain', 'expression.led'],
		textPaths: [],
		words: {},
		wordTexts: {},
		textInputs: [],
		textValues: [],
		textKinds: [],
		modifiers: {},
		facts: {},
		holes,
		decided: {},
		narrowings: {}
	});

const projected = (...slots: readonly PortableSlotRoute[]) =>
	projectThroughPin({
		root: CLASS,
		arms: [readArm(CLASS, slots)],
		querySlots: { [CLASS]: [['before', 0, undefined, '_before'], ['after', 1, undefined, '_after']], [LIST]: [['items', 0, undefined, '_items']] }
	});

describe.skipIf(!isBootstrapped(bootstrapDir()))('one list a holder keeps in two places, in the generated portable read', () => {
	it('reads a place that says only whether a fixed text stands there as that text', () => {
		const flagged = { ...after, multiple: false, list: true, split: undefined, seats: [{ at: [CLASS, 'after'] as const, kinds: [EMPTY], tokens: { ';': EMPTY }, presence: true as const }] };
		const { text, diagnostics } = projected(before, flagged);
		expect(diagnostics).toEqual([]);
		expect(text).toMatch(new RegExp(`const members\\d_0 = \\(?(node\\.after\\(\\)|node_after)\\)? === true \\? ${EMPTY} : undefined`));
		expect(text).toContain(`spelledToken(held, ${EMPTY}, ';')`);
	}, 150_000);

	it('reads the second place only beside its count, never alone', () => {
		const deeper = { ...after, steps: [{ key: 'after' }, { key: 'items' }] };
		const { text, diagnostics } = projected(before, deeper);
		expect(diagnostics).toEqual([]);
		expect(text).toContain('members_split_split');
		expect(text.match(/members_at === \d+\s*\?\s*read\(/g)).toEqual(['members_at === 1 ? read(']);
	}, 150_000);
});

describe.skipIf(!isBootstrapped(bootstrapDir()))('one list a holder keeps in two places, in the generated portable build', () => {
	it('is divided by the place that holds only nodes, whichever of the two that is', () => {
		const { text, diagnostics } = emitted(['declaration.constant', 'declaration.method'], { slots: [constants, declarations] });
		expect(diagnostics).toEqual([]);
		expect(text).toContain(
			"const members$divided = { leading: (input.members ?? []).filter((item) => sitsIn(item, ['declaration.constant'], [9])), trailing: (input.members ?? []).filter((item) => !sitsIn(item, ['declaration.constant'], [9])) };"
		);
	}, 150_000);

	it('leaves out the container of a place that gets no item, though that container may stand empty', () => {
		const contained = { ...declarations, multiple: false, steps: [{ key: 'tail', builder: 'tail', optional: true as const }, { key: 'items', optional: true as const }], emptyContainer: true as const };
		const { text, diagnostics } = emitted(['declaration.constant', 'declaration.method'], { slots: [constants, contained] });
		expect(diagnostics).toEqual([]);
		expect(text).toContain("tail: holdsNone('declaration.type.enum.members', members$trailing$first, (members$divided.trailing ?? [])) ? undefined : b.tail(");
	}, 150_000);

	it('takes null for a hole of a list that stands in a container of its own', () => {
		const contained: PortableSlotRoute = { ...declarations, multiple: false, steps: [{ key: 'tail', builder: 'tail', optional: true }, { key: 'items', optional: true }], seats: [{ at: [LIST, 'items'], kinds: [METHOD] }] };
		const holedAt = (holes: readonly HoledSeat[]) => emitted(['declaration.method'], { slots: [contained] }, false, holes);
		const { text, diagnostics } = holedAt([[LIST, 'items']]);
		expect(diagnostics).toEqual([]);
		expect(text).toContain('if (value === null) return null;');
		expect(holedAt([]).text).not.toContain('if (value === null) return null;');
	}, 150_000);

	it('is divided after its first item where the first place holds one, and refuses a first item that is none', () => {
		const first: PortableSlotRoute = { name: 'members', steps: [{ key: 'first' }], multiple: false, list: false, seats: [{ at: [CLASS, 'first'], kinds: [CONSTANT] }] };
		const { text, diagnostics } = emitted(['declaration.constant'], { slots: [first, { ...listOf('members', 'rest', [CONSTANT]), list: false }] });
		expect(diagnostics).toEqual([]);
		expect(text).toContain("leading: holdsNone('declaration.type.enum.members', members$all[0], members$all) ? undefined : members$all[0], trailing: members$all.slice(1)");
	}, 150_000);

	describe('when one of the two holds a single item, a fixed text', () => {
		const names = listOf('members', 'names', [WORD], { leaf: 'word', texts: [WORD], pattern: { source: '^[a-z]+$', flags: 'u' } });
		const ending: PortableSlotRoute = { name: 'members', steps: [{ key: 'ending', optional: true }], multiple: false, list: true, seats: [{ at: [CLASS, 'ending'], kinds: [EMPTY], tokens: { ';': EMPTY } }] };
		const divided = `const members$divided = { leading: (input.members ?? []).filter((item) => !(item === ';' || sitsIn(item, [], [${EMPTY}]))), trailing: (input.members ?? []).filter((item) => (item === ';' || sitsIn(item, [], [${EMPTY}]))) };`;

		it('gives that place the item with its text, or its node, and refuses a second one', () => {
			const { text, diagnostics } = emitted([], { slots: [names, ending] }, true);
			expect(diagnostics).toEqual([]);
			expect(text).toContain(divided);
			expect(text).toMatch(/ending: members\$divided\.trailing\.length === 0 \? undefined : \w+\$8_members\$1\(onlyOf\('declaration\.type\.enum\.members', members\$divided\.trailing\)\)/);
		}, 150_000);

		it('says only whether the item stands there, where the builder takes no more', () => {
			const flagged: PortableSlotRoute = { ...ending, seats: [{ ...ending.seats[0]!, presence: true }] };
			const { text, diagnostics } = emitted([], { slots: [names, flagged] }, true);
			expect(diagnostics).toEqual([]);
			expect(text).toContain(divided);
			expect(text).toContain("ending: onlyOf('declaration.type.enum.members', members$divided.trailing) !== undefined");
		}, 150_000);

		it('divides it in the forms that have both places, and leaves it whole in one that has its own', () => {
			const alone: PortableSlotRoute = { ...ending, steps: [{ key: 'content', builder: 'plainParameters' }, { key: 'ending' }] };
			const led = (route: PortableSlotRoute): PortableSlotRoute => ({ ...route, steps: [{ key: 'content', builder: 'ledParameters' }, ...route.steps] });
			const { text, diagnostics } = emitted([], { slots: [alone, led(names), led(ending)], owners: [[0], [1, 2]] }, true);
			expect(diagnostics).toEqual([]);
			expect(text).toContain(divided);
			expect(text).toMatch(/const members\$only = \w+\$8_members\$only\(input\.members\)/);
			expect(text).toMatch(/b\.ledParameters\(\{ names: holdsNone\('declaration\.type\.enum\.members', members\$leading\$first/);
		}, 150_000);
	});

	it('is divided once for every form of its holder that keeps both places', () => {
		const forms = [receiver('plain', 'plainParameters', PLAIN), receiver('led', 'ledParameters', LED)];
		const { text, diagnostics } = emitted(['declaration.constant'], { slots: [before, after, ...forms], owners: [[0, 1, 2], [0, 1, 3]] });
		expect(diagnostics).toEqual([]);
		expect(text.match(/const members\$divided = dividedAt\('declaration\.type\.enum\.split'/g)).toHaveLength(1);
		expect(text.match(/members\$divided\.trailing/g)!.length).toBeGreaterThan(1);
	}, 150_000);
});
