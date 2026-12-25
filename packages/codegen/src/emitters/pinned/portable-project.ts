import type { PortableSlotRoute } from '@sittir/model/portable-table';
import { armReadsSlots, containerSeatsOf, directSeatsOf, pendingSeatsOf, seatKeysOf, seatReadsOf, slotFactsOf, type PendingSeat, type UnreadCase, type UnreadCheck } from '@sittir/model/portable-unread';
import { GENERATED_HEADER_TEXT } from '../../util/generated-source.ts';
import type { PortableDecimalParts, PortableStep, QueryPlan, QuerySubject, SlotSubject, StepAnchor } from '@sittir/types/query-plan';
import type { ProjectionArm, ProjectionEmitInput, ProjectionEntry } from '../inputs/portable-project.ts';
import { holdsList, reachApart } from '@sittir/model/portable-seats';
import type { EmitBuilt } from './index.ts';
import type { EmitDiagnostic } from '../inputs/index.ts';
import { codeKit, pinnedGapsOf, regexOf, type B, type Built, type Expression, type Operand, type Primary, type Statement, type TypeNode, type UnionArm } from './code.ts';
import type { PinnedKinds } from './engine.ts';

const literalOf = (pattern: string): { readonly text: string; readonly start: boolean; readonly end: boolean } | undefined => {
	const start = pattern.startsWith('^');
	const end = pattern.endsWith('$') && !pattern.endsWith('\\$');
	if (start === end) return start ? literalFrom(pattern.slice(1, -1), true, true) : undefined;
	return literalFrom(start ? pattern.slice(1) : pattern.slice(0, -1), start, end);
};

const literalFrom = (body: string, start: boolean, end: boolean): { readonly text: string; readonly start: boolean; readonly end: boolean } | undefined => {
	let text = '';
	for (let i = 0; i < body.length; i++) {
		const char = body[i]!;
		if (char === '\\') {
			const next = body[++i];
			if (next === undefined || /[A-Za-z0-9]/.test(next)) return undefined;
			text += next;
		} else if (/[.*+?()[\]{}|^$]/.test(char)) return undefined;
		else text += char;
	}
	return text === '' ? undefined : { text, start, end };
};

type Seated = Pick<PortableSlotRoute, 'name' | 'seats'>;

interface RouteMember {
	readonly name: string;
	readonly seated?: string;
	readonly held: Expression;
	readonly whole?: true;
}

const isDecimalParts = (numeric: readonly string[] | PortableDecimalParts): numeric is PortableDecimalParts => !Array.isArray(numeric);

const NO_NAMES: ReadonlySet<string> = new Set();

type HoldTerm = readonly [hold: number, value: boolean];

const contradicts = (clauses: readonly (readonly HoldTerm[])[]): boolean => {
	const values = new Map<number, boolean>();
	for (let changed = true; changed; ) {
		changed = false;
		for (const clause of clauses) {
			if (clause.some(([hold, value]) => values.get(hold) === value)) continue;
			const open = clause.filter(([hold]) => !values.has(hold));
			if (open.length === 0) return true;
			if (open.length === 1) {
				values.set(open[0]![0], open[0]![1]);
				changed = true;
			}
		}
	}
	return false;
};

