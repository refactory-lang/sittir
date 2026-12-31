import { describe, expect, it } from 'vitest';
import type { KindMembership, StructureTable } from '@sittir/types';
import { holdTreeOn, mintTreeToken } from '../src/tree-token.ts';
import { checkInput, verifyStructure } from '../src/verify-structure.ts';
import { factoryNode } from './support/factory-node.ts';

const BLOCK = 1;
const CALL = 2;
const NAME = 3;
const OTHER = 4;
const LITERAL = 5;
const SEMI = 6;
const NEWLINE = 7;
const ARMS = 8;
const INPUT = 9;
const SLICE = 10;
const DOTTED = 11;
const KEYED = 12;
const WORD = 13;
const PAIR = 14;
const HOLDER = 15;
const TREE = 16;
const ROOT = 17;
const MODIFIED = 18;
const ITEMS = 19;

const membership: KindMembership = { isMember: (kind, type) => kind === type, membersOf: (kind) => [kind] };

const table: StructureTable = {
	[BLOCK]: { kind: 'block', nonEmpty: [['_statements', 'block.statements']] },
	[ARMS]: { kind: 'arms', final: [['_arms', 'arms.children', [CALL], [NAME]]] },
	[CALL]: {
		kind: 'call',
		required: [['_callee', 'callee']],
		nodeOnly: [['_callee', 'Call.callee', 'a built Name', [NAME]], ['_arguments', 'Call.arguments', 'a built Name', [NAME, BLOCK]]]
	},
	[INPUT]: { kind: 'input', arms: [[[['_value', 'value'], ['_eq', 'eq']], ['_value']], [[['_arguments', 'arguments'], ['_dots', 'dots']], ['_arguments']]] },
	[DOTTED]: { kind: 'dotted_name', narrowings: [['_dotted_name_key', [['qualifier', [WORD], true]]]] },
	[KEYED]: { kind: 'keyed', folds: [['_key', 'Keyed.key', DOTTED, ['_dotted_name_key']]] },
	[PAIR]: {
		kind: 'pair',
		narrowings: [
			['_pair_inner', [['left', [WORD], true]]],
			['_pair_holder', [['left', [WORD, PAIR], true, [[PAIR, ['_pair_inner']]]]]]
		]
	},
	[HOLDER]: { kind: 'holder', folds: [['_pair', 'Holder.pair', PAIR, ['_pair_holder']]] },
	[TREE]: { kind: 'tree', narrowings: [['_tree_root', [['items', [PAIR, DOTTED, WORD], true, [[PAIR, ['_pair_inner']], [DOTTED, ['_dotted_name_key']]]]]]] },
	[ROOT]: { kind: 'root', folds: [['_tree', 'Root.tree', TREE, ['_tree_root']]] },
	[SLICE]: { kind: 'slice', arms: [[[['_start', 'start'], ['_end', 'end']], []], [[['_start', 'start'], ['_end', 'end'], ['_capacity', 'capacity']], ['_end', '_capacity']]] },
	[MODIFIED]: {
		kind: 'modified',
		booleans: [['_flags', 'Modified.flags']],
		kindIds: [['_modifiers', 'Modified.modifiers', [SEMI, NEWLINE]]],
		texts: [['_prefixes', 'Modified.prefixes', ['0x', '0X']]]
	},
	[ITEMS]: { kind: 'items', kindIds: [['_separator', 'Items.separator', [SEMI, NEWLINE]]], delimiters: [['_delimiter', 'Items.delimiter', [0, 2, 4]]] },
	[LITERAL]: {
		kind: 'literal',
		booleans: [['_signed', 'Literal.signed']],
		kindIds: [['_terminator', 'Literal.terminator', [SEMI, NEWLINE]]],
		texts: [['_prefix', 'Literal.prefix', ['0x', '0X']]]
	}
};

const built = (type: number, slots: Record<string, unknown> = {}) => factoryNode({ $type: type, ...slots });
const name = () => built(NAME, { _text: 'f' });
const verify = (node: unknown, seen = new WeakSet<object>()) => verifyStructure(node, table, membership, seen);

