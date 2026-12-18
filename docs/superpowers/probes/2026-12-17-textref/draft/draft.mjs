// Standalone review probe. Use the built runtime's private JS codec, never a native draft.
import { types } from 'node:util';
import { builtCell, storeListOptions } from '../../../../../packages/common/dist/built-arena.js';
import {
	decodeCell,
	decodeListCell,
	decodeSideDelimiter,
	decodeSideSeparatorKind,
	decodeSideRows,
	wordOf
} from '../../../../../packages/common/dist/record-cell.js';
import { HANDLE, LEAF_TEXT, isLeafLiteral } from '../../../../../packages/common/dist/handle.js';
import { handleOf } from '../../../../../packages/common/dist/utils.js';
import { Order } from './order.mjs';
import { rules } from './rules.mjs';

const schemas = new WeakMap();
const states = new WeakMap();

function check(condition, message) {
	if (!condition) throw new TypeError(message);
}

function active(state) {
	check(state, 'Expired draft');
	for (let cursor = state; cursor; cursor = cursor.parent) {
		check(!cursor.removed, 'Removed draft occurrence');
	}
	const session = state.session;
	check(session.handle && session.handle.current === session.engine, 'Expired draft or disposed engine');
	return state;
}

function dirty(state) {
	for (let p = state; p && !p.dirty; p = p.parent) p.dirty = true;
}

// Use the generated public names and the exact places used by the JS builder.
// Never infer a word offset from the order of keys on a node.
function schema(session, kind) {
	const { handle, arena } = session;
	if (!schemas.has(handle)) schemas.set(handle, new Map());
	const cache = schemas.get(handle);
	if (cache.has(kind)) return cache.get(kind);
	const proto = Object.create(null);
	const shape = handle.structure[kind];
	const fields = new Map();
	for (const [name, index, , storage] of handle.querySlots[kind] ?? []) {
		const place = arena.placeAt(kind, index);
		if (!place || place[0] === 'side') continue;
		const [word, mode, key] = place;
		check(!key || storage === key, 'Incompatible slot layout for ' + name);
		const field = {
			name,
			word,
			mode,
			required: shape?.required?.some(([k]) => k === storage),
			nonEmpty: shape?.nonEmpty?.some(([k]) => k === storage),
			hoisted: shape?.hoisted?.some(([k]) => k === name),
			kinds: shape?.nodeOnly?.find(([k]) => k === storage)?.[3]
		};
		fields.set(name, field);
		Object.defineProperty(proto, name, {
			enumerable: true,
			get() {
				return read(active(states.get(this)), field);
			},
			set(value) {
				assign(active(states.get(this)), field, value);
			}
		});
	}
	const result = { fields, proto: Object.freeze(proto) };
	cache.set(kind, result);
	return result;
}

function raw(session, at) {
	const { arena } = session;
	return arena.words(at, 1)[wordOf(at, arena.format)];
}

function record(session, parent, at, kind = session.arena.kindAt(at)) {
	return { session, parent, at, kind, schema: schema(session, kind), slots: new Map() };
}

function expose(state) {
	if (!state.view) {
		state.view = Object.preventExtensions(Object.create(state.schema.proto));
		states.set(state.view, state);
		state.session.views.push(state.view);
		state.session.stats.views++;
	}
	return state.view;
}

const leaf = Object.freeze({
	get text() {
		const { session, text, literal } = active(states.get(this));
		return literal ?? session.arena.textRefAt(text).text;
	}
});

function child(parent, word) {
	const { session } = parent;
	const cell = decodeCell(session.arena, word);
	switch (cell.form) {
		case 'absent':
			return {};
		case 'unit':
			return { value: cell.kind };
		case 'leaf':
		case 'text':
			return { node: { session, parent, text: cell.text, schema: { proto: leaf } } };
		case 'child':
			return { node: record(session, parent, cell.at) };
		default:
			throw new TypeError('Unsupported cell');
	}
}