export function emitPortableProjection(builders: B, input: ProjectionEmitInput, pin: string, kinds: PinnedKinds): EmitBuilt {
	const references = new WeakMap<object, ReadonlySet<string>>();
	const declares = new WeakMap<object, readonly string[]>();
	const namesIn = (...parts: readonly unknown[]): Set<string> => {
		const found = new Set<string>();
		const visit = (part: unknown): void => {
			if (typeof part !== 'object' || part === null) return;
			const own = references.get(part);
			if (own !== undefined) return void own.forEach((name) => found.add(name));
			if (Array.isArray(part)) part.forEach(visit);
			else if (Object.getPrototypeOf(part) === Object.prototype && !('$type' in part)) Object.values(part).forEach(visit);
		};
		parts.forEach(visit);
		return found;
	};
	const tracked = (value: object, name: string): object =>
		new Proxy(value, {
			get: (target, key, receiver) => {
				const held: unknown = Reflect.get(target, key, receiver);
				const fixed = Object.getOwnPropertyDescriptor(target, key);
				const namespace = typeof held === 'object' && held !== null && Object.getPrototypeOf(held) === Object.prototype && !('$type' in held);
				if (typeof key !== 'string' || (typeof held !== 'function' && !namespace) || (fixed !== undefined && !fixed.configurable && !fixed.writable)) return held;
				return tracked(held as object, name === '' ? key : `${name}.${key}`);
			},
			apply: (target, self, args) => {
				const built: unknown = Reflect.apply(target as (...args: unknown[]) => unknown, self, args);
				if (typeof built !== 'object' || built === null) return built;
				const names = namesIn(args);
				if (name === 'identifier' && typeof args[0] === 'string') names.add(args[0]);
				references.set(built, names);
				if (name === 'variableDeclaratorPlain') declares.set(built, [(args[0] as { readonly name: string }).name]);
				if (name === 'lexicalDeclaration') declares.set(built, (args[0] as { readonly declarators: readonly object[] }).declarators.flatMap((declarator) => declares.get(declarator) ?? []));
				return built;
			}
		});
	const pruned = <S extends object>(statements: readonly S[], retain: ReadonlySet<string> = NO_NAMES): { readonly kept: S[]; readonly live: ReadonlySet<string> } => {
		const declaring = new Map<string, S[]>();
		for (const statement of statements) for (const name of declares.get(statement) ?? []) declaring.set(name, [...(declaring.get(name) ?? []), statement]);
		const kept = new Set<S>();
		const live = new Set<string>(retain);
		const take = (statement: S): void => {
			if (kept.has(statement)) return;
			kept.add(statement);
			for (const name of namesIn(statement)) {
				if (live.has(name)) continue;
				live.add(name);
				(declaring.get(name) ?? []).forEach(take);
			}
		};
		for (const name of retain) (declaring.get(name) ?? []).forEach(take);
		for (const statement of statements) if ((declares.get(statement) ?? []).length === 0) take(statement);
		return { kept: statements.filter((statement) => kept.has(statement)), live };
	};
	const t = tracked(pinnedGapsOf(builders, pin), '') as B;
	const { id, dot, call, str, num, binary, paren: parenthesized, ternary: conditional, ret, block: plainBlock, when, constant, union, objectOf } = codeKit(t, kinds);
	const isConstant = (operand: unknown): operand is typeof t.true | typeof t.false => operand === t.true || operand === t.false;
	const constantOf = (operand: unknown): boolean | undefined => (isConstant(operand) ? operand === t.true : undefined);
	const paren = (value: Expression) => (isConstant(value) ? value : parenthesized(value));
	const ternary = (condition: Operand, consequence: Expression, alternative: Expression) => {
		const known = constantOf(condition);
		return known === undefined ? conditional(condition, consequence, alternative) : known ? consequence : alternative;
	};
	const blocks = new WeakSet<object>();
	const block = (...statements: Statement[]) => {
		const built = plainBlock(...pruned(statements).kept);
		blocks.add(built);
		return built;
	};
	const typed = (name: string, type: TypeNode) => t.requiredParameter({ name, type: t.typeAnnotation(type) });
	const functionOf = (parameters: readonly ReturnType<typeof typed>[], returns: TypeNode) =>
		t.parenthesizedType(t.functionType({ parameters: t.formalParameters(t.formalParametersElements(...(parameters as [ReturnType<typeof typed>, ...ReturnType<typeof typed>[]]))), returnType: returns }));
	const orUndefined = (type: UnionArm) => union([type, t.literalType(t.undefined)]);
	const PARAMETER_TYPES: Readonly<Record<string, () => TypeNode>> = {
		kind: () => kinds.NumberKeyword,
		mode: () => kinds.NumberKeyword,
		position: () => kinds.NumberKeyword,
		index: () => kinds.NumberKeyword,
		flag: () => kinds.StringKeyword,
		text: () => orUndefined(kinds.StringKeyword),
		carried: () => orUndefined(functionOf([typed('node', kinds.AnyKeyword), typed('carry', kinds.AnyKeyword)], kinds.UnknownKeyword)),
		fold: () => orUndefined(functionOf([typed('kind', kinds.NumberKeyword)], orUndefined(kinds.NumberKeyword)))
	};
	const OPTIONAL_PARAMETERS = new Set(['fold', 'extra']);
	const parameterOf = (name: string, last = false, read = true) => {
		const type = t.typeAnnotation(PARAMETER_TYPES[name]?.() ?? kinds.AnyKeyword);
		const shown = read ? name : `_${name}`;
		return OPTIONAL_PARAMETERS.has(name) || (last && name === 'carried') ? t.optionalParameter({ name: shown, type }) : t.requiredParameter({ name: shown, type });
	};
	const lambda = (body: Expression | Built<B['statementBlock']>, first: string, ...rest: readonly string[]) => {
		const names = [first, ...rest];
		const read = namesIn(body);
		const built = t.arrowFunction.callSignature({
			parameters: t.formalParameters(t.formalParametersElements(parameterOf(first, rest.length === 0, read.has(first)), ...rest.map((name, i) => parameterOf(name, i === rest.length - 1, read.has(name))))),
			...((typeof body === 'object' && blocks.has(body)) || rest.includes('fold') ? { returnType: t.typeAnnotation(kinds.AnyKeyword) } : {}),
			body
		});
		references.set(built, new Set([...read].filter((name) => !names.includes(name))));
		return built;
	};
	const not = (value: Operand): Operand => {
		const known = constantOf(value);
		return known === undefined ? t.unaryExpression({ operator: '!', argument: value }) : known ? t.false : t.true;
	};
	const or = (parts: readonly Operand[]): Operand => {
		if (parts.some((part) => constantOf(part) === true)) return t.true;
		const open = parts.filter((part) => constantOf(part) === undefined);
		return open.length === 0 ? t.false : open.reduce((left, right) => binary(left, '||', right));
	};
	const and = (parts: readonly Operand[]): Operand => {
		if (parts.some((part) => constantOf(part) === false)) return t.false;
		const open = parts.filter((part) => constantOf(part) === undefined);
		return open.length === 0 ? t.true : open.reduce((left, right) => binary(left, '&&', right));
	};
	const some = (list: Primary, body: Expression, name: string) => call(dot(list, 'some'), lambda(body, name));

	const used = new Set<string>();
	const value = (name: string) => {
		used.add(name);
		return id(name);
	};

	const kindSets = new Map<string, string>();
	const kindSetFunctions: Statement[] = [];
	const kindIn = (kind: Operand, kinds: readonly number[]): Operand => {
		const sorted = [...new Set(kinds)].sort((a, b) => a - b);
		if (sorted.length <= 3) return or(sorted.map((k) => binary(kind, '===', num(k))));
		const key = sorted.join(',');
		let name = kindSets.get(key);
		if (name === undefined) {
			name = `kinds${kindSets.size}`;
			kindSets.set(key, name);
			kindSetFunctions.push(
				constant(
					name,
					lambda(
						block(
							t.switchStatement({
								value: paren(id('kind')),
								body: t.switchBody(...sorted.map((k, i) => t.switchCase({ labels: num(k), statements: i === sorted.length - 1 ? [ret(t.true)] : [] })), t.switchDefault({ statements: [ret(t.false)] }))
							})
						),
						'kind'
					)
				)
			);
		}
		return call(id(name), kind);
	};

	const rowsByKind = Object.entries(input.querySlots).map(([kind, rows]) => [Number(kind), rows] as const);
	interface SetsEntry {
		readonly kind: number;
		readonly modifiers: readonly string[];
		readonly elements?: readonly number[];
	}
	let rootFacts: string[] | undefined;
	let rootKindNow = -1;
	const rowOf = (kind: number, accessor: string) => {
		const found = input.querySlots[kind]?.find(([name]) => name === accessor);
		if (rootFacts !== undefined && kind === rootKindNow) rootFacts.push(`row:${accessor}:${found?.[3]}:${input.hoisted[kind]?.includes(accessor)}`);
		return found;
	};
	const kindsReading = (accessor: string): readonly number[] => rowsByKind.flatMap(([kind, rows]) => (rows.some(([name]) => name === accessor) ? [kind] : [])).sort((a, b) => a - b);
	const slotFacts = slotFactsOf(input.slots);
	const single = (kind: number, accessor: string): boolean => {
		const held = slotFacts.single(kind, accessor);
		if (rootFacts !== undefined && kind === rootKindNow) rootFacts.push(`single:${accessor}:${held}`);
		return held;
	};

	let natives = false;
	const directRead = (at: string, kind: number, accessor: string): Primary => {
		const row = rowOf(kind, accessor)!;
		if (input.hoisted[kind]?.includes(accessor) !== true) return call(dot(id(at), accessor));
		natives = true;
		if (rootFacts !== undefined && kind === rootKindNow) rootFacts.push(`native:${kind}:${accessor}`);
		const native = t.nonNullExpression(dot(t.nonNullExpression(t.subscriptExpression({ object: id('nativeSlots'), index: num(kind) })), accessor));
		return call(value('storedRead'), id(at), native, str(accessor), str(row[3]));
	};

	interface Scope {
		readonly body: Statement[];
		readonly bound: Map<string, number>;
		readonly standsFor: Map<string, string>;
		list?: string;
	}
	let scope: Scope | undefined;
	const scoped = <T>(body: Statement[], compile: () => T): T => {
		const outer = scope;
		scope = { body, bound: new Map(), standsFor: new Map() };
		try {
			return compile();
		} finally {
			scope = outer;
		}
	};
	const bind = (name: string, held: () => Expression, kind = 0): Primary => {
		if (!scope!.bound.has(name)) {
			scope!.bound.set(name, kind);
			scope!.body.push(constant(name, held()));
		}
		return id(name);
	};
	const rootNames = new Set(['node', 'container']);
	const boundValue = (at: string): string | undefined => {
		const value_ = scope?.standsFor.get(at) ?? at;
		return scope !== undefined && (rootNames.has(value_) || scope.bound.has(value_)) ? value_ : undefined;
	};
	const slotRead = (at: string, kind: number, accessor: string): Primary => {
		const held = boundValue(at);
		if (held === undefined) return directRead(at, kind, accessor);
		const plain = `${held}_${accessor}`;
		const name = rootNames.has(held) || (scope!.bound.get(plain) ?? kind) === kind ? plain : `${plain}_${kind}`;
		const read = (): Expression =>
			rootNames.has(held) ? directRead(held, kind, accessor) : ternary(binary(call(value('isNode'), id(held)), '&&', binary(dot(id(held), '$type'), '===', num(kind))), directRead(held, kind, accessor), id('undefined'));
		return bind(name, read, kind);
	};

	const readers = new Map<string, string>();
	const readerFunctions: Statement[] = [];
	const readerOf = (accessor: string): Primary => {
		let name = readers.get(accessor);
		if (name === undefined) {
			name = `read_${accessor}`;
			readers.set(accessor, name);
			const cases = kindsReading(accessor).map((kind) => t.switchCase({ labels: num(kind), statements: [ret(directRead('node', kind, accessor))] }));
			readerFunctions.push(
				constant(name, lambda(block(when(not(call(value('isNode'), id('node'))), ret(id('undefined'))), t.switchStatement({ value: paren(dot(id('node'), '$type')), body: t.switchBody(...cases, t.switchDefault({ statements: [ret(id('undefined'))] })) })), 'node'))
			);
		}
		return id(name);
	};

	const slotValues = (at: string, kind: number, slot: number): Expression => {
		const entry = input.querySlots[kind]?.find(([, n]) => n === slot);
		if (entry === undefined) return t.array();
		const [accessor, , keywordRead, , keywordKindRead] = entry;
		const [keyword, keywordKind] = [keywordRead ?? undefined, keywordKindRead ?? undefined];
		const read = slotRead(at, kind, accessor);
		return keyword !== undefined ? call(value('keywordItems'), read, str(keyword), keywordKind === undefined ? id('undefined') : num(keywordKind)) : call(value('presentItems'), read);
	};
	const itemsByKind = (at: string, subject: SlotSubject, known?: number): Expression => {
		if (known !== undefined) return subject.slots[known] === undefined ? t.array() : slotValues(at, known, subject.slots[known]!);
		return Object.keys(subject.slots)
			.map(Number)
			.reduceRight<Expression>((otherwise, kind) => ternary(binary(dot(id(at), '$type'), '===', num(kind)), slotValues(at, kind, subject.slots[kind]!), otherwise), t.array());
	};
	const itemsIn = (at: string, subject: SlotSubject, known?: number): Expression => {
		const list = scope?.list;
		if (at !== 'decoration' || list === undefined) return itemsByKind(at, subject, known);
		const accessors = Object.entries(subject.slots).flatMap(([kind, slot]) => input.querySlots[Number(kind)]?.find(([, n]) => n === slot)?.[0] ?? []);
		const name = `${list}_${[...new Set(accessors)].join('_')}`;
		bind(name, () => call(dot(id(list), 'map'), lambda(itemsByKind('decoration', subject, known), 'decoration')));
		return t.nonNullExpression(t.subscriptExpression({ object: id(name), index: id('position') }));
	};

	interface Reached {
		readonly list?: Primary;
		readonly node?: string;
		readonly kind?: number;
	}
	const listOf = (reached: Reached): Primary => reached.list ?? t.array(id(reached.node!));
	const subjectsOf = (reached: Reached, subject: QuerySubject): Primary => {
		if ('self' in subject) return listOf(reached);
		if (reached.node !== undefined) return paren(itemsIn(reached.node, subject, reached.kind));
		return call(dot(reached.list!, 'flatMap'), lambda(ternary(call(value('isNode'), id('item')), itemsIn('item', subject), t.array()), 'item'));
	};
	const textOf = (item: Primary) => call(value('valueText'), item, id('fixedText'));
	let depth = 0;
	const fresh = (base: string) => `${base}${depth}`;
	const anchored = <L extends Expression>(list: L, anchor: StepAnchor | undefined): L | ReturnType<typeof call> => (anchor === undefined ? list : call(value('anchoredValues'), list, str(anchor)));

	type Plan = QueryPlan<QuerySubject>;
	const merged = (parts: readonly Plan[]): readonly Plan[] => {
		const out: Plan[] = [];
		const groups = new Map<string, number>();
		for (const part of parts.flatMap((held) => (held.op === 'and' ? held.of : [held]))) {
			const one =
				part.op === 'child' && (part.anchor !== undefined || Object.entries(part.slots).every(([kind, slot]) => single(Number(kind), input.querySlots[Number(kind)]?.find(([, n]) => n === slot)?.[0] ?? '')));
			if (part.op !== 'child' || !one) {
				out.push(part);
				continue;
			}
			const key = JSON.stringify([part.slots, part.anchor]);
			const at = groups.get(key);
			if (at === undefined) {
				groups.set(key, out.length);
				out.push(part);
				continue;
			}
			const held = out[at] as typeof part;
			out[at] = { ...held, of: { op: 'and', of: [held.of, part.of] } };
		}
		return out;
	};

	const onlyValue = (at: string, known: number | undefined, subject: SlotSubject): string | undefined => {
		if (boundValue(at) === undefined) return undefined;
		const kinds = known === undefined ? Object.keys(subject.slots).map(Number) : [known];
		if (kinds.length !== 1) return undefined;
		const kind = kinds[0]!;
		const row = input.querySlots[kind]?.find(([, n]) => n === subject.slots[kind]);
		if (row === undefined || row[2] !== undefined && row[2] !== null || !single(kind, row[0])) return undefined;
		slotRead(at, kind, row[0]);
		const held = boundValue(at)!;
		const plain = `${held}_${row[0]}`;
		return scope!.bound.has(`${plain}_${kind}`) ? `${plain}_${kind}` : plain;
	};

	const matchTest = (pattern: string, text: Primary): Operand => {
		const literal = literalOf(pattern);
		if (literal === undefined) return call(dot(regexOf(t, { source: pattern, flags: 'u' }), 'test'), text);
		if (literal.start && literal.end) return binary(text, '===', str(literal.text));
		return call(dot(text, literal.start ? 'startsWith' : 'endsWith'), str(literal.text));
	};

	const planOf = (plan: Plan, reached: Reached): Operand => {
		switch (plan.op) {
			case 'eq': {
				const item = fresh('item');
				return some(subjectsOf(reached, plan), binary(textOf(id(item)), '===', str(plan.text)), item);
			}
			case 'match': {
				const item = fresh('item');
				const text = fresh('text');
				return call(
					dot(subjectsOf(reached, plan), 'some'),
					lambda(block(constant(text, textOf(id(item))), ret(binary(binary(id(text), '!==', id('undefined')), '&&', matchTest(plan.pattern, id(text))))), item)
				);
			}
			case 'present': {
				const item = fresh('item');
				return some(subjectsOf(reached, plan), binary(textOf(id(item)), '!==', id('undefined')), item);
			}
			case 'count':
				return binary(dot(subjectsOf(reached, plan), 'length'), '>=', num(plan.min));
			case 'delimiter': {
				const item = fresh('item');
				const flag = fresh('flag');
				return some(listOf(reached), some(call(value('delimitersOf'), id(item)), binary(paren(binary(id(flag), '&', num(plan.delimiter))), '!==', num(0)), flag), item);
			}
			case 'is': {
				const item = fresh('item');
				const kind = fresh('kind');
				const subject: QuerySubject = 'self' in plan ? { self: true } : plan;
				return some(subjectsOf(reached, subject), some(call(value('valueKinds'), id(item)), kindIn(id(kind), plan.types), kind), item);
			}
			case 'child': {
				const child = fresh('child');
				const children = call(dot(subjectsOf(reached, plan), 'filter'), value('isNode'));
				const only = reached.node === undefined ? undefined : onlyValue(reached.node, reached.kind, plan);
				if (only !== undefined) scope!.standsFor.set(child, only);
				depth++;
				try {
					return some(anchored(children, plan.anchor), planOf(plan.of, { node: child }), child);
				} finally {
					depth--;
					scope?.standsFor.delete(child);
				}
			}
			case 'not':
				return not(paren(planOf(plan.of, reached)));
			case 'and':
				return and(merged(plan.of).map((part) => paren(planOf(part, reached))));
			case 'or':
				return or(plan.of.map((part) => paren(planOf(part, reached))));
		}
	};

	const reachedBy = (steps: readonly PortableStep[], kind: number | undefined, root = 'node'): Reached => {
		let reached: Reached = { node: root, ...(kind === undefined ? {} : { kind }) };
		for (const step of steps) {
			const list: Primary =
				reached.node !== undefined
					? anchored(paren(itemsIn(reached.node, step, reached.kind)), step.anchor)
					: call(dot(call(dot(reached.list!, 'filter'), value('isNode')), 'flatMap'), lambda(anchored(paren(itemsIn('held', step)), step.anchor), 'held'));
			reached = { list };
		}
		return reached;
	};

	const pathFunctions: Statement[] = [];
	const pathFunctionOf = (name: string, kind: number, entries: readonly ProjectionEntry[]): void => {
		const body: Statement[] = [];
		const holds = scoped(body, () =>
			entries.map((entry, i): Operand => {
				const held = and(entry.test.map((condition) => paren(planOf(condition.plan, reachedBy(condition.via, kind)))));
				if (constantOf(held) !== undefined) return held;
				body.push(constant(`held${i}`, held));
				return id(`held${i}`);
			})
		);
		const termsOf = (entry: ProjectionEntry, i: number): HoldTerm[] | undefined => {
			const terms: HoldTerm[] = [];
			for (const [hold, value] of [[i, true] as const, ...entry.refinedBy.map((j) => [j, false] as const)]) {
				const known = constantOf(holds[hold]);
				if (known === undefined) terms.push([hold, value]);
				else if (known !== value) return undefined;
			}
			return terms;
		};
		const ruledOut: HoldTerm[][] = [];
		const picks: Statement[] = [];
		let settled = false;
		for (const [i, entry] of entries.entries()) {
			const found = termsOf(entry, i);
			if (found === undefined || contradicts([...ruledOut, ...found.map((term) => [term])])) continue;
			const terms = found.reduce<HoldTerm[]>(
				(kept, term, at) => (contradicts([...ruledOut, ...[...kept, ...found.slice(at + 1)].map((other) => [other]), [[term[0], !term[1]]]]) ? kept : [...kept, term]),
				[]
			);
			if (terms.length === 0) {
				picks.push(ret(str(entry.path)));
				settled = true;
				break;
			}
			picks.push(when(and(terms.map(([hold, value]) => (value ? holds[hold]! : not(holds[hold]!)))), ret(str(entry.path))));
			ruledOut.push(terms.map(([hold, value]): HoldTerm => [hold, !value]));
		}
		pathFunctions.push(constant(name, lambda(block(...body, ...picks, ...(settled ? [] : [ret(id('undefined'))])), 'node')));
	};
	const cases = Object.entries(input.entries)
		.map(([kind, entries]) => [Number(kind), entries] as const)
		.filter(([, entries]) => entries.length > 0)
		.sort(([a], [b]) => a - b)
		.map(([kind, entries]) => {
			const name = `pathOf${kind}`;
			pathFunctionOf(name, kind, entries);
			const decided = entries.flatMap((entry, i) => (entry.kindId ? [[entry, i] as const] : []));
			if (decided.length > 0) {
				const position = new Map(decided.map(([, i], at) => [i, at]));
				pathFunctionOf(
					`pathOfId${kind}`,
					kind,
					decided.map(([entry]) => ({ ...entry, refinedBy: entry.refinedBy.flatMap((j) => (position.has(j) ? [position.get(j)!] : [])) }))
				);
			}
			return t.switchCase({ labels: num(kind), statements: [ret(call(id(name), id('node')))] });
		});

	const fixed = () => id('fixedText');
	const spread = (entries: Expression) => t.spreadElement(entries);
	const strings = (texts: readonly string[]) => t.array(...texts.map(str));
	const numbers = (values: readonly number[]) => t.array(...values.map(num));
	type Member = Parameters<typeof objectOf>[0][number];
	const object = (...members: Member[]) => objectOf(members);
	const pair = (name: string, held: Expression) => t.pair({ key: /^[A-Za-z_$][\w$]*$/.test(name) ? name : str(name), value: held });
	const heldOrEmpty = (name: string, held: string, value_: Expression) => ternary(binary(id(held), '===', id('undefined')), object(), object(pair(name, value_)));
	const optional = (name: string, held: string, value_: Expression) => spread(paren(heldOrEmpty(name, held, value_)));

	const unclaimedAt = (kind: number, at: string): Operand => binary(call(id(`pathOf${kind}`), id(at)), '===', id('undefined'));
	const itemKind = () => dot(id('item'), '$type');

	const heldKinds = new Set([...input.containers.flatMap((container) => (container.held.length > 0 ? [container.kind] : [])), ...input.arms.flatMap((arm) => arm.facts.map((fact) => fact.container))]);
	const { heldIn, keysIn, enteredBy, passesWhole, kindsReached, unreadInArm, unreadInContainer, unreadBeside } = seatReadsOf({
		folds: input.folds,
		...slotFacts,
		arms: input.arms.map(({ arm }) => arm),
		claimsOf: (kind) => input.entries[kind] ?? [],
		tellsText: (kind) => input.fixedText[kind] === undefined && input.meaning[kind]?.length !== 0 && !input.admitsOnlyWhitespace.includes(kind),
		readWhole: (kind) => heldKinds.has(kind)
	});

	const openers = new Map<string, string>();
	const openerFunctions: Statement[] = [];
	const opensNothing = new Set<string>();
	const openerOf = (pending: readonly PendingSeat[], possible: readonly number[], container?: number): string => {
		const cases = possible.flatMap((kind) => {
			const keys = heldIn(pending, kind) === 'always' ? [] : keysIn(pending, kind);
			if (keys.length > 1) throw new Error(`portable projection: kind ${kind} opens through ${keys.join(' and ')}, which the reader doesn't generate yet`);
			return keys.map((key) => {
				const through = pending.filter(({ containers }) => containers[0]?.key === key);
				const sets = !single(kind, key) ? [] : [...new Map(through.flatMap(({ containers }) => (containers[0]!.sets?.kind === kind ? [containers[0]!.sets] : [])).map((set) => [JSON.stringify(set), set] as const)).values()];
				return { kind, key, listed: !single(kind, key), sets, many: through.some(({ seat }) => seat.many === true), whole: kind !== container && passesWhole(pending, kind, key), inner: openerOf(enteredBy(pending, kind, key), slotFacts.kindsIn(kind, key)) };
			});
		});
		const direct = directSeatsOf(pending);
		const always = possible.filter((kind) => heldIn(pending, kind) === 'always');
		const claimed = possible.filter((kind) => heldIn(pending, kind) === 'claimed');
		const ids = direct.some((seat) => seat.kinds.length > 0);
		const texts = direct.some((seat) => seat.kinds.length === 0 && seat.leaf !== undefined);
		const every = always.length > 0 && always.length === possible.length;
		const memo = JSON.stringify([ids, texts, every || always, claimed, cases]);
		const known = openers.get(memo);
		if (known !== undefined) return known;
		const name = `open${openers.size}`;
		openers.set(memo, name);
		const openedBy = [
			...cases.map(({ kind, key, listed, sets, many, whole, inner }) => {
				const opened = listed && opensNothing.has(inner) ? call(value('listed'), directRead('item', kind, key), many ? t.true : t.false) : call(value('openedIn'), directRead('item', kind, key), id(inner), many ? t.true : t.false);
				return [kind, whole ? ternary(binary(opened, '===', value('unfit')), value('unfit'), id('item')) : sets.length === 0 ? opened : call(value('carry'), opened, id('item'), setsFunctionOf(sets))] as const;
			}),
			...claimed.filter((kind) => !cases.some((found) => found.kind === kind)).map((kind) => [kind, value('unfit')] as const)
		].sort(([a], [b]) => a - b);
		if (openedBy.length === 0) opensNothing.add(name);
		const isNumber = binary(t.unaryExpression({ operator: 'typeof', argument: id('item') }), '===', str('number'));
		const otherwise = texts ? ternary(binary(call(value('nodeText'), id('item')), '!==', id('undefined')), id('item'), value('unfit')) : value('unfit');
		const isHeld = and([call(value('isNode'), id('item')), ...(every ? [] : [paren(kindIn(itemKind(), always))])]);
		openerFunctions.push(
			constant(
				name,
				lambda(
					openedBy.length === 0 && !texts
						? ternary(or([...(ids ? [isNumber] : []), isHeld]), id('item'), value('unfit'))
						: block(
								...(ids ? [when(isNumber, ret(id('item')))] : []),
								when(not(call(value('isNode'), id('item'))), ret(value('unfit'))),
								...(always.length === 0 ? [] : [when(kindIn(itemKind(), always), ret(id('item')))]),
								...(openedBy.length === 0
									? [ret(otherwise)]
									: [t.switchStatement({ value: paren(itemKind()), body: t.switchBody(...openedBy.map(([kind, opened]) => t.switchCase({ labels: num(kind), statements: [ret(claimed.includes(kind) ? ternary(unclaimedAt(kind, 'item'), opened, id('item')) : opened)] })), t.switchDefault({ statements: [ret(otherwise)] })) })])
							),
					'item'
				)
			)
		);
		return name;
	};

	const unreads = new Map<string, string>();
	const unreadFunctions: Statement[] = [];
	const unreadOf = (cases: readonly UnreadCase[], accessor: string): string => {
		const untaken = cases.flatMap(({ kind, checks }) => (checks === undefined ? [kind] : []));
		const memo = JSON.stringify([cases, untaken.length === 0 ? null : accessor]);
		const known = unreads.get(memo);
		if (known !== undefined) return known;
		const name = `unread${unreads.size}`;
		unreads.set(memo, name);
		const passed = cases.flatMap(({ kind, checks, unlessClaimed }) => {
			if (checks === undefined) return [];
			const found = unreadSlot(checks, (from) => directRead('item', kind, from))!;
			return [t.switchCase({ labels: num(kind), statements: [ret(unlessClaimed === true ? ternary(unclaimedAt(kind, 'item'), found, id('undefined')) : found)] })];
		});
		const otherwise = untaken.length === 0 ? id('undefined') : ternary(and([paren(kindIn(itemKind(), untaken)), call(value('lostIn'), id('item'), t.false, id('meaningFacets'))]), str(accessor), id('undefined'));
		unreadFunctions.push(
			constant(name, lambda(passed.length === 0 ? otherwise : block(t.switchStatement({ value: paren(itemKind()), body: t.switchBody(...passed, t.switchDefault({ statements: [ret(otherwise)] })) })), 'item'))
		);
		return name;
	};
	const unreadSlot = (checks: readonly UnreadCheck[], read: (accessor: string) => Primary): Expression | undefined =>
		checks.reduceRight<{ readonly found: Expression; readonly chosen: boolean } | undefined>((otherwise, check) => {
			const at = read(check.accessor);
			if ('within' in check) {
				const found = call(value('unreadIn'), anchored(at, check.anchor), id(unreadOf(check.within, check.accessor)));
				return { found: otherwise === undefined ? found : binary(found, '??', otherwise.chosen ? paren(otherwise.found) : otherwise.found), chosen: false };
			}
			const test = 'lost' in check ? call(value('lostIn'), at, t.false, id('meaningFacets')) : call(value('severalIn'), at, ...(check.several === true ? [] : [lambda(kindIn(id('kind'), check.several), 'kind')]));
			return { found: ternary(test, str('lost' in check ? check.accessor : check.slot), otherwise?.found ?? id('undefined')), chosen: true };
		}, undefined)?.found;

	const setsFunctions = new Map<string, string>();
	const setsFunctionOf = (sets: readonly SetsEntry[]): Primary => {
		const key = JSON.stringify(sets);
		let name = setsFunctions.get(key);
		if (name === undefined) {
			name = `sets${setsFunctions.size}`;
			setsFunctions.set(key, name);
			const cases = [...new Set(sets.map((set) => set.kind))].sort((a, b) => a - b).map((kind) => {
				const own = sets.filter((set) => set.kind === kind);
				const body = own.reduceRight<Expression>(
					(otherwise, set) => (set.elements === undefined ? strings(set.modifiers) : ternary(kindIn(dot(id('element'), '$type'), set.elements), strings(set.modifiers), otherwise)),
					id('undefined')
				);
				return t.switchCase({ labels: num(kind), statements: [ret(body)] });
			});
			setsStatements.push(constant(name, lambda(block(t.switchStatement({ value: paren(dot(id('item'), '$type')), body: t.switchBody(...cases, t.switchDefault({ statements: [ret(id('undefined'))] })) })), 'item', 'element')));
		}
		return id(name);
	};

	const spellingOf = (route: Seated, found: Expression): Expression => {
		let spelled: Expression = id('held');
		const tokens = new Map(route.seats.flatMap((seat) => Object.entries(seat.tokens ?? {}).map(([text, kind]) => [kind, text] as const)));
		for (const [kind, text] of tokens) spelled = call(value('spelledToken'), spelled, num(kind), str(text));
		const leaves = [...new Set(route.seats.flatMap((seat) => (seat.pattern === undefined || (seat.texts ?? []).length === 0 ? [] : [seat.texts!.join(',')])))];
		if (leaves.length > 1) throw new Error(`portable projection: slot ${route.name} takes two different text leaves (${leaves.join(' and ')}), which the reader doesn't generate yet`);
		if (leaves.length === 1) spelled = call(value('leafText'), spelled, numbers(leaves[0]!.split(',').map(Number)));
		const contents = new Map(route.seats.flatMap((seat) => Object.entries(seat.contents ?? {})));
		for (const [kind, accessor] of contents) {
			const read = call(value('contentText'), id('held'), object(pair(kind, str(accessor))));
			spelled = input.arms.some((arm) => arm.kind === Number(kind))
				? ternary(and([call(value('isNode'), id('held')), binary(dot(id('held'), '$type'), '===', num(Number(kind))), unclaimedAt(Number(kind), 'held')]), read, spelled)
				: ternary(and([call(value('isNode'), id('held')), binary(dot(id('held'), '$type'), '===', num(Number(kind)))]), read, spelled);
		}
		const result = tokens.size === 0 && leaves.length === 0 && contents.size === 0 ? found : call(value('mapped'), found, lambda(spelled, 'held'));
		const part = route.seats.find((seat) => seat.part !== undefined)?.part;
		return part === undefined ? result : call(value('mapped'), result, lambda(ternary(binary(t.unaryExpression({ operator: 'typeof', argument: id('held') }), '===', str('string')), object(pair('$path', str(part)), pair('$value', id('held'))), id('held')), 'held'));
	};
	const displayOf = new Map(Object.entries(input.folds).flatMap(([kind, members]) => members.map((member) => [member, Number(kind)] as const)));
	const displaysOf = (kinds: readonly number[]): readonly number[] => [...new Set(kinds.map((kind) => displayOf.get(kind) ?? kind))];
	const admittedKinds = (kinds: readonly number[]): readonly number[] => [...new Set([...kinds, ...displaysOf(kinds)])];
	const seatedBy = (route: Seated, possible: readonly number[]): Expression => {
		const pending = pendingSeatsOf(route.seats);
		const opener = seatKeysOf(pending).length === 0 ? undefined : openerOf(pending, possible);
		return spellingOf(route, opener === undefined || opensNothing.has(opener) ? id('item') : call(value('openedOr'), id('item'), id(opener)));
	};

	const fittedOf = (route: PortableSlotRoute, held: string, possible: readonly number[], eachItem: boolean): Expression => {
		const opener = openerOf(pendingSeatsOf(route.seats), possible);
		const opens = (at: string): Expression => binary(call(id(opener), id(at)), '!==', value('unfit'));
		const isList = call(dot(id('Array'), 'isArray'), id(held));
		return paren(eachItem ? ternary(isList, call(dot(id(held), 'every'), lambda(opens('at'), 'at')), opens(held)) : or([isList, opens(held)]));
	};

	const hopsOf = (route: PortableSlotRoute, root: string, rootKind: number, prefix: string): { readonly statements: readonly Statement[]; readonly last: string } => {
		const statements: Statement[] = [];
		let last = root;
		let lastKind: number | undefined = rootKind;
		let list = false;
		for (let i = 0; i < route.steps.length; i++) {
			const step = route.steps[i]!;
			const name = `${prefix}_${i}`;
			if (kindsReading(step.key).length === 0) throw new Error(`portable projection: no kind reads the slot ${step.key} on the route of ${route.name || 'a preset'}, which the reader doesn't generate yet`);
			const known = !list && lastKind !== undefined && rowOf(lastKind, step.key) !== undefined;
			let reached: Expression = list
				? call(dot(id(last), 'flatMap'), lambda(anchored(call(value('asList'), call(readerOf(step.key), id('at'))), step.anchor), 'at'))
				: !known
					? call(readerOf(step.key), id(last))
					: last === root
						? slotRead(root, lastKind!, step.key)
						: ternary(call(value('isNode'), id(last)), directRead(last, lastKind!, step.key), id('undefined'));
			if (!list) reached = anchored(reached, step.anchor);
			const stated = i === route.steps.length - 1 ? route.seats.find((seat) => seat.presence === true) : undefined;
			if (stated !== undefined && list) throw new Error(`portable projection: ${step.key}, which only says whether its text is there, sits inside a list on the route of ${route.name}, which the reader doesn't generate yet`);
			if (stated !== undefined) reached = ternary(binary(paren(reached), '===', t.true), num(stated.kinds[0]!), id('undefined'));
			const kinds = step.kinds === undefined ? undefined : displaysOf(step.kinds);
			lastKind = kinds?.length === 1 ? kinds[0] : undefined;
			if (kinds !== undefined) {
				const admits = (held: string) => some(call(value('valueKinds'), id(held)), kindIn(id('kind'), kinds), 'kind');
				const whole = paren(reached);
				reached = list || step.many === true ? call(dot(call(value('asList'), whole), 'filter'), lambda(admits('at'), 'at')) : ternary(admits(`${name}_read`), id(`${name}_read`), id('undefined'));
				if (!(list || step.many === true)) statements.push(constant(`${name}_read`, whole));
			}
			statements.push(constant(name, reached));
			last = name;
			if (step.many === true) {
				list = true;
			}
		}
		return { statements, last };
	};

	const seatFns = new Map<string, string>();
	const seatStatements: Statement[] = [];
	const seatOf = (route: PortableSlotRoute, root: number): Primary => {
		const possible = kindsReached(root, route.steps);
		const key = JSON.stringify([route.seats, possible]);
		let name = seatFns.get(key);
		if (name === undefined) {
			name = `seat${seatFns.size}`;
			seatFns.set(key, name);
			seatStatements.push(constant(name, lambda(seatedBy(route, possible), 'item')));
		}
		return id(name);
	};
	const modeOf = (route: Seated): number => (route.seats.some((seat) => seat.text === true) ? 2 : 1);
	const reason = (name: string) => object(pair('reason', str(name)));
	const keep = (carry: Expression) => call(value('kept'), id('node'), carry, id('carried'));
	const foldMaps = new Map<string, string>();
	const foldFunctions: Statement[] = [];
	const foldOf = (route: Seated): Expression[] => {
		const admitted = new Set(route.seats.flatMap((seat) => seat.kinds));
		const redirects = Object.entries(input.folds).flatMap(([kind, members]) => {
			const member = admitted.has(Number(kind)) ? undefined : members.find((found) => admitted.has(found));
			return member === undefined ? [] : [[Number(kind), member] as const];
		});
		if (redirects.length === 0) return [];
		const key = JSON.stringify(redirects);
		let name = foldMaps.get(key);
		if (name === undefined) {
			name = `fold${foldMaps.size}`;
			foldMaps.set(key, name);
			foldFunctions.push(constant(name, lambda(redirects.reduceRight<Expression>((otherwise, [kind, member]) => ternary(binary(id('kind'), '===', num(kind)), num(member), otherwise), id('undefined')), 'kind')));
		}
		return [id(name)];
	};
	const readItem = (held: Expression, mode: number, route?: Seated) => call(id('read'), held, id('carried'), num(mode), ...(route === undefined ? [] : foldOf(route)));

	const setsStatements: Statement[] = [];
	const holders = [
		...input.arms.map(({ arm }) => ({ kind: arm.kind, routes: [...arm.slots, ...(arm.readOnly ?? [])] })),
		...input.containers.map((container) => ({ kind: container.kind, routes: [container, ...container.held] }))
	];
	const takenByHolders = (kind: number, accessor: string): boolean => {
		const holding = holders.filter(({ routes }) => routes.some((route) => route.seats.some((seat) => admittedKinds(seat.kinds).includes(kind))));
		const takes = ({ kind: holder, routes }: (typeof holding)[number]): boolean =>
			routes.some((route) => 'steps' in route && route.steps.some((step, i) => i > 0 && step.key === accessor && kindsReached(holder, route.steps.slice(0, i)).includes(kind)));
		const taking = holding.filter(takes);
		if (taking.length > 0 && taking.length < holding.length) throw new Error(`portable projection: some holders of kind ${kind} take its ${accessor} and some don't, which the reader doesn't generate yet`);
		return taking.length > 0;
	};
	const takenSlots = new Map<number, Map<string, Expression>>();
	const settableKinds = new Set(
		input.arms.flatMap((found) =>
			[...found.arm.slots, ...(found.arm.readOnly ?? [])].flatMap((route) => route.seats.flatMap((seat) => (seat.within?.at(-1)?.sets === undefined ? [] : (seat.within.at(-1)!.sets!.elements ?? seat.kinds))))
		)
	);
	const refusal = (code: EmitDiagnostic['code'], path: string, message: string): EmitDiagnostic => ({ code, module: 'src/portable/project.ts', path, message });
	const exclusive = (a: PortableSlotRoute, b: PortableSlotRoute): boolean => {
		const apart = a.steps.findIndex((step, i) => i < b.steps.length && step.key !== b.steps[i]!.key);
		return a.steps.slice(0, Math.max(apart, 0)).some((step, i) => {
			const other = b.steps[i]!;
			return [...a.steps.slice(0, i + 1), ...b.steps.slice(0, i + 1)].every((held) => held.many !== true) && step.kinds !== undefined && other.kinds !== undefined && !displaysOf(step.kinds).some((kind) => displaysOf(other.kinds!).includes(kind));
		});
	};
	const diagnostics: EmitDiagnostic[] = input.arms.some((arm) => arm.path === 'file' && arm.kind === input.root) ? [] : [refusal('portable-emit-no-root-arm', 'file', `no arm of the path file reads the root kind ${input.root} of ${input.grammar}, so a parse would not project to a file`)];
	const routeFunctions = new Map<string, string>();
	const routeStatements: Statement[] = [];

	type Fact = ProjectionArm['facts'][number];
	const states = (arm: ProjectionArm, fact: Fact): boolean =>
		fact.modifier === undefined || arm.readable.includes(fact.modifier) || !input.containers.some((container) => container.kind === fact.container && container.held.some((route) => route.name === fact.slot));
	const placedFunctions: Statement[] = [];
	const placedNames = new Map<string, string>();
	const placedOf = (kind: number, container: number, facts: readonly Fact[], stated: readonly number[] = facts.map((_, i) => i)): string => {
		const key = `${kind}_${container}:${stated.length === facts.length ? '' : stated.join(',')}`;
		const known = placedNames.get(key);
		if (known !== undefined) return known;
		const name = `placed${kind}_${container}${stated.length === facts.length ? '' : `_stated${placedNames.size}`}`;
		placedNames.set(key, name);
		const body: Statement[] = [];
		scoped(body, () => {
			const itemLists = new Map<string, string>();
			facts.forEach((fact, i) => {
				const slot = `${fact.slot}:${fact.items.slots[fact.container]}`;
				let items = itemLists.get(slot);
				if (items === undefined) {
					items = `${fact.slot}_items`;
					itemLists.set(slot, items);
					body.push(constant(items, itemsIn('container', fact.items, fact.container)));
				}
				scope!.list = items;
				const item = id('decoration');
				const free = facts.slice(0, i).map((_, j) => binary(id('position'), '!==', id(`index${j}`)));
				const same = fact.same === undefined ? [] : [call(value('sameText'), call(value('textsOf'), listOf(reachedBy(fact.same.item, undefined, 'decoration')), fixed()), call(value('textsOf'), listOf(reachedBy(fact.same.node, kind)), fixed()))];
				const holds = and([call(value('isNode'), item), ...free, paren(planOf(fact.test, { node: 'decoration' })), ...same]);
				const found = call(dot(id(items), 'findIndex'), lambda(holds, 'decoration', 'position'));
				const earlier = facts.flatMap((other, j) => (j < i && other.name === fact.name ? [binary(id(`index${j}`), '>=', num(0))] : []));
				const gates = [...(fact.own === undefined ? [] : [paren(planOf(fact.own, { node: 'node', kind }))]), ...(earlier.length === 0 ? [] : [not(paren(or(earlier)))])];
				body.push(constant(`index${i}`, gates.length === 0 ? found : ternary(and(gates), found, t.unaryExpression({ operator: '-', argument: num(1) }))));
				const spelled = fact.spelled === undefined || fact.same !== undefined ? t.array() : call(value('textsOf'), listOf(reachedBy([fact.spelled], undefined, 'decoration')), fixed());
				body.push(constant(`fact${i}`, call(value('factAt'), id(`index${i}`), lambda(spelled, 'position'))));
			});
			scope!.list = undefined;
			const holding = (indexes: readonly number[]): Operand => or(indexes.map((i) => binary(id(`index${i}`), '>=', num(0))));
			const telling = stated.map((i) => [facts[i]!, i] as const);
			const withPath = telling.flatMap(([fact, i]) => (fact.path === undefined ? [] : [[i, fact.path] as const]));
			const path = withPath.reduceRight<Expression>((otherwise, [i, found]) => ternary(binary(id(`index${i}`), '>=', num(0)), str(found), otherwise), id('undefined'));
			const names = [...new Set(telling.map(([fact]) => fact.name))];
			const at = object(
				...names.map((fact) => {
					const found = telling.flatMap(([other, i]) => (other.name === fact ? [id(`fact${i}`)] : []));
					const first = found.slice(1).reduce<Expression>((held_, next) => binary(held_, '??', next), found[0]!);
					return spread(paren(ternary(binary(paren(first), '===', id('undefined')), object(), object(pair(fact, first)))));
				})
			);
			const flagged = [...new Set(telling.flatMap(([fact]) => (fact.modifier === undefined ? [] : [fact.modifier])))];
			const lists = flagged.map((flag) => ternary(holding(telling.flatMap(([fact, i]) => (fact.modifier === flag ? [i] : []))), strings([flag]), t.array()));
			const flags = lists.length === 1 ? lists[0]! : t.array(...lists.map((list) => spread(paren(list))));
			const slots = [...new Set(telling.map(([fact]) => fact.slot))];
			const taken = object(...slots.map((slot) => pair(slot, call(dot(t.array(...telling.flatMap(([fact, i]) => (fact.slot === slot ? [id(`index${i}`)] : []))), 'filter'), lambda(binary(id('index'), '>=', num(0)), 'index')))));
			body.push(when(not(paren(holding(stated))), ret(id('undefined'))));
			body.push(ret(object(pair('path', path), pair('at', at), pair('modifiers', flags), pair('taken', taken))));
		});
		placedFunctions.push(constant(name, lambda(block(...body), 'node', 'container')));
		return name;
	};

	const armFunctions: Statement[] = [];
	const armNameOf = (arm: ProjectionArm): string => `${arm.path.replaceAll('.', '_')}$${arm.kind}${arm.pick === undefined ? '' : `$picked${input.arms.filter((other) => other.path === arm.path && other.kind === arm.kind && other.pick !== undefined).indexOf(arm)}`}`;
	const picksArm = (found: ProjectionArm): Expression => {
		const { slot, texts } = found.pick!;
		const steps = found.arm.slots.find((route) => route.name === slot)?.steps;
		if (steps?.length !== 1) throw new Error(`portable projection: ${found.path} picks kind ${found.kind}'s arm by ${slot}, which no one slot of that kind holds`);
		return call(value('textIsOneOf'), call(value('valueText'), slotRead('node', found.kind, steps[0]!.key), fixed()), t.array(...texts.map(str)));
	};
	interface Closer {
		readonly kind: number;
		readonly facet: string;
		readonly reads: number;
	}
	const closersOf = (kind: number, route: Seated): readonly Closer[] =>
		(input.tokens[kind] ?? []).length === 0 ? [] : Object.entries(input.contentTokens).flatMap(([token, held]) => (route.seats.some((seat) => seat.kinds.includes(held.reads)) ? [{ kind: Number(token), ...held }] : []));
	const closerTextsOf = (kind: number, closers: readonly Closer[]) =>
		call(value('closerTexts'), t.array(...input.tokens[kind]!.map((accessor) => spread(call(value('asList'), slotRead('node', kind, accessor))))), object(...closers.map((closer) => pair(String(closer.kind), str(closer.facet)))));
	const closerRead = (closer: Closer, route: Seated): Expression => {
		if (route.seats.some((seat) => seat.text === true || (seat.kinds.includes(closer.reads) && seat.texts?.includes(closer.reads) === true))) return id('text');
		const paths = [...new Set(input.arms.flatMap((found) => (found.kind === closer.reads && found.textBuilt ? [found.path] : [])))];
		if (paths.length !== 1) throw new Error(`portable projection: a closer's text reads as kind ${closer.reads}, which ${paths.length} paths build from a text, so the reader doesn't generate it yet`);
		return paren(object(pair('$path', str(paths[0]!)), pair('$value', id('text'))));
	};
	const restFacets = new Map<string, string>();
	const restStatements: Statement[] = [];
	const meaningWithout = (closers: readonly Closer[]): Primary => {
		if (closers.length === 0) return id('meaningFacets');
		const key = closers.map((closer) => closer.kind).join('_');
		let name = restFacets.get(key);
		if (name === undefined) {
			name = `meaningFacets_${key}`;
			restFacets.set(key, name);
			restStatements.push(constant(name, facetsOf(Object.fromEntries(Object.entries(input.meaning).map(([kind, facets]) => [kind, facets.filter((facet) => !closers.some((closer) => closer.kind === Number(kind) && closer.facet === facet))])))));
		}
		return id(name);
	};
	function facetsOf(meaning: ProjectionEmitInput['meaning']) {
		return object(...Object.entries(meaning).map(([kind, facets]) => pair(kind, strings(facets))));
	}
	function seatedValue(from: Expression, route: PortableSlotRoute, root: number): Expression {
		return call(value('slotValue'), from, seatOf(route, root), (route.list ?? route.multiple) ? t.true : t.false, route.list === false ? t.false : t.true, route.seats.some((held) => held.many === true && held.within === undefined) ? t.true : t.false);
	}

	const written = new Set<string>();
	for (const arm of input.arms) {
		if (written.has(armNameOf(arm))) continue;
		written.add(armNameOf(arm));
		const body: Statement[] = [];
		scoped(body, () => compileArm(arm, body));
		armFunctions.push(constant(armNameOf(arm), lambda(block(...body), 'node', 'held', 'placed', 'carried', 'mode', 'extra')));
	}

	function compileArm(arm: ProjectionArm, body: Statement[]): void {
		const built = arm.arm;
		if (built.text !== undefined) {
			body.push(ret(str(built.text)));
			return;
		}
		const routes = [...built.slots, ...(built.readOnly ?? [])];
		built.presets.forEach((preset, i) => {
			const end = preset.steps.at(-1)!;
			const holders = kindsReading(end.key);
			if ((preset.text === undefined && preset.kind === undefined) || end.mounted !== undefined || (holders.length > 0 && !holders.some((kind) => single(kind, end.key)))) return;
			const { statements, last } = hopsOf({ name: '', steps: preset.steps, multiple: false, seats: [] }, 'node', arm.kind, `preset${i}`);
			const text = `preset${i}_text`;
			const contradicts =
				preset.text === undefined
					? some(call(value('valueKinds'), id(last)), binary(id('kind'), '!==', num(preset.kind!)), 'kind')
					: binary(binary(id(text), '!==', id('undefined')), '&&', not(call(dot(strings(preset.among ?? [preset.text]), 'includes'), id(text))));
			body.push(...statements);
			if (preset.text !== undefined) body.push(constant(text, textOf(id(last))));
			body.push(when(binary(not(call(dot(id('Array'), 'isArray'), id(last))), '&&', paren(contradicts)), ret(keep(reason('preset')))));
		});
		if (built.carriesNode === true) {
			body.push(ret(keep(reason('text'))));
			return;
		}
		if (built.literal !== undefined) {
			body.push(ret(object(pair('$path', str(arm.path)), ...(built.literal.value === undefined ? [] : [pair('$value', typeof built.literal.value === 'boolean' ? (built.literal.value ? t.true : t.false) : num(built.literal.value))]))));
			return;
		}
		if (built.scalar === undefined && input.arms.some((other) => other.path === arm.path && other.arm.scalar !== undefined) && !input.arms.some((other) => other.path === arm.path && other.kind === arm.kind && other.arm.scalar !== undefined)) {
			body.push(ret(keep(reason('scalar'))));
			return;
		}
		if (built.content !== undefined) {
			const content = built.content;
			const { statements, last } = hopsOf(content, 'node', arm.kind, 'content');
			body.push(...statements);
			const closers = closersOf(arm.kind, content);
			const present = call(value('presentValue'), id(last));
			const opened = seatKeysOf(pendingSeatsOf(content.seats)).length === 0 ? present : seatedValue(present, content, arm.kind);
			const texts = call(dot(call(value('asList'), opened), 'map'), lambda(call(value('valueText'), id('item'), fixed()), 'item'));
			body.push(constant('content_texts', closers.length === 0 ? texts : t.array(spread(texts), spread(closerTextsOf(arm.kind, closers)))));
			body.push(ret(ternary(call(dot(id('content_texts'), 'every'), lambda(binary(id('text'), '!==', id('undefined')), 'text')), object(pair('$path', str(arm.path)), pair('$value', call(dot(id('content_texts'), 'join'), str('')))), keep(reason('text')))));
			return;
		}
		const spelledText = (text: Expression) => call(value('spelledText'), id('node'), text, id('mode'), arm.textBuilt ? t.true : t.false, str(arm.path), id('carried'));
		if (built.scalar === undefined) {
			body.push(constant('own', call(value('nodeText'), id('node'))));
			body.push(when(binary(id('own'), '!==', id('undefined')), ret(spelledText(id('own')))));
			if (routes.length === 0 && (built.seated !== undefined || arm.textBuilt)) {
				body.push(ret(spelledText(call(value('valueText'), id('node'), fixed()))));
				return;
			}
		}
		const allNames = [...new Set(routes.map((route) => route.name))];
		const fallbackRoutes = input.arms
			.filter((other) => other.path === arm.path && other.kind !== arm.kind && input.folds[arm.kind]?.includes(other.kind) === true)
			.flatMap((other) => [...other.arm.slots, ...(other.arm.readOnly ?? [])])
			.filter((route) => allNames.includes(route.name));
		const fallbackSet = new Set<PortableSlotRoute>(fallbackRoutes);
		const hasFallback = fallbackRoutes.length > 0;
		const routeMembers: RouteMember[] = [];
		const absent: Operand[] = [];
		const afterLeader = (name: string, leader: string | undefined): Expression =>
			leader === undefined || !allNames.includes(leader)
				? id(`${name}_seated`)
				: ternary(and([binary(id(`${leader}_seated`), '!==', id('undefined')), call(dot(id('Array'), 'isArray'), id(`${name}_seated`))]), call(dot(id(`${name}_seated`), 'slice'), num(1)), id(`${name}_seated`));
		const yieldsArray = (route: PortableSlotRoute): boolean => route.list !== false && (route.list === true || holdsList(route));
		const joinedNames = new Set(
			allNames.filter((name) => {
				const own = [...routes, ...fallbackRoutes].filter((route) => route.name === name);
				return own.some((route) => route.split !== undefined) || own.some((route, i) => own.slice(i + 1).some((other) => yieldsArray(route) && yieldsArray(other) && route.anchored === undefined && other.anchored === undefined && reachApart(route, other) && !exclusive(route, other)));
			})
		);
		const section = (names: readonly string[], body: Statement[], routeMembers: RouteMember[], absent: Operand[], inlined: boolean) => {
			const collected = new Map(names.map((name) => [name, [...routes, ...fallbackRoutes].filter((route) => route.name === name)] as const));
			const owned = new Map(names.map((name) => [name, [...collected.get(name)!].sort((a, b) => b.steps.length - a.steps.length)] as const));
			const isFallback = (name: string, i: number): boolean => fallbackSet.has(owned.get(name)![i]!);
			const candidateOf = (name: string, i: number, into: Statement[] = body): Expression => {
				const route = owned.get(name)![i]!;
				const { statements, last } = hopsOf(route, 'node', arm.kind, `${name}${i}`);
				into.push(...statements);
				const reads = route.reads;
				const admits = (held: Expression) => some(call(value('valueKinds'), held), kindIn(id('kind'), reads!), 'kind');
				const filtered = reads === undefined ? id(last) : call(dot(call(value('asList'), id(last)), 'filter'), lambda(or([admits(id('at')), admits(call(seatOf(route, arm.kind), id('at')))]), 'at'));
				const present = call(value('presentValue'), filtered);
				return route.emptyContainer === true ? ternary(and([call(dot(id('Array'), 'isArray'), filtered), binary(dot(filtered, 'length'), '===', num(0))]), t.array(), present) : present;
			};
			const defined = (id_: string) => binary(id(id_), '!==', id('undefined'));
			const candidates = new Map(names.map((name) => [name, owned.get(name)!.map((_, i) => (isFallback(name, i) ? undefined : candidateOf(name, i)))] as const));
			const choosers = new Map<string, (held: (i: number) => Expression) => Expression>();
			const several = hasFallback ? [...names] : names.filter((name) => owned.get(name)!.length > 1 || joinedNames.has(name));
			if (several.length > 0) {
				const fitOf = (name: string, i: number): Statement => constant(`${name}_f${i}`, and([defined(`${name}_c${i}`), fitsIn(name, i)])!);
				const fitsIn = (name: string, i: number): Expression => {
					const route = owned.get(name)![i]!;
					return fittedOf(route, `${name}_c${i}`, kindsReached(arm.kind, route.steps), hasFallback);
				};
				const mainOf = (name: string): number[] => owned.get(name)!.flatMap((_, i) => (isFallback(name, i) ? [] : [i]));
				names.forEach((name) => mainOf(name).forEach((i) => body.push(constant(`${name}_c${i}`, candidates.get(name)![i]!))));
				if (hasFallback) {
					names.forEach((name) => mainOf(name).forEach((i) => body.push(fitOf(name, i))));
					const stranded = names.map((name) => and([or(mainOf(name).map((i) => defined(`${name}_c${i}`))), not(paren(or(mainOf(name).map((i) => id(`${name}_f${i}`)))))]));
					body.push(constant('fallback_need', or(stranded)));
					const lazy: Statement[] = [];
					const lazyCandidates = names.flatMap((name) => owned.get(name)!.flatMap((_, i) => (isFallback(name, i) ? [pair(`${name}_c${i}`, candidateOf(name, i, lazy))] : [])));
					const unit = t.arrowFunction.callSignature({ parameters: t.formalParameters(), body: block(...lazy, ret(object(...lazyCandidates))) });
					body.push(constant('fallback', ternary(id('fallback_need'), call(paren(unit)), id('undefined'))));
					names.forEach((name) => owned.get(name)!.forEach((_, i) => isFallback(name, i) && body.push(constant(`${name}_c${i}`, ternary(binary(id('fallback'), '===', id('undefined')), id('undefined'), dot(id('fallback'), `${name}_c${i}`))))));
				}
				for (const name of several) owned.get(name)!.forEach((_, i) => (hasFallback && !isFallback(name, i) ? undefined : body.push(fitOf(name, i))));
				for (const name of names) {
					const count = owned.get(name)!.length;
					const unfitted = Array.from({ length: count }, (_, i) => i).sort((a, b) => collected.get(name)!.indexOf(owned.get(name)![a]!) - collected.get(name)!.indexOf(owned.get(name)![b]!));
					const passes = [...(several.includes(name) ? Array.from({ length: count }, (_, i) => [true, i] as const) : []), ...unfitted.map((i) => [false, i] as const)];
					const choose = (held: (i: number) => Expression) =>
						passes.reduceRight<Expression>(
							(otherwise, [fitted, i]) => ternary(and([defined(`${name}_c${i}`), ...(fitted ? [id(`${name}_f${i}`)] : [])]), held(i), otherwise),
							id('undefined')
						);
					choosers.set(name, choose);
					if (inlined || owned.get(name)!.length === 1) body.push(constant(`${name}_value`, choose((i) => id(`${name}_c${i}`))));
				}
			} else for (const name of names) body.push(constant(`${name}_value`, candidates.get(name)![0]!));
			for (const name of names) {
				const own = owned.get(name)!;
				const lead = own.find((route) => !fallbackSet.has(route)) ?? own[0]!;
				if (inlined || own.length === 1) absent.push(binary(id(`${name}_value`), '===', id('undefined')));
				const listed = lead.list ?? lead.multiple;
				const apart = own.some((route) => route.emptyContainer === true);
				const seatedOf = (route: PortableSlotRoute, from: string): Expression => {
					const wholly = seatedValue(id(from), route, arm.kind);
					return ternary(binary(id(from), '===', id('undefined')), id('undefined'), apart ? ternary(and([call(dot(id('Array'), 'isArray'), id(from)), binary(dot(id(from), 'length'), '===', num(0))]), id(from), wholly) : wholly);
				};
				if (own.length > 1 || joinedNames.has(name)) {
					if (inlined) {
						own.forEach((route, i) => body.push(constant(`${name}_s${i}`, seatedOf(route, `${name}_c${i}`))));
						body.push(constant(`${name}_seated`, choosers.get(name)!((i) => id(`${name}_s${i}`))));
					} else {
						body.push(constant(`${name}_at`, choosers.get(name)!((i) => num(i))));
						body.push(constant(`${name}_seated`, own.reduceRight<Expression>((otherwise, route, i) => ternary(binary(id(`${name}_at`), '===', num(i)), seatedOf(route, `${name}_c${i}`), otherwise), id('undefined'))));
					}
				} else body.push(constant(`${name}_seated`, seatedOf(own[0]!, `${name}_value`)));
				const picked = (route: PortableSlotRoute): Expression => readItem(afterLeader(name, route.anchored), modeOf(route), route);
				const alone = joinedNames.has(name) ? own.reduceRight<Expression>((otherwise, route, k) => (route.split === undefined ? ternary(binary(id(`${name}_at`), '===', num(k)), picked(route), otherwise) : otherwise), id('undefined')) : picked(lead);
				const listing = joinedNames.has(name) ? own.some((route) => (route.list ?? route.multiple) === true) : listed;
				const held = listing && !apart ? ternary(binary(id(`${name}_seated`), '===', id('undefined')), t.array(), alone) : alone;
				if (!joinedNames.has(name)) {
					routeMembers.push(listing && !apart ? { name, held } : { name, seated: `${name}_seated`, held });
					continue;
				}
				const stated = collected.get(name)!.map((route) => own.indexOf(route));
				body.push(constant(`${name}_at`, choosers.get(name)!((i) => num(i))));
				own.forEach((route, k) => {
					const before = own.slice(0, k).flatMap((other, j) => (reachApart(other, route) ? [] : [not(id(`${name}_t${j}`))]));
					const holds = [id(`${name}_f${k}`), call(dot(id('Array'), 'isArray'), id(`${name}_s${k}`)), ...before];
					body.push(constant(`${name}_t${k}`, route.anchored === undefined ? and(holds) : t.false));
				});
				body.push(constant(`${name}_j`, own.reduceRight<Expression>((otherwise, _, k) => ternary(binary(id(`${name}_at`), '===', num(k)), id(`${name}_t${k}`), otherwise), t.false)));
				const part = (k: number): Expression => ternary(and([id(`${name}_flat`), id(`${name}_p${k}`)]), readItem(id(`${name}_s${k}`), modeOf(own[k]!), own[k]), id('undefined'));
				stated.forEach((k) => {
					body.push(constant(`${name}_p${k}`, ternary(id(`${name}_j`), id(`${name}_t${k}`), binary(id(`${name}_at`), '===', num(k)))));
				});
				const sizes = stated.map((k) => paren(ternary(id(`${name}_p${k}`), num(1), num(0))));
				const splitAt = own.flatMap((route, k) => (route.split === undefined ? [] : [k]));
				body.push(constant(`${name}_flat`, and([binary(id(`${name}_at`), '!==', id('undefined')), or([binary(sizes.reduce<Expression>((sum, size) => binary(sum, '+', size), num(0)), '>', num(1)), ...splitAt.map((k) => binary(id(`${name}_at`), '===', num(k)))])])));
				const inner: Statement[] = [];
				stated.forEach((k) => inner.push(constant(`${name}_i${k}`, part(k))));
				inner.push(constant(`${name}_flatItems`, call(dot(t.array(...stated.map((k) => binary(id(`${name}_i${k}`), '??', t.array()))), 'flat'))));
				const joinedHeld = ternary(id(`${name}_flat`), id(`${name}_flatItems`), held);
				const lengthOf = (k: number): Expression => paren(ternary(binary(id(`${name}_i${k}`), '===', id('undefined')), num(0), ternary(call(dot(id('Array'), 'isArray'), id(`${name}_i${k}`)), dot(id(`${name}_i${k}`), 'length'), num(1))));
				const counted = stated.filter((k) => own[k]!.split !== undefined);
				const keys = [...new Set(counted.map((k) => own[k]!.split!))];
				for (const key of keys)
					inner.push(
						constant(
							`${name}_split_${key}`,
							stated.reduceRight<Expression>((otherwise, k, at) => (own[k]!.split !== key ? otherwise : ternary(and([id(`${name}_flat`), id(`${name}_p${k}`), ...stated.slice(0, at).flatMap((j) => (own[j]!.split === undefined ? [] : [not(id(`${name}_p${j}`))]))]), stated.slice(0, at).reduce<Expression>((sum, j) => binary(sum, '+', lengthOf(j)), num(0)), otherwise)), id('undefined'))
						)
					);
				const always = listing && !apart;
				const read =
					keys.length === 0 && !always
						? heldOrEmpty(name, `${name}_seated`, joinedHeld)
						: object(always ? pair(name, joinedHeld) : optional(name, `${name}_seated`, joinedHeld), ...keys.map((key) => optional(key, `${name}_split_${key}`, id(`${name}_split_${key}`))));
				const unit = t.arrowFunction.callSignature({ parameters: t.formalParameters(), body: block(...inner, ret(read)) });
				routeMembers.push({ name, held: call(paren(unit)), whole: true });
			}
		};
		const heldOwners = (name: string) => routes.filter((route) => route.name === name);
		const inline = built.scalar !== undefined || hasFallback || joinedNames.size > 0;
		if (inline) section(allNames, body, routeMembers, absent, true);
		else {
			for (const name of allNames) {
				rootFacts = [];
				rootKindNow = arm.kind;
				const fnBody: Statement[] = [];
				scoped(fnBody, () => {
					section([name], fnBody, [], [], false);
					fnBody.push(ret(id(`${name}_seated`)));
				});
				const key = JSON.stringify([heldOwners(name), heldOwners(name).map((route) => kindsReached(arm.kind, route.steps)), rootFacts]);
				rootFacts = undefined;
				let fn = routeFunctions.get(key);
				if (fn === undefined) {
					fn = `route${routeFunctions.size}`;
					routeFunctions.set(key, fn);
					routeStatements.push(constant(fn, lambda(block(...fnBody), 'node')));
				}
				body.push(constant(`${name}_seated`, call(id(fn), id('node'))));
				const own = heldOwners(name).sort((a, b) => b.steps.length - a.steps.length);
				const listed = own[0]!.list ?? own[0]!.multiple;
				const apart = own.some((route) => route.emptyContainer === true);
				const items = afterLeader(name, own[0]!.anchored);
				routeMembers.push(listed && !apart ? { name, held: ternary(binary(id(`${name}_seated`), '===', id('undefined')), t.array(), readItem(items, modeOf(own[0]!), own[0])) } : { name, seated: `${name}_seated`, held: readItem(items, modeOf(own[0]!), own[0]) });
			}
		}
		if (built.scalar !== undefined) {
			const digits = built.digits;
			const big = built.scalar === 'bigint';
			const numeric = built.numeric;
			const text: Expression =
				numeric === undefined
					? call(value('valueText'), id('node'), fixed())
					: Array.isArray(numeric)
						? call(value('joinedText'), t.array(...numeric.map((key) => call(value('valueText'), slotRead('node', arm.kind, key), fixed()))))
						: str('');
			const part = (key: string | undefined): Expression => (key === undefined ? id('undefined') : call(value('valueText'), slotRead('node', arm.kind, key), fixed()));
			const scalar =
				numeric !== undefined && isDecimalParts(numeric)
					? call(value('decimalFrom'), part(numeric.integer), part(numeric.fraction), part(numeric.exponent), part(numeric.exponentSign))
					: built.scalar === 'float'
						? call(value('floatFrom'), text)
						: digits === undefined
							? id('undefined')
							: call(value('integerFrom'), text, num(digits.base), str(digits.affix), big ? t.true : t.false);
			body.push(constant('scalar', scalar));
			body.push(when(binary(id('scalar'), '===', id('undefined')), ret(keep(reason('scalar')))));
			const scalarStructure = ret(object(pair('$path', str(arm.path)), pair('$value', id('scalar'))));
			if (absent.length === 0) {
				body.push(scalarStructure);
				return;
			}
			body.push(when(and(absent), scalarStructure));
		}
		const placedFlags = binary(id('placed'), '===', id('undefined'));
		const spelledFlags = (flag: string) => call(dot(paren(ternary(placedFlags, t.array(), dot(id('placed'), 'modifiers'))), 'includes'), str(flag));
		const facts = arm.facts.filter((fact) => states(arm, fact));
		const flagNames = [...new Set([...Object.keys(arm.modifiers), ...facts.flatMap((fact) => (fact.modifier === undefined ? [] : [fact.modifier]))])];
		const setBy = (flag: string): Operand => {
			const plan = arm.modifiers[flag];
			return or([...(plan === undefined ? [] : [paren(planOf(plan, { node: 'node', kind: arm.kind }))]), ...(facts.some((fact) => fact.modifier === flag) ? [spelledFlags(flag)] : [])]);
		};
		const flagList = (names: readonly string[], tail: readonly Expression[] = []): Expression => {
			const items = [
				...names.flatMap((flag) => {
					const test = setBy(flag);
					const known = constantOf(test);
					if (known === false) return [];
					const plain = known === true ? strings([flag]) : ternary(test, strings([flag]), t.array());
					return [{ plain, element: known === true ? str(flag) : spread(paren(plain)) }];
				}),
				...tail.map((plain) => ({ plain, element: spread(paren(plain)) }))
			];
			return items.length === 1 ? items[0]!.plain : t.array(...items.map((item) => item.element));
		};
		const unbuilt = flagNames.filter((flag) => !arm.readable.includes(flag) && !input.arms.some((other) => other.kind === arm.kind && other.arm.modifiers[flag]?.template !== undefined));
		if (unbuilt.length > 0) {
			body.push(constant('unreadable', flagList(unbuilt)));
			body.push(when(binary(dot(id('unreadable'), 'length'), '>', num(0)), ret(keep(object(pair('reason', str('modifiers')), pair('modifiers', id('unreadable')))))));
		}
		const flagged = arm.readable.filter((flag) => flagNames.includes(flag));
		const flagged_ = (flag: string) => flagged.includes(flag);
		const settable = settableKinds.has(arm.kind);
		if (flagged.length > 0 || settable) body.push(constant('flags', flagList(flagged, settable ? [binary(id('extra'), '??', t.array())] : [])));
		const members: Member[] = [pair('$path', str(arm.path))];
		if (flagged.length > 0 || settable) members.push(spread(paren(ternary(binary(dot(id('flags'), 'length'), '===', num(0)), object(), object(pair('$modifiers', id('flags')))))));
		if (facts.length > 0) members.push(spread(paren(ternary(placedFlags, object(), object(pair('$at', dot(id('placed'), 'at')))))));
		if (built.scalar !== undefined) members.push(pair('$value', id('scalar')));
		for (const name of built.when.flatMap((test) => ('empty' in test ? test.empty : []))) members.push(pair(name, t.array()));
		const closing = [...new Map(routes.map((route) => [route.name, { route, closers: closersOf(arm.kind, route) }] as const)).values()].filter(({ closers }) => closers.length > 0);
		const closed = closing.flatMap(({ closers }) => closers);
		for (const { route, closers } of closing) {
			const at = routeMembers.findIndex((member) => member.name === route.name);
			const member = routeMembers[at]!;
			if (closing.length > 1 || closers.length > 1 || member.whole === true || member.seated !== undefined) throw new Error(`portable projection: ${arm.path} reads a closer's text into ${route.name}, which is not its one list, so the reader doesn't generate it yet`);
			body.push(constant('closers', closerTextsOf(arm.kind, closers)));
			routeMembers[at] = { name: member.name, held: ternary(binary(dot(id('closers'), 'length'), '===', num(0)), member.held, t.array(spread(paren(member.held)), spread(call(dot(id('closers'), 'map'), lambda(closerRead(closers[0]!, route), 'text'))))) };
		}
		for (const member of routeMembers) {
			if (member.whole === true) members.push(spread(member.held));
			else if (member.seated === undefined) members.push(pair(member.name, member.held));
			else members.push(optional(member.name, member.seated, member.held));
		}
		for (const test of built.when) if ('spelled' in test) members.push(pair(test.spelled, test.list === true ? strings([test.value]) : str(test.value)));
		body.push(constant('structure0', object(...members)));
		const templates = arm.readable.flatMap((flag) => (built.modifiers[flag]?.template === undefined ? [] : [[flag, built.modifiers[flag]!.template!] as const]));
		templates.forEach(([flag, template], i) =>
			body.push(
				constant(
					`structure${i + 1}`,
					ternary(
						call(dot(id('flags'), 'includes'), str(flag)),
						call(value('templated'), id(`structure${i}`), str(template.slot), regexOf(t, { source: template.match, flags: 'u' }), strings(template.holes), str(flag)),
						id(`structure${i}`)
					)
				)
			)
		);
		const readKeys = armReadsSlots(built);
		const blank = (accessor: string): boolean => {
			const kinds = slotFacts.kindsIn(arm.kind, accessor);
			return kinds.length > 0 && kinds.every((kind) => input.admitsOnlyWhitespace.includes(kind));
		};
		const candidates = (input.querySlots[arm.kind] ?? []).map(([accessor]) => accessor).filter((accessor) => !readKeys.has(accessor) && !arm.tested.base.includes(accessor) && !blank(accessor));
		const passed = unreadSlot(unreadInArm(arm.path, built, fallbackRoutes), (accessor) => slotRead('node', arm.kind, accessor));
		if (candidates.length > 0 || passed !== undefined) {
			const lost = candidates.reduceRight<Expression>((otherwise, accessor) => {
				const meaning = input.tokens[arm.kind]?.includes(accessor) === true ? meaningWithout(closed) : id('meaningFacets');
				const lostFrom = (slot: Primary): Expression => call(value('lostIn'), slot, arm.tested.others.includes(accessor) ? t.true : t.false, meaning);
				if (takenByHolders(arm.kind, accessor)) {
					takenSlots.set(arm.kind, (takenSlots.get(arm.kind) ?? new Map<string, Expression>()).set(accessor, lostFrom(directRead('node', arm.kind, accessor))));
					return otherwise;
				}
				const test = lostFrom(slotRead('node', arm.kind, accessor));
				const flagged = Object.entries(arm.tested.byModifier).flatMap(([flag, slots]) => (slots.includes(accessor) && flagNames.includes(flag) && flagged_(flag) ? [flag] : []));
				return ternary(flagged.length === 0 ? test : and([test, ...flagged.map((flag) => not(call(dot(id('flags'), 'includes'), str(flag))))]), str(accessor), otherwise);
			}, passed ?? id('undefined'));
			if (passed !== undefined || candidates.some((accessor) => takenSlots.get(arm.kind)?.has(accessor) !== true)) {
				body.push(constant('unread', lost));
				body.push(when(binary(id('unread'), '!==', id('undefined')), ret(keep(object(pair('reason', str('unread')), pair('slot', id('unread')))))));
			}
		}
		if (arm.heldSlots.length === 0) {
			body.push(ret(id(`structure${templates.length}`)));
			return;
		}
		if (input.containers.some((container) => container.kinds.includes(arm.kind) && container.held.some((route) => arm.heldSlots.includes(route.name)) && !container.held.every((route) => arm.heldSlots.includes(route.name))))
			throw new Error(`portable projection: ${arm.path} states only some slots of its container, which the reader doesn't generate yet`);
		body.push(ret(call(value('withHeld'), id(`structure${templates.length}`), id('held'), ternary(placedFlags, id('undefined'), dot(id('placed'), 'taken')), lambda(readItem(id('item'), 1), 'item'))));
	}

	const opaqueMessage = (named: Expression): Expression =>
		binary(binary(binary(str(`portable read: ${input.grammar}'s `), '+', named), '+', str(' token ')), '+', binary(call(dot(id('JSON'), 'stringify'), dot(id('node'), '$verbatim')), '+', str(' reads verbatim, but the grammar writes it as its own rule, which is its interior, so its text cannot fail it: a defect in the interior read')));
	const opaqueError = (name: string | undefined) => t.throwStatement(t.newExpression({ callee: 'Error', arguments: t.arguments(opaqueMessage(name === undefined ? binary(str('kind '), '+', dot(id('node'), '$type')) : str(name))) }));
	const verbatim = () => binary(t.unaryExpression({ operator: 'typeof', argument: dot(id('node'), '$verbatim') }), '===', str('string'));
	const containerFunctions: Statement[] = [];
	const containerKinds = new Set(input.containers.flatMap(({ kind }) => (heldKinds.has(kind) ? [kind] : [])));
	const kindsAlone = input.containers.flatMap(({ kind }) => (heldKinds.has(kind) ? [] : [kind])).sort((a, b) => a - b);
	for (const container of input.containers) {
		const body: Statement[] = [];
		const unwrapping: Seated = { name: container.key, seats: container.seats };
		scoped(body, () => {
			if (input.tokens[container.kind] === undefined) body.push(when(verbatim(), opaqueError(input.kindNames[container.kind] ?? `kind ${container.kind}`)));
			const element: Primary = input.hoisted[container.kind]?.includes(container.key) === true ? slotRead('node', container.kind, container.key) : id('element');
			if (input.hoisted[container.kind]?.includes(container.key) !== true) body.push(constant('element', t.subscriptExpression({ object: call(value('accessedValues'), id('node'), str(container.key)), index: num(0) })));
			const held = container.held.map((route) => {
				const { statements, last } = hopsOf(route, 'node', container.kind, `held_${route.name}`);
				body.push(...statements);
				const raw = call(value('presentValue'), id(last));
				const seated = ternary(binary(raw, '===', id('undefined')), id('undefined'), call(value('slotValue'), raw, seatOf(route, container.kind), (route.list ?? route.multiple) ? t.true : t.false, route.list === false ? t.false : t.true, t.false));
				return t.array(str(route.name), seated, str(route.steps[0]!.key));
			});
			const spelled = Object.entries(container.tokens).reduce<Primary>((text, [kind, spelling]) => call(value('spelledToken'), text, num(Number(kind)), str(spelling)), element);
			const unclaimedNode = call(value('unclaimed'), id('node'), id('carried'), binary(id('mode'), '===', num(2)));
			const elementRead = (found: Expression, held: Expression, inner: Expression, extra?: Expression): Expression =>
				ternary(
					call(value('isNode'), id('seated')),
					call(id('readNode'), id('seated'), id('node'), held, inner, num(modeOf(unwrapping)), foldOf(unwrapping)[0] ?? id('undefined'), ...(extra === undefined ? [] : [extra])),
					call(id('read'), found, inner, num(modeOf(unwrapping)), ...foldOf(unwrapping))
				);
			if (container.held.length === 0) {
				const pending = containerSeatsOf(container.seats);
				body.push(constant('opened', call(id(openerOf(pending, [container.kind], container.kind)), id('node'))));
				body.push(constant('found', ternary(or([binary(id('opened'), '===', value('unfit')), call(dot(id('Array'), 'isArray'), id('opened'))]), id('undefined'), id('opened'))));
				body.push(constant('unwrapped', ternary(binary(id('found'), 'instanceof', value('Carrying')), dot(id('found'), 'element'), id('found'))));
				body.push(constant('seated', ternary(binary(id('found'), '===', id('undefined')), id('undefined'), spellingOf(unwrapping, id('unwrapped')))));
				const unread = unreadSlot(unreadInContainer(container.kind, pending), (accessor) => slotRead('node', container.kind, accessor));
				body.push(
					constant(
						'result',
						ternary(
							binary(id('found'), '!==', id('undefined')),
							ternary(
								and([call(value('isNode'), id('unwrapped')), call(value('erred'), id('unwrapped'))]),
								call(value('kept'), id('unwrapped'), reason('error'), id('carried')),
								elementRead(id('seated'), t.array(), id('carried'), ternary(binary(id('found'), 'instanceof', value('Carrying')), dot(id('found'), 'modifiers'), id('undefined')))
							),
							Object.keys(container.tokens).length === 0 ? unclaimedNode : ternary(binary(spelled, '!==', element), spelled, unclaimedNode)
						)
					)
				);
				if (unread !== undefined) {
					body.push(constant('lost', ternary(binary(id('found'), '===', id('undefined')), id('undefined'), unread)));
					const structured = and([binary(t.unaryExpression({ operator: 'typeof', argument: id('result') }), '===', str('object')), binary(id('result'), '!==', t.null), call(dot(id('Object'), 'hasOwn'), id('result'), str('$path')), not(call(dot(id('Object'), 'hasOwn'), id('result'), str('$value')))]);
					body.push(ret(ternary(and([binary(id('lost'), '!==', id('undefined')), paren(structured)]), call(value('kept'), id('node'), object(pair('reason', str('unread')), pair('slot', id('lost'))), id('carried')), id('result'))));
				} else body.push(ret(id('result')));
				return;
			}
			body.push(constant('seated', spellingOf(unwrapping, element)));
			const admitted = or([paren(and([call(value('isNode'), element), paren(kindIn(dot(element, '$type'), [...new Set(container.seats.flatMap((seat) => admittedKinds(seat.kinds)))].sort((a, b) => a - b)))])!), binary(id('seated'), '!==', element)])!;
			const failed = and([call(value('isNode'), element), call(value('erred'), element)])!;
			body.push(when(not(paren(admitted)), ret(unclaimedNode)));
			const beside = unreadSlot(unreadBeside(container.kind, container.key, container.held), (accessor) => slotRead('node', container.kind, accessor));
			if (beside !== undefined) {
				body.push(constant('unread', beside));
				body.push(when(binary(id('unread'), '!==', id('undefined')), ret(keep(object(pair('reason', str('unread')), pair('slot', id('unread')))))));
			}
			body.push(
				ret(
					call(
						value('keptWhole'),
						id('node'),
						element,
						t.array(...held),
						id('carried'),
						lambda(ternary(failed, call(value('kept'), element, reason('error'), id('inner')), elementRead(id('seated'), id('surroundings'), id('inner'))), 'inner', 'surroundings')
					)
				)
			);
		});
		containerFunctions.push(constant(`readContainer${container.kind}`, lambda(block(...body), 'node', 'carried', 'mode')));
	}

	const meaningFacets = constant('meaningFacets', facetsOf(input.meaning));
	const readOnlyTokens = constant('readOnlyTokens', object(...Object.entries(input.readOnly).map(([kind, held]) => pair(kind, t.array(...held.map((token) => object(pair('facet', str(token.facet)), pair('slots', strings(token.slots)), ...(token.spellings === undefined ? [] : [pair('spellings', object(...Object.entries(token.spellings).map(([text, spelled]) => pair(text, str(spelled)))))]))))))));
	const kindFunctions: Statement[] = [];
	const dispatch: ReturnType<B['switchCase']>[] = [];
	const armsByKind = new Map<number, ProjectionArm[]>();
	for (const arm of input.arms) armsByKind.set(arm.kind, [...(armsByKind.get(arm.kind) ?? []), arm]);
	const folded = (kind: number): readonly ProjectionArm[] => (input.folds[kind] ?? []).flatMap((member) => armsByKind.get(member) ?? []);
	const readKinds = [...new Set([...armsByKind.keys(), ...Object.keys(input.folds).map(Number).filter((kind) => folded(kind).length > 0)])].sort((a, b) => a - b);
	for (const kind of readKinds) {
		const arms = armsByKind.get(kind) ?? [];
		const containers = [...new Set((arms[0]?.facts ?? []).map((fact) => fact.container))];
		const placedFor = (stated: (fact: Fact) => boolean): Expression =>
			containers.reduceRight<Expression>((otherwise, container) => {
				const facts = arms[0]!.facts.filter((fact) => fact.container === container);
				const kept = facts.flatMap((fact, i) => (stated(fact) ? [i] : []));
				const found = kept.length === 0 ? id('undefined') : call(id(placedOf(kind, container, facts, kept)), id('node'), id('container'));
				return ternary(and([binary(id('container'), '!==', id('undefined')), binary(dot(id('container'), '$type'), '===', num(container))]), found, otherwise);
			}, id('undefined'));
		const placed = placedFor(() => true);
		const own = input.entries[kind]?.length ? call(id(`pathOf${kind}`), id('node')) : id('undefined');
		const cases = [...new Set([...arms, ...folded(kind)].map((arm) => arm.path))].map((path) => {
			const ofPath = arms.filter((candidate) => candidate.path === path);
			const arm = ofPath.find((candidate) => candidate.pick === undefined) ?? ofPath[0];
			const members = folded(kind).filter((candidate, i, all) => candidate.path === path && all.findIndex((other) => other.path === path && other.kind === candidate.kind) === i);
			const placedOn = (found: ProjectionArm): Expression =>
				found.kind !== kind || found.facts.every((fact) => states(found, fact)) ? id('placed') : ternary(binary(id('placed'), '===', id('undefined')), id('undefined'), placedFor((fact) => states(found, fact)));
			const callOf = (found: ProjectionArm) => call(id(armNameOf(found)), id('node'), id('held'), placedOn(found), id('carried'), id('mode'), id('extra'));
			const armCall = (found: ProjectionArm): Expression =>
				found !== arm ? callOf(found) : ofPath.filter((other) => other !== arm).reduceRight<Expression>((otherwise, picked) => ternary(picksArm(picked), callOf(picked), otherwise), callOf(found));
			const chosen = members.reduceRight<Expression>(
				(otherwise, member) => ternary(binary(binary(id('fold'), '!==', id('undefined')), '&&', binary(call(id('fold'), num(kind)), '===', num(member.kind))), armCall(member), otherwise),
				arm === undefined ? call(value('unclaimed'), id('node'), id('carried'), binary(id('mode'), '===', num(2))) : armCall(arm)
			);
			return t.switchCase({ labels: str(path), statements: [ret(chosen)] });
		});
		const guards: Statement[] = [];
		scoped(guards, () => {
			const held = (input.tokens[kind] ?? []).map((accessor) => spread(call(value('asList'), slotRead('node', kind, accessor))));
			const blocked = call(value('blockedBy'), id('node'), t.array(...held), id('readOnlyTokens'));
			const kept_ = ret(call(value('kept'), id('node'), object(pair('reason', id('blocked'))), id('carried')));
			guards.push(
				constant('blocked', blocked),
				...(input.tokens[kind] === undefined ? [when(binary(id('blocked'), '===', str('opaque')), opaqueError(input.kindNames[kind] ?? `kind ${kind}`))] : []),
				when(binary(id('blocked'), '!==', id('undefined')), kept_)
			);
		});
		kindFunctions.push(
			constant(
				`read${kind}`,
				lambda(
					block(
						...guards,
						constant('placed', placed),
						t.switchStatement({
							value: paren(containers.length === 0 ? own : ternary(binary(id('placed'), '===', id('undefined')), own, binary(dot(id('placed'), 'path'), '??', own))),
							body: t.switchBody(...cases, t.switchDefault({ statements: [ret(containerKinds.has(kind) ? call(id(`readContainer${kind}`), id('node'), id('carried'), id('mode')) : call(value('unclaimed'), id('node'), id('carried'), binary(id('mode'), '===', num(2))))] }))
						})
					),
					'node',
					'container',
					'held',
					'carried',
					'mode',
					'fold',
					'extra'
				)
			)
		);
		dispatch.push(t.switchCase({ labels: num(kind), statements: [ret(call(id(`read${kind}`), id('node'), id('container'), id('held'), id('carried'), id('mode'), id('fold'), id('extra')))] }));
	}
	const unclaimedNode = () => ret(call(value('unclaimed'), id('node'), id('carried'), binary(id('mode'), '===', num(2))));
	for (const kind of Object.keys(input.tokens).map(Number))
		if (!armsByKind.has(kind) && !containerKinds.has(kind)) dispatch.push(t.switchCase({ labels: num(kind), statements: [when(verbatim(), ret(keep(reason('opaque')))), unclaimedNode()] }));
	for (const container of containerKinds) if (!armsByKind.has(container)) dispatch.push(t.switchCase({ labels: num(container), statements: [ret(call(id(`readContainer${container}`), id('node'), id('carried'), id('mode')))] }));
	const dispatchNode = constant(
		'dispatchNode',
		lambda(
			block(t.switchStatement({ value: paren(dot(id('node'), '$type')), body: t.switchBody(...dispatch, t.switchDefault({ statements: [when(verbatim(), opaqueError(undefined)), unclaimedNode()] })) })),
			'node',
			'container',
			'held',
			'carried',
			'mode',
			'fold',
			'extra'
		)
	);
	const wrappers = [...containerKinds].filter((kind) => !armsByKind.has(kind)).sort((a, b) => a - b);
	const readsSlot = (plan: Plan): boolean => ('slots' in plan ? true : plan.op === 'not' ? readsSlot(plan.of) : plan.op === 'and' || plan.op === 'or' ? plan.of.some(readsSlot) : false);
	const childSubjects = (plan: Plan): readonly Readonly<Record<number, number>>[] =>
		plan.op === 'child' ? (readsSlot(plan.of) ? [plan.slots] : []) : plan.op === 'not' ? childSubjects(plan.of) : plan.op === 'and' || plan.op === 'or' ? plan.of.flatMap(childSubjects) : [];
	const throughSlots = new Map<number, Set<string>>();
	const through = (kind: number, accessor: string | undefined): void => {
		if (accessor !== undefined) throughSlots.set(kind, (throughSlots.get(kind) ?? new Set()).add(accessor));
	};
	for (const { kind, arm, modifiers } of input.arms) {
		for (const preset of arm.presets) if (preset.steps.length > 1) through(kind, preset.steps[0]!.key);
		for (const slots of Object.values(modifiers).flatMap(childSubjects))
			for (const [owner, slot] of Object.entries(slots)) through(Number(owner), input.querySlots[Number(owner)]?.find(([, number]) => number === slot)?.[0]);
	}
	const readThrough = constant(
		'readThrough',
		object(...[...throughSlots].sort(([a], [b]) => a - b).map(([kind, accessors]) => pair(String(kind), strings([...accessors].sort()))))
	);
	const isWrapper = (): Operand => paren(kindIn(dot(id('node'), '$type'), wrappers));
	const dispatched = (node: Expression) => call(id('dispatchNode'), node, id('container'), id('held'), id('carried'), id('mode'), id('fold'), id('extra'));
	const settledNode = call(value('settled'), id('node'), dispatched(call(value('handed'), id('node'))), id('carried'), id('readThrough'));
	const readNode = constant(
		'readNode',
		lambda(
			wrappers.length === 0 ? settledNode : ternary(isWrapper(), dispatched(id('node')), settledNode),
			'node',
			'container',
			'held',
			'carried',
			'mode',
			'fold',
			'extra'
		)
	);
	const literalArms = input.arms.filter((arm) => arm.arm.literal !== undefined && (input.entries[arm.kind] ?? []).some((entry) => entry.kindId));
	const idCases = [...new Set(literalArms.map((arm) => arm.kind))]
		.sort((a, b) => a - b)
		.map((kind) => {
			const chosen = literalArms
				.filter((arm) => arm.kind === kind)
				.reduceRight<Expression>(
					(otherwise, arm) =>
						ternary(
							binary(call(id(`pathOfId${kind}`), id('node')), '===', str(arm.path)),
							object(pair('$path', str(arm.path)), ...(arm.arm.literal!.value === undefined ? [] : [pair('$value', typeof arm.arm.literal!.value === 'boolean' ? (arm.arm.literal!.value ? t.true : t.false) : num(arm.arm.literal!.value))])),
							otherwise
						),
					id('node')
				);
			return t.switchCase({ labels: num(kind), statements: [ret(chosen)] });
		});
	const readId = constant('readId', lambda(block(t.switchStatement({ value: paren(id('node')), body: t.switchBody(...idCases, t.switchDefault({ statements: [ret(id('node'))] })) })), 'node'));
	const erredNode = call(value('erred'), id('node'));
	const keptAtEntry = wrappers.length === 0 ? erredNode : and([erredNode, not(isWrapper())])!;
	const readAny = constant(
		'read',
		lambda(
			ternary(
				call(dot(id('Array'), 'isArray'), id('node')),
				call(dot(id('node'), 'map'), lambda(call(id('read'), id('item'), id('carried'), id('mode'), id('fold')), 'item')),
				ternary(
					binary(id('node'), 'instanceof', value('Carrying')),
					ternary(call(value('erred'), dot(id('node'), 'element')), call(value('kept'), dot(id('node'), 'element'), reason('error'), id('carried')), call(id('readNode'), dot(id('node'), 'element'), id('undefined'), id('undefined'), id('carried'), id('mode'), id('fold'), dot(id('node'), 'modifiers'))),
				ternary(
					binary(t.unaryExpression({ operator: 'typeof', argument: id('node') }), '===', str('number')),
					call(id('readId'), id('node')),
					ternary(
					call(value('isNode'), id('node')),
					paren(ternary(keptAtEntry, keep(reason('error')), call(id('readNode'), id('node'), id('undefined'), id('undefined'), id('carried'), id('mode'), id('fold')))),
					id('node')
					)
				))
			),
			'node',
			'carried',
			'mode',
			'fold'
		)
	);
	const readRoot = call(id('read'), id('node'), id('carried'), num(1));
	const readAlone = constant(
		'readAlone',
		lambda(
			block(
				t.switchStatement({
					value: paren(dot(id('node'), '$type')),
					body: t.switchBody(
						...kindsAlone.map((kind) => {
							const opened = call(id(`readContainer${kind}`), id('node'), id('carried'), num(1));
							return t.switchCase({ labels: num(kind), statements: [ret(input.entries[kind]?.length ? ternary(unclaimedAt(kind, 'node'), opened, readRoot) : opened)] });
						}),
						t.switchDefault({ statements: [ret(readRoot)] })
					)
				})
			),
			'node',
			'carried'
		)
	);
	const settledRoot = call(value('settled'), id('node'), kindsAlone.length === 0 ? readRoot : call(id('readAlone'), id('node'), id('carried')), id('carried'), id('readThrough'));
	const rootRead = [...takenSlots]
		.sort(([a], [b]) => a - b)
		.reduceRight<Expression>(
			(otherwise, [kind, slots]) =>
				[...slots].reduceRight<Expression>(
					(rest, [accessor, lost]) => ternary(and([kindIn(dot(id('node'), '$type'), [kind]), lost])!, keep(object(pair('reason', str('unread')), pair('slot', str(accessor)))), rest),
					otherwise
				),
			settledRoot
		);
	const answered = ternary(call(value('isNode'), id('node')), paren(ternary(erredNode, keep(reason('error')), rootRead)), readRoot);
	const project = t.exportStatementDefaultDeclaration({ content: constant('project', lambda(call(value('withRead'), t.arrowFunction.callSignature({ parameters: t.formalParameters(), body: answered })), 'node', 'carried')) });

	const fixedTextFunction = constant(
		'fixedText',
		lambda(
			block(
				t.switchStatement({
					value: paren(id('kind')),
					body: t.switchBody(
						...Object.entries(input.fixedText)
							.sort(([a], [b]) => Number(a) - Number(b))
							.map(([kind, text]) => t.switchCase({ labels: num(Number(kind)), statements: [ret(str(text))] })),
						t.switchDefault({ statements: [ret(id('undefined'))] })
					)
				})
			),
			'kind'
		)
	);
	const pathOf = constant(
		'pathOf',
		lambda(block(t.switchStatement({ value: paren(dot(id('node'), '$type')), body: t.switchBody(...cases, t.switchDefault({ statements: [ret(id('undefined'))] })) })), 'node')
	);
	const header = t.comment.line(` ${GENERATED_HEADER_TEXT}`);
	const { kept, live } = pruned(
		[fixedTextFunction, ...kindSetFunctions, ...foldFunctions, readOnlyTokens, meaningFacets, ...restStatements, ...setsStatements, ...routeStatements, ...readerFunctions, ...openerFunctions, ...seatStatements, ...unreadFunctions, ...pathFunctions, pathOf, ...placedFunctions, ...armFunctions, ...kindFunctions, ...containerFunctions, readThrough, dispatchNode, readNode, readId, readAny, ...(kindsAlone.length === 0 ? [] : [readAlone]), project],
		new Set(input.retain ?? [])
	);
	const names = [...used].filter((name) => live.has(name)).sort();
	const importValues = t.importStatement.clauseFrom({
		importClause: t.importClause(t.namedImports(...names.map((name) => t.importSpecifier.name({ name })) as [never, ...never[]])),
		source: str(input.imports.values)
	});
	const importNatives = natives && live.has('nativeSlots') ? [t.importStatement.clauseFrom({ importClause: t.importClause(t.namedImports(t.importSpecifier.name({ name: 'nativeSlots' }))), source: str(input.imports.natives) })] : [];
	return { root: t.program({ statements: [importValues.$trivia.leading(header), ...importNatives, ...kept] }), diagnostics };
}
