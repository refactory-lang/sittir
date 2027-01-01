import { slotFactsOf } from '@semmetree/model/portable-unread';
import { GENERATED_HEADER_TEXT } from '../../util/generated-source.ts';
import type { ItemPlace, PortableStep, QueryPlan, QuerySubject, SlotSubject, StepAnchor } from '@semmetree/types/query-plan';
import type { PortableReadInput } from '../inputs/portable-project.ts';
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

const NO_NAMES: ReadonlySet<string> = new Set();

type Plan = QueryPlan<QuerySubject>;

export interface Reached {
	readonly list?: Primary;
	readonly node?: string;
	readonly kind?: number;
}

export interface ReadImports {
	readonly values: string;
	readonly natives?: string;
	readonly paths?: string;
}

export function readKitOf(builders: B, input: PortableReadInput, imports: ReadImports, pin: string, kinds: PinnedKinds) {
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

	const usedPaths = new Set<string>();
	const fromPaths = (name: string) => {
		usedPaths.add(name);
		return id(name);
	};
	const fixed = () => fromPaths('fixedText');

	const kindSets = new Map<string, string>();
	const kindSetFunctions: Statement[] = [];
	const sortedKinds = (kinds: readonly number[]): readonly number[] => [...new Set(kinds)].sort((a, b) => a - b);
	const kindSetOf = (sorted: readonly number[]) => {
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
		return id(name);
	};
	const kindIn = (kind: Operand, kinds: readonly number[], inline = 3): Operand => {
		const sorted = sortedKinds(kinds);
		return sorted.length <= inline ? or(sorted.map((k) => binary(kind, '===', num(k)))) : call(kindSetOf(sorted), kind);
	};
	const kindTest = (kinds: readonly number[], inline = 3): Expression => {
		const sorted = sortedKinds(kinds);
		return sorted.length <= inline ? lambda(kindIn(id('kind'), sorted), 'kind') : kindSetOf(sorted);
	};
	const valueKind = (item: Expression) => call(value('valueKind'), item);
	const valueIn = (item: Expression, kinds: readonly number[]): Operand => kindIn(valueKind(item), kinds, 1);

	const rowsByKind = Object.entries(input.querySlots).map(([kind, rows]) => [Number(kind), rows] as const);
	let rootFacts: string[] | undefined;
	let rootKindNow = -1;
	const rootFactsOf = (kind: number, compile: () => void): readonly string[] => {
		const [outer, outerKind] = [rootFacts, rootKindNow];
		const facts: string[] = [];
		[rootFacts, rootKindNow] = [facts, kind];
		try {
			compile();
		} finally {
			[rootFacts, rootKindNow] = [outer, outerKind];
		}
		return facts;
	};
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
		if (imports.natives === undefined) return call(value('storedSlotRead'), id(at), str(accessor), str(row[3]));
		natives = true;
		if (rootFacts !== undefined && kind === rootKindNow) rootFacts.push(`native:${kind}:${accessor}`);
		const native = t.nonNullExpression(dot(t.nonNullExpression(t.subscriptExpression({ object: id('nativeSlots'), index: num(kind) })), accessor));
		return call(value('storedRead'), id(at), native, str(accessor), str(row[3]));
	};

	interface Scope {
		readonly body: Statement[];
		readonly bound: Map<string, number>;
		readonly standsFor: Map<string, string>;
		readonly lists: Map<string, string>;
		list?: string;
	}
	let scope: Scope | undefined;
	const scoped = <T>(body: Statement[], compile: () => T): T => {
		const outer = scope;
		scope = { body, bound: new Map(), standsFor: new Map(), lists: new Map() };
		try {
			return compile();
		} finally {
			scope = outer;
		}
	};
	const readingList = (list: string | undefined): void => {
		scope!.list = list;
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
		const plain = `${list}_${[...new Set(accessors)].join('_')}`;
		const slots = Object.entries(subject.slots).flat().join('_');
		const name = (scope!.lists.get(plain) ?? slots) === slots ? plain : `${plain}_${slots}`;
		scope!.lists.set(name, slots);
		bind(name, () => call(dot(id(list), 'map'), lambda(itemsByKind('decoration', subject, known), 'decoration')));
		return t.nonNullExpression(t.subscriptExpression({ object: id(name), index: id('position') }));
	};

	const listOf = (reached: Reached): Primary => reached.list ?? t.array(id(reached.node!));
	const subjectsOf = (reached: Reached, subject: QuerySubject & ItemPlace): Primary => {
		if (subject.at !== undefined) throw new Error('a generated read compares every value of a slot, not the one at a place');
		if ('self' in subject) return listOf(reached);
		if (reached.node !== undefined) return paren(itemsIn(reached.node, subject, reached.kind));
		return call(dot(reached.list!, 'flatMap'), lambda(ternary(call(value('isNode'), id('item')), itemsIn('item', subject), t.array()), 'item'));
	};
	const textOf = (item: Primary) => call(value('valueText'), item, fixed());
	let depth = 0;
	const fresh = (base: string) => `${base}${depth}`;
	const anchored = <L extends Expression>(list: L, anchor: StepAnchor | undefined): L | ReturnType<typeof call> => (anchor === undefined ? list : call(value('anchoredValues'), list, str(anchor)));

	const merged = (parts: readonly Plan[], reached: Reached): readonly Plan[] => {
		const out: Plan[] = [];
		const groups = new Map<string, number>();
		for (const part of parts.flatMap((held) => (held.op === 'and' ? held.of : [held]))) {
			const one =
				part.op === 'child' && ((part.anchor !== undefined && part.anchor !== 'rest') || (reached.node !== undefined && Object.entries(part.slots).every(([kind, slot]) => single(Number(kind), input.querySlots[Number(kind)]?.find(([, n]) => n === slot)?.[0] ?? ''))));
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

	const someOf = (reached: Reached, subject: QuerySubject, test: (item: Primary) => Operand): Operand => {
		if ('self' in subject && reached.node !== undefined) return test(id(reached.node));
		const item = fresh('item');
		return some(subjectsOf(reached, subject), test(id(item)), item);
	};
	const onHolderOf = (reached: Reached, subject: SlotSubject, testsOn: (held: Primary) => readonly Operand[]): Operand => {
		const holds = (node: string, kind: number | undefined): Operand => {
			if (kind !== undefined) return subject.slots[kind] === undefined ? t.false : and(testsOn(subjectsOf({ node, kind }, subject)));
			return and([paren(kindIn(dot(id(node), '$type'), Object.keys(subject.slots).map(Number))), ...testsOn(subjectsOf({ node }, subject))]);
		};
		if (reached.node !== undefined) return holds(reached.node, reached.kind);
		const holder = fresh('holder');
		return some(call(dot(listOf(reached), 'filter'), value('isNode')), holds(holder, undefined), holder);
	};
	const holdsOnNodesAlone = (plan: Plan): boolean => {
		switch (plan.op) {
			case 'eq':
			case 'match':
			case 'is':
				return !('self' in plan);
			case 'present':
			case 'absent':
			case 'count':
			case 'delimiter':
			case 'child':
				return true;
			case 'not':
				return false;
			case 'and':
				return plan.of.some(holdsOnNodesAlone);
			case 'or':
				return plan.of.every(holdsOnNodesAlone);
		}
	};

	const countTests = (length: Primary, min: number, below: number | undefined): readonly Operand[] =>
		below === min + 1 ? [binary(length, '===', num(min))] : [...(min === 0 ? [] : [binary(length, '>=', num(min))]), ...(below === undefined ? [] : [binary(length, '<', num(below))])];

	const planOf = (plan: Plan, reached: Reached): Operand => {
		switch (plan.op) {
			case 'eq': {
				return someOf(reached, plan, (item) => binary(textOf(item), '===', str(plan.text)));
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
			case 'absent':
				return onHolderOf(reached, plan, (held) => [binary(dot(held, 'length'), '===', num(0))]);
			case 'count':
				return plan.min > 0
					? and(countTests(dot(subjectsOf(reached, plan), 'length'), plan.min, plan.below))
					: onHolderOf(reached, plan, (held) => countTests(dot(held, 'length'), plan.min, plan.below));
			case 'delimiter': {
				const item = fresh('item');
				const flag = fresh('flag');
				return some(listOf(reached), some(call(value('delimitersOf'), id(item)), binary(paren(binary(id(flag), '&', num(plan.delimiter))), '!==', num(0)), flag), item);
			}
			case 'is': {
				return someOf(reached, 'self' in plan ? { self: true } : plan, (item) => valueIn(item, plan.types));
			}
			case 'child': {
				const child = fresh('child');
				const nodes = holdsOnNodesAlone(plan.of);
				const held = subjectsOf(reached, plan);
				const items = anchored(nodes && (reached.node !== undefined || plan.anchor === undefined) ? held : call(dot(held, 'filter'), lambda(binary(valueKind(id('item')), '>=', num(0)), 'item')), plan.anchor);
				const only = reached.node === undefined || !nodes ? undefined : onlyValue(reached.node, reached.kind, plan);
				if (only !== undefined) scope!.standsFor.set(child, only);
				depth++;
				try {
					return nodes ? some(call(dot(items, 'filter'), value('isNode')), planOf(plan.of, { node: child }), child) : some(items, planOf(plan.of, { list: t.array(id(child)) }), child);
				} finally {
					depth--;
					scope?.standsFor.delete(child);
				}
			}
			case 'not':
				return not(paren(planOf(plan.of, reached)));
			case 'and':
				return and(merged(plan.of, reached).map((part) => paren(planOf(part, reached))));
			case 'or':
				return or(plan.of.map((part) => paren(planOf(part, reached))));
		}
	};

	const reachedFrom = (items: Primary, anchor: StepAnchor | undefined, steps: readonly PortableStep[]): Reached => ({
		list: steps.reduce<Primary>(
			(list, step) => call(dot(call(dot(list, 'filter'), value('isNode')), 'flatMap'), lambda(anchored(paren(itemsIn('held', step)), step.anchor), 'held')),
			anchored(items, anchor)
		)
	});
	const reachedBy = ([first, ...rest]: readonly PortableStep[], kind: number | undefined, root = 'node'): Reached =>
		first === undefined ? { node: root, ...(kind === undefined ? {} : { kind }) } : reachedFrom(paren(itemsIn(root, first, kind)), first.anchor, rest);

	const spread = (entries: Expression) => t.spreadElement(entries);
	const strings = (texts: readonly string[]) => t.array(...texts.map(str));
	const numbers = (values: readonly number[]) => t.array(...values.map(num));
	type Member = Parameters<typeof objectOf>[0][number];
	const object = (...members: Member[]) => objectOf(members);
	const pair = (name: string, held: Expression) => t.pair({ key: /^[A-Za-z_$][\w$]*$/.test(name) ? name : str(name), value: held });
	const heldOrEmpty = (name: string, held: string, value_: Expression) => ternary(binary(id(held), '===', id('undefined')), object(), object(pair(name, value_)));
	const optional = (name: string, held: string, value_: Expression) => spread(paren(heldOrEmpty(name, held, value_)));

	const itemKind = () => dot(id('item'), '$type');

	const importOf = (names: readonly string[], source: string) =>
		t.importStatement.clauseFrom({
			importClause: t.importClause(t.namedImports(...names.map((name) => t.importSpecifier.name({ name })) as [never, ...never[]])),
			source: str(source)
		});
	const moduleOf = (statements: readonly (Statement | ReturnType<B['exportStatementDefaultDeclaration']>)[], retain?: readonly string[]) => {
		const { kept, live } = pruned(statements, new Set(retain ?? []));
		const liveIn = (names: ReadonlySet<string>): readonly string[] => [...names].filter((name) => live.has(name)).sort();
		const imported = [
			importOf(liveIn(used), imports.values),
			...(natives && live.has('nativeSlots') ? [importOf(['nativeSlots'], imports.natives!)] : []),
			...(imports.paths === undefined || liveIn(usedPaths).length === 0 ? [] : [importOf(liveIn(usedPaths), imports.paths)])
		];
		return t.program({ statements: [imported[0]!.$trivia.leading(t.comment.line(` ${GENERATED_HEADER_TEXT}`)), ...imported.slice(1), ...kept] });
	};
	return {
		t, id, dot, call, str, num, binary, paren, ternary, ret, block, when, constant, constantOf, lambda, not, or, and, some, value, fromPaths, fixed, kindIn, kindTest, valueKind, valueIn, bind, kindSetFunctions, kindsReading, rowOf, slotFacts, single, directRead, scoped,
		readingList, slotRead, itemsIn, listOf, textOf, anchored, planOf, reachedBy, reachedFrom, rootFactsOf, spread, strings, numbers, object, pair, heldOrEmpty, optional, itemKind, moduleOf
	};
}