function read(state, field) {
	const { session, slots, at } = state;
	if (!slots.has(field)) {
		const word = at ? raw(session, at + field.word) : 0;
		session.stats.slotReads++;
		if (field.mode === true) {
			const { run, len } = decodeListCell(session.arena, word);
			const list = { session, parent: state, field, run, len, slots: new Map() };
			slots.set(field, { node: list, value: listView(list) });
		} else if (field.mode === false) {
			const entry = child(state, word);
			if (field.name === 'elements' && !field.required) {
				// An empty separated list omits its nonempty item record.
				if (!word) {
					const candidates = field.kinds?.filter((kind) => {
						const slots = session.handle.querySlots[kind];
						return (
							slots?.length === 1 && slots[0][0] === 'items' && session.arena.placeAt(kind, slots[0][1])?.[1] === true
						);
					});
					if (candidates?.length === 1) entry.node = record(session, state, 0, candidates[0]);
				}
				if (entry.node?.schema.fields?.size === 1 && entry.node.schema.fields.has('items')) entry.node.optional = true;
			}
			slots.set(field, entry);
		} else if (typeof field.mode === 'number') {
			slots.set(field, { value: Boolean(word & (1 << field.mode)) });
		} else {
			throw new TypeError('Unsupported count slot ' + field.name);
		}
	}
	let entry = slots.get(field);
	if (typeof entry === 'string') {
		// A write alone stores only the primitive. A read asks for a revocable view.
		entry = {
			changed: true,
			node: { session, parent: state, kind: rules(session).identifier.kind, literal: entry, schema: { proto: leaf } }
		};
		slots.set(field, entry);
	}
	if (entry.node?.run !== undefined) return entry.value;
	const fields = entry.node?.schema.fields;
	// Project a separated list through its generated envelope and item run.
	if (fields?.size === 1) {
		if (field.hoisted && fields.has('elements')) return read(entry.node, fields.get('elements'));
		if (field.name === 'elements' && fields.get('items')?.mode === true) return read(entry.node, fields.get('items'));
	}
	return entry.node ? expose(entry.node) : entry.value;
}

function pin(session, node) {
	const { arena, pins } = session;
	check(node?.$tree?.arena === arena && Number.isInteger(node.$at), 'Expected a live same-arena record');
	const at = arena.liveAt(node, node.$at);
	if (!pins.has(at)) {
		arena.hold(at);
		pins.add(at);
	}
	return at;
}

// A symbol identifies an immutable construction in one invocation. A saved
// token cannot keep the engine live or be resolved by another invocation.
function builders(session) {
	function create(name, input) {
		check(session.handle && session.handle.current === session.engine, 'Expired draft builder');
		const grammar = rules(session);
		const rule = grammar[name];
		const token = Symbol();
		session.pending ??= new Map();
		if (name === 'identifier') {
			session.pending.set(token, { rule, text: grammar.validate(input) });
		} else {
			check(input && typeof input === 'object', 'Expected a config for ' + name);
			const config = Object.freeze({ ...input });
			const { fields } = schema(session, rule.kind);
			for (const key of Object.keys(config)) check(fields.has(key), 'Unknown field ' + key);
			for (const field of fields.values()) {
				if (field.required) check(config[field.name] !== undefined, 'Missing ' + field.name);
			}
			session.pending.set(token, { rule, config });
		}
		return token;
	}
	const build = { identifier: (text) => create('identifier', text) };
	if (session.engine.language.name === 'rust') {
		build.parameter = (config) => create('parameter', config);
		build.letDeclaration = (config) => create('letDeclaration', config);
	}
	return Object.freeze(build);
}

