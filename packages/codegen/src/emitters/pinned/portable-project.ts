import { foldedKindsOf, keptApart, leftOutWhenEmpty, readsList, type PortableSlotRoute, type PortableTemplate } from '@semmetree/model/portable-table';
import { armReadsSlots, containerSeatsOf, directSeatsOf, onlyPathOf, pendingSeatsOf, seatKeysOf, seatReadsOf, type PendingSeat, type UnreadCase, type UnreadCheck } from '@semmetree/model/portable-unread';
import type { PortableDecimalParts, QueryPlan, QuerySubject } from '@semmetree/types/query-plan';
import type { ProjectionArm, ProjectionEmitInput } from '../inputs/portable-project.ts';
import { holdsList, reachApart } from '@semmetree/model/portable-seats';
import type { EmitBuilt } from './index.ts';
import type { EmitDiagnostic } from '../inputs/index.ts';
import { regexOf, type B, type Expression, type Operand, type Primary, type Statement } from './code.ts';
import { readKitOf } from './portable-read-kit.ts';
import type { PinnedKinds } from './engine.ts';

type Plan = QueryPlan<QuerySubject>;

type Seated = Pick<PortableSlotRoute, 'name' | 'seats'>;

interface RouteMember {
	readonly name: string;
	readonly seated?: string;
	readonly held: Expression;
	readonly whole?: true;
}

const isDecimalParts = (numeric: readonly string[] | PortableDecimalParts): numeric is PortableDecimalParts => !Array.isArray(numeric);

