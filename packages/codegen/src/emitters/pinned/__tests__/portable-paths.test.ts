import { beforeAll, describe, expect, it } from 'vitest';
import type { PortableCondition, PortableReadTable } from '@semmetree/model/portable-read-table';
import type { SlotTable } from '@semmetree/model/slot-rows';
import { bootstrapDir, isBootstrapped } from '../../../bootstrap/bootstrap.ts';
import { idPathOf } from '../../overlays/portable/id-paths.ts';
import { pathReader, type PathReader } from './support.ts';

const FUNCTION = 1;
const DECORATED = 2;
const DECORATOR = 3;
const IDENTIFIER = 4;
const BOOLEAN = 5;
const BLOCK = 6;
const CLASS = 7;
const BINARY = 8;
const PLUS = 9;
const TRUE = 10;
const FALSE = 11;
const FIELD = 12;

const SLOTS: SlotTable = {
	[FUNCTION]: [['name', 0, undefined, '_name']],
	[DECORATED]: [
		['decorators', 0, undefined, '_decorator'],
		['definition', 1, undefined, '_definition']
	],
	[DECORATOR]: [['expression', 0, undefined, '_expression']],
	[BINARY]: [['operator', 1, undefined, '_operator']],
	[FIELD]: [['accessor', 0, 'accessor', '_accessor']]
};

const subject = (kind: number, row: number) => ({ slots: { [kind]: SLOTS[kind]![row]![1] } });

const TABLE: Pick<PortableReadTable, 'entries' | 'fixedText'> = {
	fixedText: { [PLUS]: '+', [TRUE]: 'true', [FALSE]: 'false' },
	entries: {
		[FUNCTION]: [
			{
				path: 'declaration.member.method.static',
				within: [DECORATED],
				test: [
					{ up: 1, via: [subject(DECORATED, 0)], plan: { op: 'eq', text: 'staticmethod', ...subject(DECORATOR, 0) } }
				]
			},
			{
				path: 'declaration.member.constructor',
				within: [],
				test: [{ up: 0, via: [], plan: { op: 'eq', text: '__init__', ...subject(FUNCTION, 0) } }]
			},
			{ path: 'declaration.member.method', within: [BLOCK, CLASS], test: [] },
			{ path: 'declaration.function', within: [], test: [] }
		],
		[BOOLEAN]: [
			{
				path: 'literal.boolean.true',
				within: [],
				test: [{ up: 0, via: [], plan: { op: 'eq', text: 'true', self: true } }]
			},
			{ path: 'literal.boolean', within: [], test: [] }
		],
		[IDENTIFIER]: [{ path: 'expression.call', within: [], test: [] }],
		[TRUE]: [{ path: 'literal.keyword.true', within: [], test: [] }],
		[FALSE]: [
			{
				path: 'literal.keyword',
				within: [],
				test: [{ up: 0, via: [], plan: { op: 'eq', text: 'false', self: true } }]
			}
		],
		[BINARY]: [
			{
				path: 'expression.add',
				within: [],
				test: [{ up: 0, via: [], plan: { op: 'eq', text: '+', ...subject(BINARY, 0) } }]
			}
		],
		[FIELD]: [
			{
				path: 'declaration.member.property',
				within: [],
				test: [{ up: 0, via: [], plan: { op: 'present', ...subject(FIELD, 0) } }]
			}
		]
	}
};

const leaf = ($type: number, $text: string) => ({ $type, $text });
const holding = ($type: number, slots: Readonly<Record<string, unknown>>) => ({ $type, ...Object.fromEntries(Object.entries(slots).map(([accessor, held]) => [accessor, () => held])) });
const fn = (name: string) => holding(FUNCTION, { name: leaf(IDENTIFIER, name) });