function placePending(parent, field, token) {
	const { session } = parent;
	const pending = session.pending?.get(token);
	check(pending, 'Foreign or expired draft value');
	const { rule, text, config } = pending;
	check(rule.accepts(field), 'Unsupported value for ' + field.name);
	if (text !== undefined) {
		if (field.name === 'name') rules(session).validate(text, parent.kind);
		return { changed: true, node: { session, parent, kind: rule.kind, literal: text, schema: { proto: leaf } } };
	}
	// Initialize privately. A failed placement must not dirty the receiver.
	const node = record(session, null, 0, rule.kind);
	for (const [key, value] of Object.entries(config)) assign(node, node.schema.fields.get(key), value);
	node.parent = parent;
	node.dirty = true;
	const envelope =
		field.mode === true
			? field.kinds.find((k) => session.handle.structure[k]?.kind === 'attributed_parameter')
			: undefined;
	return { changed: true, node, envelope };
}

function replacement(parent, field, value) {
	const { session } = parent;
	if (typeof value === 'symbol') return placePending(parent, field, value);
	if (value === undefined) {
		check(!field.required && field.mode !== true, 'Cannot clear ' + field.name);
		return { changed: true };
	}
	check(value && typeof value === 'object', 'Expected a node for ' + field.name);
	const literal = isLeafLiteral(value);
	check(
		literal ? value[HANDLE] === session.handle : value?.$tree?.arena === session.arena,
		'Expected a same-engine built leaf or record for ' + field.name
	);
	const { kinds, is } = session.engine;
	check(
		field.kinds?.some((kind) => {
			const name = kinds[kind];
			return kind === value.$type || (name && is[name[0].toLowerCase() + name.slice(1)]?.(value));
		}),
		'Unsupported value for ' + field.name
	);
	if (literal && field.name === 'name' && value.$type === rules(session).identifier.kind) {
		rules(session).validate(value[LEAF_TEXT], parent.kind);
	}
	const node = literal
		? { session, parent, literal: value[LEAF_TEXT], kind: value.$type, schema: { proto: leaf } }
		: record(session, parent, pin(session, value));
	// The Rust grammar exposes a parameter directly, but the stored item is an
	// attributed parameter. Only materialize the envelope when publishing.
	let envelope;
	if (field.mode === true) {
		const wrapper = field.kinds.find((k) => session.handle.structure[k]?.kind === 'attributed_parameter');
		if (wrapper && wrapper !== value.$type) {
			check(
				session.engine.is.parameter(value) || session.engine.is.variadicParameter(value),
				'Unsupported parameter placement'
			);
			envelope = wrapper;
		}
	}
	return { changed: true, node, envelope };
}

function replace(state, key, entry) {
	const prior = state.slots.get(key)?.node;
	if (prior) prior.removed = true;
	state.slots.set(key, entry);
	dirty(state);
}

function assign(state, field, value) {
	if (typeof value === 'string') {
		check(
			field.name === 'name' && field.mode === false && rules(state.session).identifier.accepts(field),
			'This slot does not accept identifier strings'
		);
		replace(state, field, rules(state.session).validate(value, state.kind));
	} else if (typeof field.mode === 'number') {
		check(typeof value === 'boolean', 'Expected a boolean');
		replace(state, field, { changed: true, value });
	} else {
		check(field.mode === false, 'Edit a list by index or splice');
		replace(state, field, replacement(state, field, value));
	}
}

function size(list) {
	return list.order?.length ?? list.len;
}

function token(list, index) {
	return list.order ? list.order.at(index) : index;
}

function runWord(list, index) {
	const { arena } = list.session;
	return arena.words(list.run, list.len)[wordOf(list.run, arena.format) + index];
}

function item(list, index) {
	if (index >= size(list)) return undefined;
	const key = token(list, index);
	if (!list.slots.has(key)) {
		list.session.stats.itemReads++;
		list.slots.set(key, child(list, runWord(list, key)));
	}
	const entry = list.slots.get(key);
	const fields = entry.node?.schema.fields;
	// Keep the attributed wrapper on the path, even when only its content is visible.
	if (
		fields?.size === 2 &&
		fields.has('attributeItem') &&
		fields.has('content') &&
		raw(list.session, entry.node.at + fields.get('attributeItem').word) === 0
	) {
		return read(entry.node, fields.get('content'));
	}
	return entry.node ? expose(entry.node) : entry.value;
}