export function emitPortableProjection(builders: B, input: ProjectionEmitInput, pin: string, kinds: PinnedKinds): EmitBuilt {
	const {
		t, id, dot, call, str, num, binary, paren, ternary, ret, block, when, constant, constantOf, lambda, not, or, and, value, fromPaths, fixed, kindIn, valueKind, valueIn, kindSetFunctions, kindsReading, rowOf, slotFacts, single, directRead, scoped,
		readingList, slotRead, itemsIn, listOf, textOf, anchored, planOf, reachedBy, rootFactsOf, spread, strings, numbers, object, pair, heldOrEmpty, optional, itemKind, moduleOf
	} = readKitOf(builders, input, input.imports, pin, kinds);
	const commentKinds = [...new Set(input.arms.flatMap((arm) => (arm.path === 'comment' || arm.path.startsWith('comment.') ? [arm.kind] : [])))].sort((a, b) => a - b);
	const onlyPath = (kind: number): string | undefined => onlyPathOf(input.entries[kind] ?? []);
	const pathOf = (kind: number, at: string): Primary => {
		const only = onlyPath(kind);
		return only === undefined ? call(fromPaths(`pathOf${kind}`), id(at)) : str(only);
	};
	interface SetsEntry {
		readonly kind: number;
		readonly modifiers: readonly string[];
		readonly elements?: readonly number[];
	}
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

	const unclaimedAt = (kind: number, at: string): Operand => (onlyPath(kind) === undefined ? binary(pathOf(kind, at), '===', id('undefined')) : t.false);

	const heldKinds = new Set([...input.containers.flatMap((container) => (container.held.length > 0 ? [container.kind] : [])), ...input.arms.flatMap((arm) => arm.facts.flatMap((fact) => fact.container ?? []))]);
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
	const holdsEvery = new Set<string>();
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
		if (openedBy.length === 0 && every && ids) holdsEvery.add(name);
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
		const otherwise = untaken.length === 0 ? id('undefined') : ternary(and([paren(kindIn(itemKind(), untaken)), call(value('lostIn'), id('item'), t.false, ...meaningWithout([]))]), str(accessor), id('undefined'));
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
			const test = 'lost' in check ? call(value('lostIn'), at, t.false, ...meaningWithout([])) : 'tokens' in check ? call(value('tokenIn'), at, lambda(kindIn(id('kind'), check.tokens), 'kind')) : call(value('severalIn'), at, ...(check.several === true ? [] : [lambda(kindIn(id('kind'), check.several), 'kind')]));
			return { found: ternary(test, str('slot' in check ? check.slot : check.accessor), otherwise?.found ?? id('undefined')), chosen: true };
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
		if (leaves.length === 1) spelled = call(value('leafText'), spelled, numbers(leaves[0]!.split(',').map(Number)), ...(commentKinds.length === 0 ? [] : [id('isComment')]));
		const contents = new Map(route.seats.flatMap((seat) => Object.entries(seat.contents ?? {})));
		for (const [kind, accessor] of contents) {
			const read = call(value('contentText'), id('held'), directRead('held', Number(kind), accessor));
			spelled = input.arms.some((arm) => arm.kind === Number(kind))
				? ternary(and([call(value('isNode'), id('held')), binary(dot(id('held'), '$type'), '===', num(Number(kind))), unclaimedAt(Number(kind), 'held')]), read, spelled)
				: ternary(and([call(value('isNode'), id('held')), binary(dot(id('held'), '$type'), '===', num(Number(kind)))]), read, spelled);
		}
		const result = tokens.size === 0 && leaves.length === 0 && contents.size === 0 ? found : call(value('mapped'), found, lambda(spelled, 'held'));
		const part = route.seats.find((seat) => seat.part !== undefined)?.part;
		return part === undefined ? result : call(value('mapped'), result, lambda(ternary(binary(t.unaryExpression({ operator: 'typeof', argument: id('held') }), '===', str('string')), object(pair('$path', str(part)), pair('$value', id('held'))), id('held')), 'held'));
	};
	const { displaysOf } = foldedKindsOf(input.folds);
	const admittedKinds = (kinds: readonly number[]): readonly number[] => [...new Set([...kinds, ...displaysOf(kinds)])];
	const seatedBy = (route: Seated, possible: readonly number[]): Expression => {
		const pending = pendingSeatsOf(route.seats);
		const opener = seatKeysOf(pending).length === 0 ? undefined : openerOf(pending, possible);
		return spellingOf(route, opener === undefined || opensNothing.has(opener) ? id('item') : call(value('openedOr'), id('item'), id(opener)));
	};

	const fittedOf = (route: PortableSlotRoute, held: string, possible: readonly number[], eachItem: boolean): Expression | undefined => {
		const opener = openerOf(pendingSeatsOf(route.seats), possible);
		if (holdsEvery.has(opener)) return undefined;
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
				const admits = (held: string) => valueIn(id(held), kinds);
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
	const listsHeldFor = (path: string): ReadonlySet<string> => {
		const kinds = new Set(input.arms.flatMap((arm) => (arm.path === path ? [arm.kind] : [])));
		return new Set(input.containers.flatMap((container) => (container.kinds.some((kind) => kinds.has(kind)) ? container.held.filter(readsList).map((route) => route.name) : [])));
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
	const statesItself = ({ container }: Fact): boolean => container === undefined;
	const states = (arm: ProjectionArm, fact: Fact): boolean =>
		statesItself(fact) ? (fact.modifier === undefined ? fact.path === arm.path : arm.readable.includes(fact.modifier)) : fact.modifier === undefined || arm.readable.includes(fact.modifier) || !input.containers.some((container) => container.kind === fact.container && container.held.some((route) => route.name === fact.slot));
	const placedFunctions: Statement[] = [];
	const placedNames = new Map<string, string>();
	const placedOf = (kind: number, container: number | undefined, facts: readonly Fact[], stated: readonly number[] = facts.map((_, i) => i)): string => {
		const key = container === undefined ? `${kind}:${JSON.stringify(facts)}` : `${kind}_${container}:${stated.length === facts.length ? '' : stated.join(',')}`;
		const known = placedNames.get(key);
		if (known !== undefined) return known;
		const name = container === undefined ? `stated${kind}_${placedNames.size}` : `placed${kind}_${container}${stated.length === facts.length ? '' : `_stated${placedNames.size}`}`;
		const [holder, holderKind] = container === undefined ? (['node', kind] as const) : (['container', container] as const);
		placedNames.set(key, name);
		const body: Statement[] = [];
		const statingPath = facts.filter((fact) => fact.path !== undefined);
		const picked = (fact: Fact): boolean => statesItself(fact) && statingPath.length === 1 && statingPath[0] === fact;
		scoped(body, () => {
			const itemLists = new Map<string, string>();
			const slotOf = (fact: Fact): string => `${fact.slot}:${fact.items.slots[holderKind]}`;
			facts.forEach((fact, i) => {
				const slot = slotOf(fact);
				let items = itemLists.get(slot);
				if (items === undefined) {
					items = `${fact.slot}_items`;
					itemLists.set(slot, items);
					body.push(constant(items, itemsIn(holder, fact.items, holderKind)));
				}
				readingList(items);
				const item = id('decoration');
				const free = facts.slice(0, i).flatMap((other, j) => (slotOf(other) === slot ? [binary(id('position'), '!==', id(`index${j}`))] : []));
				const same = fact.same === undefined ? [] : [call(value('sameText'), call(value('textsOf'), listOf(reachedBy(fact.same.item, undefined, 'decoration')), fixed()), call(value('textsOf'), listOf(reachedBy(fact.same.node, kind)), fixed()))];
				const holds = and([call(value('isNode'), item), ...free, paren(planOf(fact.test, { node: 'decoration' })), ...same]);
				const found = call(dot(id(items), 'findIndex'), lambda(holds, 'decoration', 'position'));
				const earlier = facts.flatMap((other, j) => (j < i && other.name === fact.name ? [binary(id(`index${j}`), '>=', num(0))] : []));
				const gates = [...(fact.own === undefined || picked(fact) ? [] : [paren(planOf(fact.own, { node: 'node', kind }))]), ...(earlier.length === 0 ? [] : [not(paren(or(earlier)))])];
				body.push(constant(`index${i}`, gates.length === 0 ? found : ternary(and(gates), found, t.unaryExpression({ operator: '-', argument: num(1) }))));
				const spelled = fact.spelled === undefined || fact.same !== undefined ? t.array() : call(value('textsOf'), listOf(reachedBy([fact.spelled], undefined, 'decoration')), fixed());
				body.push(constant(`fact${i}`, call(value('factAt'), id(`index${i}`), lambda(spelled, 'position'))));
			});
			readingList(undefined);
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
			body.push(ret(object(...(container === undefined ? [] : [pair('path', path)]), pair('at', at), pair('modifiers', flags), pair('taken', taken))));
		});
		placedFunctions.push(constant(name, lambda(block(...body), 'node', ...(container === undefined ? [] : ['container']))));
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
	const facetFunctions = new Map<string, string>();
	const facetStatements: Statement[] = [];
	const facetText = (kind: number, facet: string) => call(value('facetText'), directRead('item', kind, facet));
	const facetsOf = (base: string, facets: ProjectionEmitInput['meaning']): Primary => {
		const key = JSON.stringify([base, facets]);
		let name = facetFunctions.get(key);
		if (name === undefined) {
			name = `${base}${[...facetFunctions.values()].filter((known) => known.startsWith(base)).length}`;
			facetFunctions.set(key, name);
			const cases = Object.entries(facets).map(([kind, held]) =>
				t.switchCase({ labels: num(Number(kind)), statements: [ret(held.length === 0 ? str('') : held.map((facet): Operand => facetText(Number(kind), facet)).reduce((left, right) => binary(left, '+', right)))] })
			);
			facetStatements.push(constant(name, lambda(block(t.switchStatement({ value: paren(itemKind()), body: t.switchBody(...cases, t.switchDefault({ statements: [ret(id('undefined'))] })) })), 'item')));
		}
		return id(name);
	};
	const closerTextsOf = (kind: number, closers: readonly Closer[]) =>
		call(value('closerTexts'), t.array(...input.tokens[kind]!.map((accessor) => spread(call(value('asList'), slotRead('node', kind, accessor))))), facetsOf('closer', Object.fromEntries(closers.map((closer) => [closer.kind, [closer.facet]]))));
	const closerRead = (closer: Closer, route: Seated): Expression => {
		if (route.seats.some((seat) => seat.text === true || (seat.kinds.includes(closer.reads) && seat.texts?.includes(closer.reads) === true))) return id('text');
		const paths = [...new Set(input.arms.flatMap((found) => (found.kind === closer.reads && found.textBuilt ? [found.path] : [])))];
		if (paths.length !== 1) throw new Error(`portable projection: a closer's text reads as kind ${closer.reads}, which ${paths.length} paths build from a text, so the reader doesn't generate it yet`);
		return paren(object(pair('$path', str(paths[0]!)), pair('$value', id('text'))));
	};
	function meaningWithout(closers: readonly Closer[]): readonly Primary[] {
		const facets = Object.entries(input.meaning).map(([kind, held]) => [kind, held.filter((facet) => !closers.some((closer) => closer.kind === Number(kind) && closer.facet === facet))] as const);
		return facets.length === 0 ? [] : [facetsOf('meaning', Object.fromEntries(facets))];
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
					? and([binary(valueKind(id(last)), '!==', t.unaryExpression({ operator: '-', argument: num(1) })), ...[preset.kind!, ...(preset.amongKinds ?? [])].map((kind) => binary(valueKind(id(last)), '!==', num(kind)))])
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
		const rule = arm.commentText;
		const bare = (text: Expression): Expression => (rule === undefined ? text : call(value('betweenMarks'), text, str(rule.mark ?? ''), rule.lineEnd === true ? t.true : t.false));
		if (built.content !== undefined) {
			const content = built.content;
			const { statements, last } = hopsOf(content, 'node', arm.kind, 'content');
			body.push(...statements);
			const closers = closersOf(arm.kind, content);
			const present = call(value('presentValue'), id(last));
			const opened = seatKeysOf(pendingSeatsOf(content.seats)).length === 0 ? present : seatedValue(present, content, arm.kind);
			const texts = call(dot(call(value('asList'), opened), 'map'), lambda(call(value('valueText'), id('item'), fixed()), 'item'));
			body.push(constant('content_texts', closers.length === 0 ? texts : t.array(spread(texts), spread(closerTextsOf(arm.kind, closers)))));
			body.push(ret(ternary(call(dot(id('content_texts'), 'every'), lambda(binary(id('text'), '!==', id('undefined')), 'text')), object(pair('$path', str(arm.path)), pair('$value', bare(call(dot(id('content_texts'), 'join'), str(''))))), keep(reason('text')))));
			return;
		}
		const spelledText = (text: Expression) => call(value('spelledText'), id('node'), bare(text), id('mode'), arm.textBuilt ? t.true : t.false, str(arm.path), id('carried'), ...(commentKinds.length === 0 ? [] : [id('isComment')]));
		if (built.scalar === undefined) {
			body.push(constant('own', call(value('nodeText'), id('node'))));
			body.push(when(binary(id('own'), '!==', id('undefined')), ret(spelledText(id('own')))));
			if (routes.length === 0 && (built.seated !== undefined || arm.textBuilt)) {
				body.push(ret(spelledText(call(value('valueText'), id('node'), fixed()))));
				return;
			}
		}
		const facts = arm.facts.filter((fact) => states(arm, fact));
		const own = facts.filter(statesItself);
		if (own.length > 0 && own.length < facts.length) throw new Error(`portable projection: ${arm.path} is stated by its own list and by the node around it, so the reader doesn't generate it yet`);
		const placed = own.length > 0 ? 'stated' : 'placed';
		const unplaced = binary(id(placed), '===', id('undefined'));
		const takenItems = ternary(unplaced, id('undefined'), dot(id(placed), 'taken'));
		if (own.length > 0) body.push(constant(placed, call(id(placedOf(arm.kind, undefined, own)), id('node'))));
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
				const admits = (held: Expression) => valueIn(held, reads!);
				const filtered = reads === undefined ? id(last) : call(dot(call(value('asList'), id(last)), 'filter'), lambda(or([admits(id('at')), admits(call(seatOf(route, arm.kind), id('at')))]), 'at'));
				const present = call(value('presentValue'), filtered);
				const whole = route.emptyContainer === true ? ternary(and([call(dot(id('Array'), 'isArray'), filtered), binary(dot(filtered, 'length'), '===', num(0))]), t.array(), present) : present;
				const inner = leftOutWhenEmpty(route);
				return inner === undefined ? whole : ternary(and([call(value('isNode'), id(`${name}${i}_${inner - 1}`)), binary(call(value('presentValue'), id(`${name}${i}_${inner}`)), '===', id('undefined'))]), t.array(), whole);
			};
			const defined = (id_: string) => binary(id(id_), '!==', id('undefined'));
			const candidates = new Map(names.map((name) => [name, owned.get(name)!.map((_, i) => (isFallback(name, i) ? undefined : candidateOf(name, i)))] as const));
			const choosers = new Map<string, (held: (i: number) => Expression) => Expression>();
			const several = hasFallback ? [...names] : names.filter((name) => owned.get(name)!.length > 1 || joinedNames.has(name));
			if (several.length > 0) {
				const fitOf = (name: string, i: number): Statement => constant(`${name}_f${i}`, and([defined(`${name}_c${i}`), fitsIn(name, i)].filter((part) => part !== undefined))!);
				const fitsIn = (name: string, i: number): Expression | undefined => {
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
				const held = listing && !keptApart(own) ? ternary(binary(id(`${name}_seated`), '===', id('undefined')), t.array(), alone) : alone;
				if (!joinedNames.has(name)) {
					routeMembers.push(listing && !keptApart(own) ? { name, held } : { name, seated: `${name}_seated`, held });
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
				const always = listing && !keptApart(own);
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
		if (own.some((fact) => routes.some((route) => route.name === fact.slot && route.seats.some((seat) => seat.within?.some((container) => container.flatten === true) === true))))
			throw new Error(`portable projection: an item of ${arm.path}'s own list states what it is, and one item there may hold several, so the reader doesn't generate it yet`);
		if (inline && own.length > 0) throw new Error(`portable projection: an item of ${arm.path}'s own list states what it is, beside slots it reads by several routes, so the reader doesn't generate it yet`);
		if (inline) section(allNames, body, routeMembers, absent, true);
		else {
			for (const name of allNames) {
				const fnBody: Statement[] = [];
				const facts = rootFactsOf(arm.kind, () =>
					scoped(fnBody, () => {
						section([name], fnBody, [], [], false);
						fnBody.push(ret(id(`${name}_seated`)));
					})
				);
				const key = JSON.stringify([heldOwners(name), heldOwners(name).map((route) => kindsReached(arm.kind, route.steps)), facts]);
				let fn = routeFunctions.get(key);
				if (fn === undefined) {
					fn = `route${routeFunctions.size}`;
					routeFunctions.set(key, fn);
					routeStatements.push(constant(fn, lambda(block(...fnBody), 'node')));
				}
				const seated = call(id(fn), id('node'));
				body.push(constant(`${name}_seated`, own.some((fact) => fact.slot === name) ? call(value('itemsUnstated'), seated, str(name), takenItems) : seated));
				const owners = heldOwners(name).sort((a, b) => b.steps.length - a.steps.length);
				const listed = owners[0]!.list ?? owners[0]!.multiple;
				const apart = keptApart(owners);
				const items = afterLeader(name, owners[0]!.anchored);
				routeMembers.push(listed && !apart ? { name, held: ternary(binary(id(`${name}_seated`), '===', id('undefined')), t.array(), readItem(items, modeOf(owners[0]!), owners[0])) } : { name, seated: `${name}_seated`, held: readItem(items, modeOf(owners[0]!), owners[0]) });
			}
		}
		const unstated = new Set(arm.facts.flatMap((fact) => (statesItself(fact) && !states(arm, fact) ? (fact.modifier ?? []) : [])));
		const flagNames = [...new Set([...Object.keys(arm.modifiers).filter((flag) => !unstated.has(flag)), ...facts.flatMap((fact) => (fact.modifier === undefined ? [] : [fact.modifier]))])];
		const settable = settableKinds.has(arm.kind);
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
					? call(value(built.exact === true ? 'exactDecimalFrom' : 'decimalFrom'), part(numeric.integer), part(numeric.fraction), part(numeric.exponent), part(numeric.exponentSign))
					: built.scalar === 'float'
						? call(value(built.exact === true ? 'exactFloatFrom' : 'floatFrom'), text)
						: digits === undefined
							? id('undefined')
							: call(value('integerFrom'), text, num(digits.base), str(digits.affix), big ? t.true : t.false);
			body.push(constant('scalar', scalar));
			body.push(when(binary(id('scalar'), '===', id('undefined')), ret(keep(reason('scalar')))));
			if (flagNames.length === 0 && facts.length === 0 && !settable) {
				const scalarStructure = ret(object(pair('$path', str(arm.path)), pair('$value', id('scalar'))));
				if (absent.length === 0) {
					body.push(scalarStructure);
					return;
				}
				body.push(when(and(absent), scalarStructure));
			}
		}
		const spelledFlags = (flag: string) => call(dot(paren(ternary(unplaced, t.array(), dot(id(placed), 'modifiers'))), 'includes'), str(flag));
		const setBy = (flag: string): Operand => {
			const plan = own.some((fact) => fact.modifier === flag) ? undefined : arm.modifiers[flag];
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
		if (flagged.length > 0 || settable) body.push(constant('flags', flagList(flagged, settable ? [binary(id('extra'), '??', t.array())] : [])));
		const members: Parameters<typeof object> = [pair('$path', str(arm.path))];
		if (flagged.length > 0 || settable) members.push(spread(paren(ternary(binary(dot(id('flags'), 'length'), '===', num(0)), object(), object(pair('$modifiers', id('flags')))))));
		if (facts.length > 0) members.push(spread(paren(ternary(unplaced, object(), object(pair('$at', dot(id(placed), 'at')))))));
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
		const heldReader = lambda(readItem(id('item'), 1), 'item');
		const listsHeld = arm.heldSlots.filter((name) => !routeMembers.some((member) => member.name === name) && listsHeldFor(arm.path).has(name));
		for (const name of listsHeld) members.push(pair(name, call(value('heldItems'), id('held'), str(name), takenItems, heldReader)));
		body.push(constant('structure0', object(...members)));
		const spelledTemplates: { readonly label: string; readonly template: PortableTemplate; readonly flag?: string }[] = [
			...arm.readable.flatMap((flag) => (built.modifiers[flag]?.template === undefined ? [] : [{ label: flag, template: built.modifiers[flag]!.template!, flag }])),
			...(built.template === undefined ? [] : [{ label: arm.path, template: built.template }])
		];
		spelledTemplates.forEach(({ label, template, flag }, i) => {
			const spelled = call(value('templated'), id(`structure${i}`), str(template.slot), regexOf(t, { source: template.match, flags: 'u' }), strings(template.holes), str(label));
			body.push(constant(`structure${i + 1}`, flag === undefined ? spelled : ternary(call(dot(id('flags'), 'includes'), str(flag)), spelled, id(`structure${i}`))));
		});
		const readKeys = armReadsSlots(built);
		const blank = (accessor: string): boolean => {
			const kinds = slotFacts.kindsIn(arm.kind, accessor);
			return kinds.length > 0 && kinds.every((kind) => input.admitsOnlyWhitespace.includes(kind));
		};
		const candidates = (input.querySlots[arm.kind] ?? []).map(([accessor]) => accessor).filter((accessor) => !readKeys.has(accessor) && !arm.tested.base.includes(accessor) && !blank(accessor));
		const passed = unreadSlot(unreadInArm(arm.path, built, fallbackRoutes), (accessor) => slotRead('node', arm.kind, accessor));
		if (candidates.length > 0 || passed !== undefined) {
			const lost = candidates.reduceRight<Expression>((otherwise, accessor) => {
				const meaning = meaningWithout(input.tokens[arm.kind]?.includes(accessor) === true ? closed : []);
				const lostFrom = (slot: Primary): Expression => call(value('lostIn'), slot, arm.tested.others.includes(accessor) ? t.true : t.false, ...meaning);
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
		if (arm.heldSlots.length === listsHeld.length) {
			body.push(ret(id(`structure${spelledTemplates.length}`)));
			return;
		}
		if (input.containers.some((container) => container.kinds.includes(arm.kind) && container.held.some((route) => arm.heldSlots.includes(route.name)) && !container.held.every((route) => arm.heldSlots.includes(route.name))))
			throw new Error(`portable projection: ${arm.path} states only some slots of its container, which the reader doesn't generate yet`);
		body.push(ret(call(value('withHeld'), id(`structure${spelledTemplates.length}`), id('held'), takenItems, heldReader)));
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
				const listed = (route.list ?? route.multiple) === true;
				const seated = ternary(binary(raw, '===', id('undefined')), readsList(route) ? t.array() : id('undefined'), call(value('slotValue'), raw, seatOf(route, container.kind), listed ? t.true : t.false, route.list === false ? t.false : t.true, t.false));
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
				body.push(constant('opened', call(value('openedOr'), id('node'), id(openerOf(pending, [container.kind], container.kind)))));
				body.push(constant('found', ternary(or([binary(id('opened'), '===', id('node')), call(dot(id('Array'), 'isArray'), id('opened'))]), id('undefined'), id('opened'))));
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

	const readOnlyCases = Object.entries(input.readOnly).map(([kind, held]) => {
		const facets = held.map(({ facet, slots, spellings = {} }) => ({ name: `item_${facet}`, facet, texts: [...new Set([...slots, ...Object.keys(spellings)])].filter((text) => slots.includes(spellings[text] ?? text)) }));
		return t.switchCase({
			labels: num(Number(kind)),
			statements: [block(...facets.map(({ name, facet }) => constant(name, facetText(Number(kind), facet))), ret(or(facets.flatMap(({ name, texts }) => texts.map((text) => binary(id(name), '===', str(text)))))))]
		});
	});
	const readOnly = constant('readOnly', lambda(block(t.switchStatement({ value: paren(itemKind()), body: t.switchBody(...readOnlyCases, t.switchDefault({ statements: [ret(t.false)] })) })), 'item'));
	const kindFunctions: Statement[] = [];
	const dispatch: ReturnType<B['switchCase']>[] = [];
	const armsByKind = new Map<number, ProjectionArm[]>();
	for (const arm of input.arms) armsByKind.set(arm.kind, [...(armsByKind.get(arm.kind) ?? []), arm]);
	const folded = (kind: number): readonly ProjectionArm[] => (input.folds[kind] ?? []).flatMap((member) => armsByKind.get(member) ?? []);
	const readKinds = [...new Set([...armsByKind.keys(), ...Object.keys(input.folds).map(Number).filter((kind) => folded(kind).length > 0)])].sort((a, b) => a - b);
	for (const kind of readKinds) {
		const arms = armsByKind.get(kind) ?? [];
		const containers = [...new Set((arms[0]?.facts ?? []).flatMap((fact) => fact.container ?? []))];
		const placedFor = (stated: (fact: Fact) => boolean): Expression =>
			containers.reduceRight<Expression>((otherwise, container) => {
				const facts = arms[0]!.facts.filter((fact) => fact.container === container);
				const kept = facts.flatMap((fact, i) => (stated(fact) ? [i] : []));
				const found = kept.length === 0 ? id('undefined') : call(id(placedOf(kind, container, facts, kept)), id('node'), id('container'));
				return ternary(and([binary(id('container'), '!==', id('undefined')), binary(dot(id('container'), '$type'), '===', num(container))]), found, otherwise);
			}, id('undefined'));
		const placed = placedFor(() => true);
		const own = input.entries[kind]?.length ? pathOf(kind, 'node') : id('undefined');
		const cases = [...new Set([...arms, ...folded(kind)].map((arm) => arm.path))].map((path) => {
			const ofPath = arms.filter((candidate) => candidate.path === path);
			const arm = ofPath.find((candidate) => candidate.pick === undefined) ?? ofPath[0];
			const members = folded(kind).filter((candidate, i, all) => candidate.path === path && all.findIndex((other) => other.path === path && other.kind === candidate.kind) === i);
			const placedOn = (found: ProjectionArm): Expression =>
				found.kind !== kind || found.facts.every((fact) => statesItself(fact) || states(found, fact)) ? id('placed') : ternary(binary(id('placed'), '===', id('undefined')), id('undefined'), placedFor((fact) => states(found, fact)));
			const callOf = (found: ProjectionArm) => call(id(armNameOf(found)), id('node'), id('held'), placedOn(found), id('carried'), id('mode'), id('extra'));
			const armCall = (found: ProjectionArm): Expression =>
				found !== arm ? callOf(found) : ofPath.filter((other) => other !== arm).reduceRight<Expression>((otherwise, picked) => ternary(picksArm(picked), callOf(picked), otherwise), callOf(found));
			const chosen = members.reduceRight<Expression>(
				(otherwise, member) => ternary(binary(binary(id('fold'), '!==', id('undefined')), '&&', binary(call(id('fold'), num(kind)), '===', num(member.kind))), armCall(member), otherwise),
				arm === undefined ? call(value('unclaimed'), id('node'), id('carried'), binary(id('mode'), '===', num(2))) : armCall(arm)
			);
			return [path, chosen] as const;
		});
		const unread = containerKinds.has(kind) ? call(id(`readContainer${kind}`), id('node'), id('carried'), id('mode')) : call(value('unclaimed'), id('node'), id('carried'), binary(id('mode'), '===', num(2)));
		const settledPath = containers.length === 0 ? onlyPath(kind) : undefined;
		const guards: Statement[] = [];
		scoped(guards, () => {
			const held = (input.tokens[kind] ?? []).map((accessor) => spread(call(value('asList'), slotRead('node', kind, accessor))));
			const blocked = call(value('blockedBy'), id('node'), t.array(...held), ...(readOnlyCases.length === 0 ? [] : [id('readOnly')]));
			const kept_ = ret(call(value('kept'), id('node'), object(pair('reason', id('blocked'))), id('carried')));
			guards.push(
				constant('blocked', blocked),
				...(input.tokens[kind] === undefined && !commentKinds.includes(kind) ? [when(binary(id('blocked'), '===', str('opaque')), opaqueError(input.kindNames[kind] ?? `kind ${kind}`))] : []),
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
						settledPath !== undefined
							? ret(cases.find(([path]) => path === settledPath)?.[1] ?? unread)
							: t.switchStatement({
									value: paren(containers.length === 0 ? own : ternary(binary(id('placed'), '===', id('undefined')), own, binary(dot(id('placed'), 'path'), '??', own))),
									body: t.switchBody(...cases.map(([path, chosen]) => t.switchCase({ labels: str(path), statements: [ret(chosen)] })), t.switchDefault({ statements: [ret(unread)] }))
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
	const throughCases = [...throughSlots].sort(([a], [b]) => a - b).map(([kind, accessors]) => t.switchCase({ labels: num(kind), statements: [ret(or([...accessors].sort().map((accessor) => binary(id('accessor'), '===', str(accessor)))))] }));
	const readThrough = constant(
		'readThrough',
		lambda(block(t.switchStatement({ value: paren(id('kind')), body: t.switchBody(...throughCases, t.switchDefault({ statements: [ret(t.false)] })) })), 'kind', 'accessor')
	);
	const settledBy = (at: Expression, result: Expression) => call(value('settled'), at, result, id('carried'), ...(throughCases.length === 0 ? [] : [id('readThrough')]));
	const isWrapper = (): Operand => paren(kindIn(dot(id('node'), '$type'), wrappers));
	const dispatched = (node: Expression) => call(id('dispatchNode'), node, id('container'), id('held'), id('carried'), id('mode'), id('fold'), id('extra'));
	const settledRead = () => settledBy(id('node'), dispatched(call(value('handed'), id('node'))));
	const builtAsPlainObject = [...armsByKind].flatMap(([kind, arms]) => (arms.every(({ arm }) => arm.builder === undefined && arm.seated === 'config') ? [kind] : [])).sort((a, b) => a - b);
	const commentedRead = () => call(value('commented'), id('node'), settledRead(), id('isComment'), id('read'), id('carried'));
	const settledNode =
		commentKinds.length === 0
			? settledRead()
			: builtAsPlainObject.length === 0
				? commentedRead()
				: ternary(paren(kindIn(dot(id('node'), '$type'), builtAsPlainObject)), settledRead(), commentedRead());
	const commentTest = commentKinds.length === 0 ? [] : [constant('isComment', lambda(kindIn(id('kind'), commentKinds), 'kind'))];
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
	const idCases = input.arms
		.filter((arm) => arm.arm.literal !== undefined && input.idPaths[arm.kind] === arm.path)
		.sort((a, b) => a.kind - b.kind)
		.map(({ kind, path, arm: { literal } }) =>
			t.switchCase({
				labels: num(kind),
				statements: [ret(object(pair('$path', str(path)), ...(literal!.value === undefined ? [] : [pair('$value', typeof literal!.value === 'boolean' ? (literal!.value ? t.true : t.false) : num(literal!.value))])))]
			})
		);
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
	const settledRoot = settledBy(id('node'), kindsAlone.length === 0 ? readRoot : call(id('readAlone'), id('node'), id('carried')));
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

	return {
		root: moduleOf([...kindSetFunctions, ...foldFunctions, readOnly, ...facetStatements, ...setsStatements, ...routeStatements, ...readerFunctions, ...openerFunctions, ...seatStatements, ...unreadFunctions, ...placedFunctions, ...armFunctions, ...kindFunctions, ...containerFunctions, ...commentTest, readThrough, dispatchNode, readNode, readId, readAny, ...(kindsAlone.length === 0 ? [] : [readAlone]), project], input.retain),
		diagnostics
	};
}