describe.skipIf(!isBootstrapped(bootstrapDir()))('the path functions', () => {
	let read: PathReader;
	beforeAll(async () => void (read = await pathReader(TABLE, SLOTS)));

	it("reads a node as its kind's first entry whose conditions all hold", () => {
		expect(read(fn('__init__'))).toBe('declaration.member.constructor');
		expect(read(fn('f'))).toBe('declaration.function');
	});

	it('skips an entry that depends on where the node sits, so it reads as the next entry', () => {
		expect(read(fn('m'))).toBe('declaration.function');
	});

	it("compares the node's own text", () => {
		expect(read(leaf(BOOLEAN, 'true'))).toBe('literal.boolean.true');
		expect(read(leaf(BOOLEAN, 'false'))).toBe('literal.boolean');
	});

	it("reads a slot holding a fixed literal's kind id as the literal's text", () => {
		expect(read(holding(BINARY, { operator: PLUS }))).toBe('expression.add');
		expect(read(holding(BINARY, { operator: 99 }))).toBeUndefined();
	});

	it('reads a boolean slot holding true as its keyword present, and false as absent', () => {
		expect(read(holding(FIELD, { accessor: true }))).toBe('declaration.member.property');
		expect(read(holding(FIELD, { accessor: false }))).toBeUndefined();
	});

	it('reads a kind no entry reads as nothing', () => {
		expect(read({ $type: 99 })).toBeUndefined();
	});

	it('reads a bare kind id by its own text', () => {
		expect([TRUE, FALSE, PLUS].map((kind) => idPathOf(TABLE, kind))).toEqual(['literal.keyword.true', 'literal.keyword', undefined]);
	});
});

describe.skipIf(!isBootstrapped(bootstrapDir()))('the path functions over a slot that must hold nothing', () => {
	const [HOLDER, FLAGGED, PLAIN, OWNER] = [30, 31, 32, 33];
	const SLOTS: SlotTable = {
		[HOLDER]: [['items', 0, undefined, '_items']],
		[FLAGGED]: [['flag', 0, 'flag', '_flag']],
		[PLAIN]: [['name', 0, undefined, '_name']],
		[OWNER]: [['value', 0, undefined, '_value']]
	};
	const absent = { op: 'absent', slots: { [FLAGGED]: 0 } } as const;
	const ITEMS = { slots: { [HOLDER]: 0 } };
	const entry = (path: string, via: readonly (typeof ITEMS)[], plan: PortableCondition['plan']) => ({ path, within: [], test: [{ up: 0, via, plan }] });
	const entries = {
		[FLAGGED]: [entry('expression.bare', [], absent)],
		[OWNER]: [entry('expression.bare', [], { op: 'absent', slots: { [OWNER]: 0 } })],
		[PLAIN]: [entry('expression.bare', [], absent), entry('expression.other', [], { op: 'not', of: absent })],
		[HOLDER]: [entry('expression.child', [], { op: 'child', ...ITEMS, anchor: 'first', of: absent }), entry('expression.reached', [ITEMS], absent)]
	};
	const flagged = (flag: boolean) => holding(FLAGGED, { flag });
	const plain = holding(PLAIN, { name: leaf(IDENTIFIER, 'x') });
	let read: PathReader;
	beforeAll(async () => void (read = await pathReader({ entries, fixedText: {} }, SLOTS)));

	it('holds on a node that has the slot, and not on one of another kind, where its negation holds', () => {
		expect([read(flagged(false)), read(flagged(true)), read(plain)]).toEqual(['expression.bare', undefined, 'expression.other']);
	});

	it('does not hold on a slot whose value has no text to read', () => {
		expect([read(holding(OWNER, { value: { $type: IDENTIFIER } })), read(holding(OWNER, { value: undefined }))]).toEqual([undefined, 'expression.bare']);
	});

	it('holds through a step on a node of the kind that has the slot alone', () => {
		const items = (...held: readonly unknown[]) => read(holding(HOLDER, { items: held }));
		expect([items(flagged(false)), items(flagged(true)), items(plain), items()]).toEqual(['expression.child', undefined, undefined, undefined]);
		expect([items(plain, flagged(false)), items(flagged(true), plain)]).toEqual(['expression.reached', undefined]);
	});
});