function splice(list, start, count, values) {
	active(list);
	const length = size(list);
	check(Number.isSafeInteger(start) && Number.isSafeInteger(count), 'Expected integer splice bounds');
	start = start < 0 ? Math.max(length + start, 0) : Math.min(start, length);
	count = Math.min(Math.max(count, 0), length - start);
	if (!count && !values.length) return;
	const additions = values.map((value) => replacement(list, list.field, value));
	list.order ??= new Order(length);
	for (let i = start; i < start + count && list.slots.size; i++) {
		const key = list.order.at(i);
		const old = list.slots.get(key)?.node;
		if (old) old.removed = true;
		list.slots.delete(key);
	}
	const tokens = additions.map((entry) => {
		const key = {};
		list.slots.set(key, entry);
		return key;
	});
	list.order.splice(start, count, ...tokens);
	dirty(list);
}

function indexOf(key) {
	return typeof key === 'string' && /^(0|[1-9]\d*)$/.test(key) ? Number(key) : -1;
}

function listView(list) {
	const edit = (start, count, ...values) => splice(list, start, count, values);
	const { proxy, revoke } = Proxy.revocable(Object.preventExtensions(Object.create(null)), {
		get(_, key) {
			active(list);
			if (key === 'length') return size(list);
			if (key === 'splice') return edit;
			const i = indexOf(key);
			return i < 0 ? undefined : item(list, i);
		},
		set(_, key, value) {
			active(list);
			const i = indexOf(key);
			check(i >= 0 && i < size(list), 'List index out of bounds');
			replace(list, token(list, i), replacement(list, list.field, value));
			return true;
		},
		deleteProperty() {
			throw new TypeError('Use splice to remove an item');
		}
	});
	list.session.revoke.push(revoke);
	return proxy;
}

// Check every changed occurrence before the first arena write. The experimental
// codec's trivia rows need site realignment, which this probe deliberately refuses.
function validate(state) {
	if (!state.dirty) return;
	const { arena } = state.session;
	if (state.run !== undefined) {
		if (!size(state) && state.field.nonEmpty) {
			check(state.parent.optional, 'Cannot empty ' + state.field.name);
			state.parent.empty = true;
		}
		check(size(state) <= 2 ** arena.format.nodeId.itemBits, 'List exceeds the site index capacity');
	} else {
		const side = state.at ? raw(state.session, state.at + 1) : 0;
		if (side) {
			const tag = raw(state.session, side);
			check(
				!decodeSideRows(arena, side) && !(tag & (arena.format.sideSides.bit | arena.format.sideReplaced.bit)),
				'Trivia on a changed holder is outside this probe'
			);
		}
	}
	for (const entry of state.slots.values()) if (entry.node) validate(entry.node);
}

function writeEntry(session, entry, original) {
	const { arena } = session;
	if (entry?.envelope) {
		const wrapper = arena.record(entry.envelope);
		session.stats.records++;
		const field = schema(session, entry.envelope).fields.get('content');
		wrapper.data[wrapper.base + field.word] = writeValue(session, entry, original);
		arena.adopt(wrapper.at);
		return builtCell(wrapper.at);
	}
	return writeValue(session, entry, original);
}

function writeValue(session, entry, original) {
	const { arena } = session;
	if (typeof entry === 'string') {
		const ref = arena.textRef(rules(session).identifier.kind, entry);
		arena.holdText(ref.at);
		return builtCell(ref.at);
	}
	if (entry?.node?.empty) return 0;
	if (entry?.node?.dirty) {
		const nested = entry.node;
		if (nested.run !== undefined) return writeList(nested);
		const next = writeRecord(nested);
		arena.adopt(next.at);
		return builtCell(next.at);
	}
	if (entry?.changed) {
		if (!entry.node) return 0;
		if (entry.node.literal !== undefined) {
			const ref = arena.textRef(entry.node.kind, entry.node.literal);
			arena.holdText(ref.at);
			return builtCell(ref.at);
		}
		arena.hold(entry.node.at);
		return builtCell(entry.node.at);
	}
	arena.holdCell(original);
	return original;
}