describe('verifyStructure', () => {
	it('refuses a plain config and a node of another kind in a node-only slot', () => {
		expect(() => verify(built(CALL, { _callee: { _text: 'f' } }))).toThrow('a strict factory takes a built node');
		expect(() => verify(built(CALL, { _callee: built(OTHER) }))).toThrow('Call.callee: a strict factory takes a built Name, not a node of kind 4');
		expect(() => verify(built(CALL, { _callee: name(), _arguments: [name(), built(OTHER)] }))).toThrow('Call.arguments');
	});

	it('accepts a node that satisfies its row, and a kind with no row', () => {
		expect(() => verify(built(CALL, { _callee: name(), _arguments: [name()] }))).not.toThrow();
		expect(() => verify(name())).not.toThrow();
	});

	it('refuses a node at a fold position that lacks a read its narrowing requires', () => {
		const dotted = (slots: Record<string, unknown>) => built(DOTTED, slots);
		expect(() => verify(built(KEYED, { _key: dotted({ qualifier: built(WORD), name: built(WORD) }) }))).not.toThrow();
		expect(() => verify(built(KEYED, { _key: dotted({ name: built(WORD) }) }))).toThrow('Keyed.key: holds _dotted_name_key, which this dotted_name is not: its qualifier is absent');
	});

	it("checks a narrowed read that holds another fold's member against that member's narrowing", () => {
		const pair = (left: unknown) => built(PAIR, { left });
		expect(() => verify(built(HOLDER, { _pair: pair(pair(built(WORD))) }))).not.toThrow();
		expect(() => verify(built(HOLDER, { _pair: pair(pair(pair(built(WORD)))) }))).toThrow(
			`Holder.pair: holds _pair_holder, which this pair is not: its left holds _pair_inner, which this pair is not: its left holds kind id ${PAIR}`
		);
	});

	it('refuses an empty list where the narrowing requires an item, and takes one where it does not', () => {
		const tree = (items: readonly unknown[]) => built(ROOT, { _tree: built(TREE, { items: () => items }) });
		expect(() => verify(tree([]))).toThrow('Root.tree: holds _tree_root, which this tree is not: its items is empty');
		expect(() => verify(tree([built(WORD)]))).not.toThrow();
		const loose: StructureTable = { ...table, [TREE]: { kind: 'tree', narrowings: [['_tree_root', [['items', [WORD], false]]]] } };
		expect(() => verifyStructure(tree([]), loose, membership, new WeakSet())).not.toThrow();
	});

	it('refuses a list of more items than the narrowing holds, naming the slot and the count', () => {
		const tree = (...items: readonly unknown[]) => built(ROOT, { _tree: built(TREE, { items: () => items }) });
		const heldTo = (items: number, required = true): StructureTable => ({ ...table, [TREE]: { kind: 'tree', narrowings: [['a tree whose items is one word', [['items', [WORD], required, [], items]]]] }, [ROOT]: { kind: 'root', folds: [['_tree', 'Root.tree', TREE, ['a tree whose items is one word']]] } });
		const check = (node: unknown, rows: StructureTable) => verifyStructure(node, rows, membership, new WeakSet());
		expect(() => check(tree(built(WORD)), heldTo(1))).not.toThrow();
		expect(() => check(tree(built(WORD), built(WORD)), heldTo(1))).toThrow('Root.tree: holds a tree whose items is one word, which this tree is not: its items holds 2 items, more than 1');
		expect(() => check(tree(built(WORD), built(WORD)), heldTo(2))).not.toThrow();
		expect(() => check(tree(built(PAIR)), heldTo(1))).toThrow(`its items holds kind id ${PAIR}`);
		expect(() => check(tree(), heldTo(1))).toThrow('its items is empty');
		expect(() => check(tree(), heldTo(1, false))).not.toThrow();
	});

	it("checks each item of a narrowed read against the fold it is of, where the read holds members of two folds", () => {
		const root = (...items: readonly unknown[]) => built(ROOT, { _tree: built(TREE, { items }) });
		const pair = (left: unknown) => built(PAIR, { left });
		const dotted = (slots: Record<string, unknown>) => built(DOTTED, slots);
		expect(() => verify(root(pair(built(WORD)), dotted({ qualifier: built(WORD) }), built(WORD)))).not.toThrow();
		expect(() => verify(root(built(WORD), pair(pair(built(WORD)))))).toThrow(
			`Root.tree: holds _tree_root, which this tree is not: its items holds _pair_inner, which this pair is not: its left holds kind id ${PAIR}`
		);
		expect(() => verify(root(pair(built(WORD)), dotted({ name: built(WORD) })))).toThrow(
			'Root.tree: holds _tree_root, which this tree is not: its items holds _dotted_name_key, which this dotted_name is not: its qualifier is absent'
		);
	});

	it('refuses a required slot that holds no value, naming the slot and the kind', () => {
		expect(() => verify(built(CALL, { _arguments: [] }))).toThrow("Missing required slot 'callee' on call");
		expect(() => verify(built(CALL, { _callee: null, _arguments: [] }))).toThrow("Missing required slot 'callee' on call");
	});

	it('refuses a node whose filled slots no arm of its choice admits, naming the slots and the arms', () => {
		const arms = "an arm holds 'value', 'eq' and needs 'value'; an arm holds 'arguments', 'dots' and needs 'arguments'";
		expect(() => verify(built(INPUT, { _value: name(), _eq: true }))).not.toThrow();
		expect(() => verify(built(INPUT, { _arguments: [name()], _dots: 2 }))).not.toThrow();
		expect(() => verify(built(INPUT, { _value: name(), _arguments: [name()] }))).toThrow(`input: fills 'value', 'arguments', which no arm of its choice admits; ${arms}`);
		expect(() => verify(built(INPUT, { _value: name(), _dots: 1 }))).toThrow(`input: fills 'value', 'dots', which no arm of its choice admits; ${arms}`);
		expect(() => verify(built(INPUT))).toThrow(`input: fills none of 'value', 'eq', 'arguments', 'dots', which no arm of its choice admits; ${arms}`);
	});

	it('reads an empty list, null, false and a count of 0 as a slot that holds no token', () => {
		expect(() => verify(built(INPUT, { _value: name(), _eq: false, _arguments: [], _dots: 0 }))).not.toThrow();
		expect(() => verify(built(INPUT, { _value: null, _eq: false, _arguments: [], _dots: 0 }))).toThrow("input: fills none of 'value', 'eq', 'arguments', 'dots'");
	});

	it('admits an arm that needs nothing, and refuses a slot one arm holds without that arm\'s needs', () => {
		expect(() => verify(built(SLICE))).not.toThrow();
		expect(() => verify(built(SLICE, { _start: name(), _end: name() }))).not.toThrow();
		expect(() => verify(built(SLICE, { _end: name(), _capacity: name() }))).not.toThrow();
		expect(() => verify(built(SLICE, { _start: name(), _capacity: name() }))).toThrow(
			"slice: fills 'start', 'capacity', which no arm of its choice admits; an arm holds 'start', 'end'; an arm holds 'start', 'end', 'capacity' and needs 'end', 'capacity'"
		);
	});

	it('holds a list with a final seat to its repeated kinds, then its last kind', () => {
		const call = () => built(CALL, { _callee: name() });
		expect(() => verify(built(ARMS, { _arms: [call(), call(), name()] }))).not.toThrow();
		expect(() => verify(built(ARMS, { _arms: [name()] }))).not.toThrow();
		expect(() => verify(built(ARMS, { _arms: [call(), call()] }))).toThrow('arms.children: ends with a node of kind 3, not 2');
		expect(() => verify(built(ARMS, { _arms: [call(), name(), call()] }))).toThrow('arms.children: holds a node of kind 3 at 1, before its last element; only 2 come before it');
		expect(() => verify(built(ARMS, { _arms: [name(), name()] }))).toThrow('arms.children: holds a node of kind 3 at 0, before its last element; only 2 come before it');
		expect(() => verify(built(ARMS, { _arms: [] }))).toThrow('arms.children: ends with a node of kind 3, and holds none');
	});

	it('refuses an empty non-empty list, and one that is absent', () => {
		expect(() => verify(built(BLOCK, { _statements: [] }))).toThrow('block.statements: requires at least one element');
		expect(() => verify(built(BLOCK))).toThrow('block.statements: requires at least one element');
	});

	it('refuses bare text in a node-only slot, alone or in a list', () => {
		expect(() => verify(built(CALL, { _callee: 'f', _arguments: [] }))).toThrow(
			'Call.callee: a strict factory takes a built node, not a string; expected a built Name, or the default engine\'s builder, which takes loose input'
		);
		expect(() => verify(built(CALL, { _callee: name(), _arguments: [name(), 1n] }))).toThrow(
			'Call.arguments: a strict factory takes a built node, not a bigint at index 1; expected a built Name, or the default engine\'s builder, which takes loose input'
		);
	});

	it('refuses a value in a node-only slot that is not a node, a coordinate, a list or a kind id', () => {
		expect(() => verify(built(CALL, { _callee: () => 1, _arguments: [] }))).toThrow(
			'Call.callee: a strict factory takes a built node, not a function; expected a built Name, or the default engine\'s builder, which takes loose input'
		);
		expect(() => verify(built(CALL, { _callee: name(), _arguments: [true] }))).toThrow(
			'Call.arguments: a strict factory takes a built node, not a boolean; expected a built Name, or the default engine\'s builder, which takes loose input'
		);
		expect(() => verify(built(CALL, { _callee: name(), _arguments: [NAME] }))).not.toThrow();
	});

	it('holds a kind-id slot to a kind id of its kinds, or nothing', () => {
		expect(() => verify(built(LITERAL, { _terminator: SEMI }))).not.toThrow();
		expect(() => verify(built(LITERAL))).not.toThrow();
		expect(() => verify(built(LITERAL, { _terminator: () => SEMI }))).toThrow('Literal.terminator: takes a kind id of 6 / 7, not a function');
		expect(() => verify(built(LITERAL, { _terminator: OTHER }))).toThrow('Literal.terminator: takes a kind id of 6 / 7, not kind id 4');
		expect(() => verify(built(LITERAL, { _terminator: ';' }))).toThrow(
			'Literal.terminator: a strict factory takes a built node, not a string; expected a kind id, or the default engine\'s builder, which takes loose input'
		);
	});

	it("holds a list's delimiter to the members its list takes, or nothing", () => {
		for (const delimiter of [undefined, 0, 2, 4]) expect(() => verify(built(ITEMS, { _delimiter: delimiter }))).not.toThrow();
		const takes = 'Items.delimiter: takes Delimiter.None / Delimiter.Trailing / Delimiter.TrailingIfBroken, not ';
		expect(() => verify(built(ITEMS, { _delimiter: 1 }))).toThrow(`${takes}Delimiter.Leading`);
		expect(() => verify(built(ITEMS, { _delimiter: 9 }))).toThrow(`${takes}9`);
		expect(() => verify(built(ITEMS, { _delimiter: 'x' }))).toThrow(`${takes}the string 'x'`);
	});

	it('names the kinds of a kind-id slot where the language names them', () => {
		const names: Record<number, string> = { [SEMI]: ';', [NEWLINE]: 'newline', [OTHER]: '-' };
		expect(() => verifyStructure(built(ITEMS, { _separator: OTHER }), table, { ...membership, nameOf: (kind) => names[kind] }, new WeakSet())).toThrow('Items.separator: takes a kind id of ; / newline, not -');
	});

	it('holds a boolean slot to a boolean, or nothing', () => {
		expect(() => verify(built(LITERAL, { _signed: true }))).not.toThrow();
		expect(() => verify(built(LITERAL, { _signed: 'signed' }))).toThrow(
			'Literal.signed: a strict factory takes a built node, not a string; expected a boolean, or the default engine\'s builder, which takes loose input'
		);
		expect(() => verify(built(LITERAL, { _signed: () => true }))).toThrow('Literal.signed: takes a boolean, not a function');
	});

	it('holds a text slot to one of its texts, or nothing', () => {
		expect(() => verify(built(LITERAL, { _prefix: '0X' }))).not.toThrow();
		expect(() => verify(built(LITERAL, { _prefix: '0b' }))).toThrow("Literal.prefix: takes one of '0x' / '0X', not the string '0b'");
		expect(() => verify(built(LITERAL, { _prefix: () => '0x' }))).toThrow("Literal.prefix: takes one of '0x' / '0X', not a function");
	});

	it('holds each item of a list in a scalar slot to the slot, and names the one that does not', () => {
		expect(() => verify(built(MODIFIED, { _modifiers: [SEMI, NEWLINE], _prefixes: ['0x', '0X'], _flags: [true, false] }))).not.toThrow();
		expect(() => verify(built(MODIFIED, { _modifiers: [], _prefixes: [undefined] }))).not.toThrow();
		expect(() => verify(built(MODIFIED, { _modifiers: [SEMI, OTHER] }))).toThrow('Modified.modifiers: takes a kind id of 6 / 7, not kind id 4 at index 1');
		expect(() => verify(built(MODIFIED, { _prefixes: ['0b'] }))).toThrow("Modified.prefixes: takes one of '0x' / '0X', not the string '0b' at index 0");
		expect(() => verify(built(MODIFIED, { _flags: [true, 1] }))).toThrow('Modified.flags: takes a boolean, not kind id 1 at index 1');
		expect(() => verify(built(MODIFIED, { _modifiers: [';'] }))).toThrow('Modified.modifiers: a strict factory takes a built node, not a string at index 0');
		expect(() => verify(built(MODIFIED, { _modifiers: [SEMI, ';'] }))).toThrow('not a string at index 1; expected a kind id');
	});

	it('checks the built nodes a node holds, at any depth', () => {
		const inner = built(BLOCK, { _statements: [] });
		expect(() => verify(built(BLOCK, { _statements: [built(CALL, { _callee: name(), _arguments: [inner] })] }))).toThrow(
			'block.statements: requires at least one element'
		);
	});

	it('skips what it holds but did not build: a coordinate, or a read node', () => {
		const coordinate = { $treeHandle: 7, $span: { start: 0, end: 1 } };
		const read = { $type: BLOCK, _statements: [] };
		const holder = built(BLOCK, { _statements: [coordinate, read] });
		expect(() => verify(holder)).toThrow('block.statements: requires at least one element');
		holdTreeOn(read, mintTreeToken(7));
		expect(() => verify(holder)).not.toThrow();
	});

	it('checks the node it is given whatever wrote it, since a rebuild of a read node writes its slots', () => {
		expect(() => verify({ $type: BLOCK, _statements: [] })).toThrow('block.statements: requires at least one element');
	});

	it('walks a node once per seen set', () => {
		const seen = new WeakSet<object>();
		const block = built(BLOCK, { _statements: [name()] });
		verify(block, seen);
		Object.assign(block, { _statements: [] });
		expect(() => verify(block, seen)).not.toThrow();
		expect(() => verify(block)).toThrow('block.statements: requires at least one element');
	});

	it('does not mark a node seen when it refuses it', () => {
		const seen = new WeakSet<object>();
		const block = built(BLOCK, { _statements: [] });
		expect(() => verify(block, seen)).toThrow();
		expect(() => verify(block, seen)).toThrow();
	});
});