describe.skipIf(!isBootstrapped(bootstrapDir()))('the path functions over a slot that must hold at least none', () => {
	const [HOLDER, LISTED, PLAIN, BARE] = [30, 31, 32, 33];
	const SLOTS: SlotTable = {
		[HOLDER]: [['items', 0, undefined, '_items']],
		[LISTED]: [['values', 0, undefined, '_values']],
		[PLAIN]: [['name', 0, undefined, '_name']]
	};
	const none = { op: 'count', min: 0, slots: { [LISTED]: 0 } } as const;
	const ITEMS = { slots: { [HOLDER]: 0 } };
	const entry = (path: string, via: readonly (typeof ITEMS)[], plan: PortableCondition['plan']) => ({ path, within: [], test: [{ up: 0, via, plan }] });
	const entries = {
		[LISTED]: [entry('expression.counted', [], none)],
		[PLAIN]: [entry('expression.counted', [], none), entry('expression.other', [], { op: 'not', of: none })],
		[HOLDER]: [entry('expression.child', [], { op: 'child', ...ITEMS, anchor: 'first', of: none }), entry('expression.reached', [ITEMS], none)]
	};
	const listed = (...values: readonly unknown[]) => holding(LISTED, { values });
	const plain = holding(PLAIN, { name: leaf(IDENTIFIER, 'x') });
	let read: PathReader;
	beforeAll(async () => void (read = await pathReader({ entries, fixedText: {} }, SLOTS)));

	it('holds on a node that has the slot, whatever it holds, and not on one of another kind, where its negation holds', () => {
		expect([read(listed()), read(listed(leaf(IDENTIFIER, 'a'))), read(plain)]).toEqual(['expression.counted', 'expression.counted', 'expression.other']);
	});

	it('holds through a step on a node of the kind that has the slot alone, and on no bare kind id', () => {
		const items = (...held: readonly unknown[]) => read(holding(HOLDER, { items: held }));
		expect([items(listed()), items(plain), items(BARE), items()]).toEqual(['expression.child', undefined, undefined, undefined]);
		expect([items(plain, listed()), items(BARE, plain)]).toEqual(['expression.reached', undefined]);
	});
});

describe.skipIf(!isBootstrapped(bootstrapDir()))('the path functions through a list', () => {
	const METHOD = 20;
	const PARAMS = 21;
	const PARAM = 22;
	const SELF = 23;
	const PLAIN = 24;
	const ITEMS = { slots: { [PARAMS]: 0 } };
	const ELEMENT = { slots: { [PARAM]: 0 } };
	const SLOTS: SlotTable = {
		[METHOD]: [['params', 0, undefined, '_params']],
		[PARAMS]: [['items', 0, undefined, '_items']],
		[PARAM]: [['element', 0, undefined, '_element']]
	};
	const PARAMS_STEP = { slots: { [METHOD]: 0 } };
	const TABLE: Pick<PortableReadTable, 'entries' | 'fixedText'> = {
		fixedText: {},
		entries: {
			[METHOD]: [
				{
					path: 'method.only',
					within: [],
					test: [
						{
							up: 0,
							via: [PARAMS_STEP, { ...ITEMS, anchor: 'only' }],
							plan: { op: 'is', types: [PLAIN], ...ELEMENT }
						}
					]
				},
				{
					path: 'method.last',
					within: [],
					test: [
						{ up: 0, via: [PARAMS_STEP, { ...ITEMS, anchor: 'last' }], plan: { op: 'is', types: [SELF], ...ELEMENT } }
					]
				},
				{
					path: 'method.first',
					within: [],
					test: [
						{
							up: 0,
							via: [PARAMS_STEP, { ...ITEMS, anchor: 'first' }],
							plan: { op: 'is', types: [SELF], ...ELEMENT }
						}
					]
				},
				{
					path: 'method.static',
					within: [],
					test: [
						{ up: 0, via: [PARAMS_STEP, ITEMS], plan: { op: 'not', of: { op: 'is', types: [SELF], ...ELEMENT } } }
					]
				},
				{ path: 'method', within: [], test: [] }
			]
		}
	};
	let read: PathReader;
	beforeAll(async () => void (read = await pathReader(TABLE, SLOTS)));
	const method = (...elements: number[]) => holding(METHOD, { params: holding(PARAMS, { items: elements.map((type) => holding(PARAM, { element: { $type: type } })) }) });


	it('reads an anchored step as only the first, or only the last, node of its slot', () => {
		expect(read(method(SELF, PLAIN))).toBe('method.first');
		expect(read(method(PLAIN, SELF))).toBe('method.last');
	});

	it('reads a step anchored as only when its slot holds exactly one node', () => {
		expect(read(method(PLAIN))).toBe('method.only');
		expect(read(method(PLAIN, PLAIN))).not.toBe('method.only');
	});

	it('tests a negated plan against every node the steps reach, so it holds only when none matches', () => {
		expect(read(method(PLAIN, PLAIN))).toBe('method.static');
		expect(read(method())).toBe('method.static');
		expect(read(method(PLAIN, SELF, PLAIN))).toBe('method');
	});

	it('reads a bare kind id past every entry that reads a slot, since an id shows none, so a negated slot test does not hold', () => {
		expect(idPathOf(TABLE, METHOD)).toBe('method');
	});
});