function writeList(list) {
	const { session } = list;
	const length = size(list);
	if (!length) return 0;
	const run = session.arena.run(length);
	session.stats.runs++;
	session.stats.itemsWritten += length;
	const data = list.len ? session.arena.words(list.run, list.len) : undefined;
	const offset = wordOf(list.run, session.arena.format);
	let i = 0;
	for (const key of (list.order ?? new Order(length)).entries()) {
		const original = typeof key === 'number' ? data[offset + key] : 0;
		run.data[run.base + 1 + i++] = writeEntry(session, list.slots.get(key), original);
	}
	return builtCell(run.at);
}

function writeRecord(state) {
	const { session, kind, at } = state;
	const { arena, handle } = session;
	const layout = handle.records.builtViews;
	const record = arena.record(kind);
	session.stats.records++;
	const side = at ? raw(session, at + 1) : 0;
	if (side) {
		const data = arena.words(side, 1);
		const offset = wordOf(side, arena.format);
		storeListOptions(
			arena,
			record,
			decodeSideDelimiter(data, offset, arena.format),
			decodeSideSeparatorKind(data, offset, arena.format)
		);
	}
	const cells = layout.cells[kind] ?? record.words;
	const patches = new Map();
	for (const [field, entry] of state.slots) patches.set(field.word, entry);
	for (let w = arena.format.headerWords; w < record.words; w++) {
		const original = at ? raw(session, at + w) : 0;
		record.data[record.base + w] = w < cells ? original : writeEntry(session, patches.get(w), original);
	}
	for (const [field, entry] of state.slots) {
		if (typeof field.mode !== 'number' || !entry.changed) continue;
		const mask = 1 << field.mode;
		const index = record.base + field.word;
		const word = record.data[index];
		record.data[index] = entry.value ? word | mask : word & ~mask;
	}
	return record;
}

function update(receiver, callback, stats) {
	check(
		typeof callback === 'function' && !types.isAsyncFunction(callback) && !types.isGeneratorFunction(callback),
		'Expected a synchronous callback'
	);
	const handle = handleOf(receiver);
	const arena = handle?.arena;
	check(arena && handle.current === arena.engine() && handle.current.dispose, 'Expected a live arena receiver');
	const session = { handle, arena, engine: handle.current, stats, views: [], revoke: [], pins: new Set() };
	try {
		const root = record(session, null, pin(session, receiver));
		const result = callback(expose(root));
		check(result === undefined, 'A draft callback must be synchronous and return nothing');
		active(root);
		if (root.dirty) {
			validate(root);
			return arena.scope(() => arena.view(writeRecord(root)));
		}
	} finally {
		for (const view of session.views) states.delete(view);
		for (const revoke of session.revoke) revoke();
		if (handle.current === session.engine) {
			for (const at of session.pins) arena.drop(at, arena.format.held.record);
		}
		for (const key of Object.keys(session)) delete session[key];
	}
	arena.refuseReleasedRead(receiver.$at, receiver.$words);
	arena.refuseReleased(receiver.$at);
	return receiver;
}

// An opt-in facade keeps existing generated nodes and direct setters untouched.
export function editable(receiver) {
	let last;
	return Object.freeze({
		// Stand-in for the scoped member of the engine's builder namespace.
		build: Object.freeze({
			scope(draft) {
				const { session } = active(states.get(draft));
				check(session.handle === handleOf(receiver), 'Foreign draft engine');
				return (session.builders ??= builders(session));
			}
		}),
		get stats() {
			return last;
		},
		$with(callback) {
			const stats = { views: 0, slotReads: 0, itemReads: 0, records: 0, runs: 0, itemsWritten: 0 };
			try {
				return update(receiver, callback, stats);
			} finally {
				last = Object.freeze(stats);
			}
		}
	});
}