describe('checkInput', () => {
	const config = { kind: 'case', config: ['value', 'bodies'], lists: [['bodies', false, 'key']] } as const;
	const spread = { kind: 'block', lists: [['statements', false, 0]] } as const;
	const led = { kind: 'seq', lists: [['items', false, 1]] } as const;
	const holes = { kind: 'array', lists: [['elements', true, 0]] } as const;

	it('refuses a config key the kind does not declare, and passes the declared ones and tags', () => {
		expect(() => checkInput(config, [{ value: 1, body: [] }])).toThrow("case: undeclared config key 'body'");
		expect(() => checkInput(config, [{ $type: 1, value: 1, bodies: [] }])).not.toThrow();
	});

	it('takes a plain object or nothing where the kind takes a config, and names what else it was given', () => {
		expect(() => checkInput(config, ['text'])).toThrow("case: takes a config, not the string 'text'");
		expect(() => checkInput(config, ['x'.repeat(41)])).toThrow(`case: takes a config, not the string '${'x'.repeat(40)}…'`);
		expect(() => checkInput(config, [5])).toThrow('case: takes a config, not the number 5');
		expect(() => checkInput(config, [() => 1])).toThrow('case: takes a config, not a function');
		expect(() => checkInput(config, [[{ stray: 1 }]])).toThrow('case: takes a config, not an array');
		expect(() => checkInput(config, [])).not.toThrow();
		expect(() => checkInput(config, [undefined])).not.toThrow();
		expect(() => checkInput(spread, ['text'])).not.toThrow();
	});

	it('refuses an absent item in a config list, by index', () => {
		expect(() => checkInput(config, [{ value: 1, bodies: [1, null] }])).toThrow('case.bodies: absent item at index 1');
		expect(() => checkInput(config, [{ value: 1 }])).not.toThrow();
	});

	it('refuses an absent item in rest arguments, in an array argument and in a keyed config', () => {
		expect(() => checkInput(spread, [1, undefined])).toThrow('block.statements: absent item at index 1');
		expect(() => checkInput(spread, [[1, null]])).toThrow('block.statements: absent item at index 1');
		expect(() => checkInput(spread, [{ statements: [undefined] }])).toThrow('block.statements: absent item at index 0');
		expect(() => checkInput(spread, [1, 2])).not.toThrow();
	});

	it('starts the rest items after a leading options object', () => {
		expect(() => checkInput(led, [{ terminator: 1 }, 1, null])).toThrow('seq.items: absent item at index 1');
		expect(() => checkInput(led, [{ terminator: 1 }, 1])).not.toThrow();
		expect(() => checkInput(led, [1, null])).toThrow('seq.items: absent item at index 1');
	});

	it('unwraps the container that follows a leading options object', () => {
		expect(() => checkInput(led, [{}, [1, null]])).toThrow('seq.items: absent item at index 1');
		expect(() => checkInput(led, [{}, { items: [1, null] }])).toThrow('seq.items: absent item at index 1');
		expect(() => checkInput(led, [{ items: [1, null] }])).toThrow('seq.items: absent item at index 1');
		expect(() => checkInput(led, [{}, [1, 2]])).not.toThrow();
	});

	it('reads a lone config tagged as another kind as an item, and one tagged as the list itself as the list', () => {
		const own = 7;
		const item = { $type: 8, statements: [1], stray: 1 };
		expect(() => checkInput(spread, [item], undefined, undefined, own)).not.toThrow();
		expect(() => checkInput(led, [{}, { $type: 8, items: [null] }], undefined, undefined, own)).not.toThrow();
		expect(() => checkInput(spread, [{ ...item, $type: own }], undefined, undefined, own)).toThrow("block: undeclared config key 'stray'");
		expect(() => checkInput(spread, [{ $type: own, statements: [null] }], undefined, undefined, own)).toThrow('block.statements: absent item at index 0');
	});

	it('checks config keys against the form keys it is given', () => {
		expect(() => checkInput(config, [{ value: 1, stray: 1 }], ['value'])).toThrow("case: undeclared config key 'stray'");
		expect(() => checkInput(config, [{ value: 1 }], ['value'])).not.toThrow();
	});

	it('refuses an option key the form keys leave out, though the row holds it', () => {
		const optioned = { ...config, options: ['terminator'] } as const;
		expect(() => checkInput(optioned, [{ value: 1, terminator: 1 }], ['value'])).toThrow("case: undeclared config key 'terminator'");
		expect(() => checkInput(optioned, [{ value: 1, terminator: 1 }], ['value', 'terminator'])).not.toThrow();
	});

	it('admits absent items in a list that holds holes', () => {
		expect(() => checkInput(holes, [1, undefined, null])).not.toThrow();
	});
});