describe.skipIf(!isBootstrapped(bootstrapDir()))("the path functions of a claim that an item of the node's own list states", () => {
	const [METHOD, MARK, PARAMS] = [30, 31, 32];
	const SLOTS: SlotTable = {
		[METHOD]: [
			['marks', 0, undefined, '_marks'],
			['params', 1, undefined, '_params']
		],
		[MARK]: [['name', 0, undefined, '_name']],
		[PARAMS]: [['items', 0, undefined, '_items']]
	};
	const marked: PortableCondition = { up: 0, via: [], plan: { op: 'child', slots: { [METHOD]: 0 }, of: { op: 'eq', text: 'static', slots: { [MARK]: 0 } } } };
	const oneParameter: PortableCondition = { up: 0, via: [{ slots: { [METHOD]: 1 } }], plan: { op: 'is', types: [IDENTIFIER], slots: { [PARAMS]: 0 } } };
	let read: PathReader;
	let walked = 0;
	beforeAll(async () => void (read = await pathReader({ fixedText: {}, entries: { [METHOD]: [{ path: 'method.static', within: [], test: [marked, oneParameter] }, { path: 'method', within: [], test: [] }] } }, SLOTS)));
	const method = (...marks: readonly string[]) => {
		const params = { $type: PARAMS, items: () => (walked++, [leaf(IDENTIFIER, 'a')]) };
		return holding(METHOD, { marks: marks.map((name) => holding(MARK, { name: leaf(IDENTIFIER, name) })), params });
	};

	it('look at that list first, and at the other slots only where an item of it fits', () => {
		walked = 0;
		expect([read(method()), read(method('other')), walked]).toEqual(['method', 'method', 0]);
		expect([read(method('other', 'static')), walked]).toEqual(['method.static', 1]);
	});
});

describe.skipIf(!isBootstrapped(bootstrapDir()))('the path functions of refinements', () => {
	const METHOD = 13;
	const VISIBILITY = 14;
	let read: PathReader;
	beforeAll(async () => {
		read = await pathReader(
			{
				fixedText: {},
				entries: {
					[METHOD]: [
						{ path: 'declaration.member.constructor', within: [], test: [{ up: 0, via: [], plan: { op: 'eq', text: 'new', slots: { [METHOD]: 0 } } }] },
						{ path: 'declaration.member.method', within: [], test: [{ up: 0, via: [], plan: { op: 'present', slots: { [METHOD]: 0 } } }] },
						{ path: 'declaration.member.method.public', within: [], test: [{ up: 0, via: [], plan: { op: 'present', slots: { [METHOD]: 1 } } }], refines: ['declaration.member.method'] },
						{ path: 'declaration.member.method', within: [], test: [] }
					]
				}
			},
			{
				[METHOD]: [
					['name', 0, undefined, '_name'],
					['visibility', 1, undefined, '_visibility']
				]
			}
		);
	});
	const method = (name: string, visibility?: string) => holding(METHOD, { name: leaf(IDENTIFIER, name), visibility: visibility === undefined ? undefined : leaf(VISIBILITY, visibility) });


	it('reads a node as a refinement that holds, over an earlier entry it refines', () => {
		expect(read(method('m', 'pub'))).toBe('declaration.member.method.public');
		expect(read(method('m'))).toBe('declaration.member.method');
	});

	it('keeps the first entry that holds among paths that do not refine each other', () => {
		expect(read(method('new', 'pub'))).toBe('declaration.member.constructor');
	});
});
