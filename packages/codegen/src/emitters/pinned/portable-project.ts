import { GENERATED_HEADER_TEXT } from '../../util/generated-source.ts';
import type { QueryPlan, QuerySubject, SlotSubject, StepAnchor } from '@sittir/types';
import type { PortableSeat, PortableSlotRoute, PortableStep } from '@sittir/types';
import type { ProjectionArm, ProjectionEmitInput } from '../inputs/portable-project.ts';
import type { EmitBuilt } from './index.ts';
import { codeKit, pinnedGapsOf, regexOf, type B, type Built, type Expression, type Operand, type Primary, type Statement } from './code.ts';

export function emitPortableProjection(builders: B, input: ProjectionEmitInput, pin: string): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const { id, dot, call, str, num, binary, paren, ternary, ret, block, when, constant } = codeKit(t);
	const parameterOf = (name: string) => t.requiredParameter({ name });
	const lambda = (body: Expression | Built<B['statementBlock']>, first: string, ...rest: readonly string[]) =>
		t.arrowFunction.callSignature({ parameters: t.formalParameters(t.formalParametersElements(parameterOf(first), ...rest.map(parameterOf))), body });
	const not = (value: Operand) => t.unaryExpression({ operator: '!', argument: value });
	const or = (parts: readonly Operand[]): Operand => (parts.length === 0 ? t.false : parts.reduce((left, right) => binary(left, '||', right)));
	const and = (parts: readonly Operand[]): Operand => (parts.length === 0 ? t.true : parts.reduce((left, right) => binary(left, '&&', right)));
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

	const slotValues = (node: Primary, kind: number, slot: number): Expression => {
		const entry = input.querySlots[kind]?.find(([, n]) => n === slot);
		if (entry === undefined) return t.array();
		const [accessor, , keywordRead, storage, keywordKindRead, blankRead, spellingsRead] = entry;
		const [keyword, keywordKind, blank, spellings] = [keywordRead ?? undefined, keywordKindRead ?? undefined, blankRead ?? undefined, spellingsRead ?? undefined];
		if (keyword !== undefined) return call(value('keywordValues'), node, str(accessor), str(keyword), keywordKind === undefined ? id('undefined') : num(keywordKind));
		if (blank !== undefined || spellings !== undefined) return call(value('accessedValues'), node, str(accessor));
		return call(value('storedValues'), node, str(accessor), str(storage));
	};
	const itemsIn = (node: Primary, subject: SlotSubject, known?: number): Expression => {
		const kinds = Object.keys(subject.slots).map(Number);
		if (known !== undefined) return subject.slots[known] === undefined ? t.array() : slotValues(node, known, subject.slots[known]!);
		return kinds.reduceRight<Expression>((otherwise, kind) => ternary(binary(dot(node, '$type'), '===', num(kind)), slotValues(node, kind, subject.slots[kind]!), otherwise), t.array());
	};

	interface Reached {
		readonly list?: Primary;
		readonly node?: Primary;
		readonly kind?: number;
	}
	const listOf = (reached: Reached): Primary => reached.list ?? t.array(reached.node!);
	const subjectsOf = (reached: Reached, subject: QuerySubject): Primary => {
		if ('self' in subject) return listOf(reached);
		if (reached.node !== undefined) return paren(itemsIn(reached.node, subject, reached.kind));
		return call(dot(reached.list!, 'flatMap'), lambda(ternary(call(value('isNode'), id('item')), itemsIn(id('item'), subject), t.array()), 'item'));
	};
	const textOf = (item: Primary) => call(value('valueText'), item, id('fixedText'));
	let depth = 0;
	const fresh = (base: string) => `${base}${depth}`;
	const anchored = (list: Primary, anchor: StepAnchor | undefined): Primary => (anchor === undefined ? list : call(value('anchoredValues'), list, str(anchor)));

	const planOf = (plan: QueryPlan<QuerySubject>, reached: Reached): Operand => {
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
					lambda(block(constant(text, textOf(id(item))), ret(binary(binary(id(text), '!==', id('undefined')), '&&', call(dot(regexOf(t, { source: plan.pattern, flags: 'u' }), 'test'), id(text))))), item)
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
				depth++;
				try {
					return some(anchored(children, plan.anchor), planOf(plan.of, { node: id(child) }), child);
				} finally {
					depth--;
				}
			}
			case 'not':
				return not(paren(planOf(plan.of, reached)));
			case 'and':
				return and(plan.of.map((part) => paren(planOf(part, reached))));
			case 'or':
				return or(plan.of.map((part) => paren(planOf(part, reached))));
		}
	};

	const reachedBy = (steps: readonly PortableStep[], kind: number | undefined, root = 'node'): Reached => {
		let reached: Reached = { node: id(root), ...(kind === undefined ? {} : { kind }) };
		for (const step of steps) {
			const list: Primary =
				reached.node !== undefined
					? anchored(paren(itemsIn(reached.node, step, reached.kind)), step.anchor)
					: call(dot(call(dot(reached.list!, 'filter'), value('isNode')), 'flatMap'), lambda(anchored(paren(itemsIn(id('held'), step)), step.anchor), 'held'));
			reached = { list };
		}
		return reached;
	};

	const pathFunctions: Statement[] = [];
	const cases = Object.entries(input.entries)
		.map(([kind, entries]) => [Number(kind), entries] as const)
		.filter(([, entries]) => entries.length > 0)
		.sort(([a], [b]) => a - b)
		.map(([kind, entries]) => {
			const name = `pathOf${kind}`;
			const holds = entries.map((entry, i) => constant(`held${i}`, and(entry.test.map((condition) => paren(planOf(condition.plan, reachedBy(condition.via, kind)))))));
			const picks = entries.map((entry, i) => when(and([id(`held${i}`), ...entry.refinedBy.map((j) => not(id(`held${j}`)))]), ret(str(entry.path))));
			pathFunctions.push(constant(name, lambda(block(...holds, ...picks, ret(id('undefined'))), 'node')));
			return t.switchCase({ labels: num(kind), statements: [ret(call(id(name), id('node')))] });
		});

	const fixed = () => id('fixedText');
	const spread = (entries: Expression) => t.spreadElement(entries);
	const strings = (texts: readonly string[]) => t.array(...texts.map(str));
	const numbers = (values: readonly number[]) => t.array(...values.map(num));
	const object = (...members: Parameters<B['object']>) => t.object(...members);
	const pair = (name: string, held: Expression) => t.pair({ key: /^[A-Za-z_$][\w$]*$/.test(name) ? name : str(name), value: held });
	const optional = (name: string, held: string, value_: Expression) => spread(paren(ternary(binary(id(held), '===', id('undefined')), object(), object(pair(name, value_)))));

	const chainsOf = (seat: PortableSeat): readonly (readonly string[])[] => {
		const within = seat.within ?? [];
		if (within.length === 0 || within.some((container) => container.slots !== undefined)) return [];
		const chain = within.flatMap((container) => [...(container.through ?? []), container.key]);
		return within[0]!.builder === undefined || chain.length === 1 ? [chain] : [chain, chain.slice(1)];
	};

	const seatedBy = (route: PortableSlotRoute): Expression => {
		let unwrapped: Primary = id('item');
		const direct = [...new Set(route.seats.flatMap((seat) => (seat.within === undefined ? seat.kinds : [])))];
		const chains = [...new Map(route.seats.flatMap(chainsOf).map((chain) => [chain.join('.'), chain])).values()].sort((a, b) => b.length - a.length);
		if (chains.length > 0) {
			const opened = call(value('through'), id('item'), ...chains.map(strings));
			unwrapped = direct.length === 0 ? opened : paren(ternary(binary(call(value('isNode'), id('item')), '&&', paren(kindIn(dot(id('item'), '$type'), direct))), id('item'), opened));
		}
		let spelled: Primary = id('held');
		const tokens = new Map(route.seats.flatMap((seat) => Object.entries(seat.tokens ?? {}).map(([text, kind]) => [kind, text] as const)));
		for (const [kind, text] of tokens) spelled = call(value('spelledToken'), spelled, num(kind), str(text));
		const leaves = new Map(route.seats.flatMap((seat) => (seat.pattern === undefined || (seat.texts ?? []).length === 0 ? [] : [[`${seat.texts!.join(',')}:${seat.pattern.source}`, seat] as const])));
		for (const seat of leaves.values()) spelled = call(value('leafText'), spelled, numbers(seat.texts!), regexOf(t, seat.pattern!));
		const items = call(value('asList'), unwrapped);
		return tokens.size === 0 && leaves.size === 0 ? items : call(dot(items, 'map'), lambda(spelled, 'held'));
	};

	const hopsOf = (route: PortableSlotRoute, root: string, prefix: string): { readonly statements: readonly Statement[]; readonly last: string } => {
		const statements: Statement[] = [];
		let last = root;
		let list = false;
		for (let i = 0; i < route.steps.length; i++) {
			const step = route.steps[i]!;
			const name = `${prefix}_${i}`;
			const read = (at: Primary) => call(value('stepped'), at, str(step.key), ...(step.stored === undefined ? [] : [str(step.stored)]));
			let reached: Expression = list ? call(dot(id(last), 'flatMap'), lambda(call(value('asList'), read(id('at'))), 'at')) : read(id(last));
			if (step.kinds !== undefined) {
				const admits = (held: string) => some(call(value('valueKinds'), id(held)), kindIn(id('kind'), step.kinds!), 'kind');
				const whole = paren(reached);
				reached = list || step.many === true ? call(dot(call(value('asList'), whole), 'filter'), lambda(admits('at'), 'at')) : ternary(admits(`${name}_read`), id(`${name}_read`), id('undefined'));
				if (!(list || step.many === true)) statements.push(constant(`${name}_read`, whole));
			}
			statements.push(constant(name, reached));
			last = name;
			if (step.many === true) {
				list = true;
				if (step.builder !== undefined) i++;
			}
		}
		return { statements, last };
	};

	const unsupported = (arm: ProjectionArm): void => {
		const found = [
			arm.arm.scalar !== undefined && 'a scalar value',
			arm.arm.content !== undefined && 'a content slot',
			arm.arm.literal !== undefined && 'a literal',
			arm.arm.carriesNode === true && 'a carried node',
			[...arm.arm.slots, ...(arm.arm.readOnly ?? [])].some((route) => route.requires !== undefined || route.emptyContainer === true) && 'a required or emptied slot',
			arm.arm.when.some((test) => 'empty' in test || 'spelled' in test) && 'a `when` that fills the structure',
			arm.readable.some((flag) => arm.arm.flags[flag]?.template !== undefined) && 'a flag template'
		].filter((reason) => reason !== false);
		if (found.length > 0) throw new Error(`portable projection: ${arm.path} at kind ${arm.kind} has ${found.join(', ')}, which the reader doesn't generate yet`);
	};

	const armFunction = (arm: ProjectionArm): Statement => {
		unsupported(arm);
		const body: Statement[] = [];
		const factIndexes = arm.facts.map((_, i) => `index${i}`);
		const itemLists = new Map<string, string>();
		arm.facts.forEach((fact, i) => {
			const slot = `${fact.slot}:${fact.items.slots[fact.container]}`;
			let items = itemLists.get(slot);
			if (items === undefined) {
				items = `${fact.slot}_items`;
				itemLists.set(slot, items);
				body.push(constant(items, itemsIn(id('container'), fact.items, fact.container)));
			}
			const item = id('decoration');
			const free = factIndexes.slice(0, i).map((index) => binary(id('position'), '!==', id(index)));
			const same = fact.same === undefined ? [] : [call(value('sameText'), call(value('textsOf'), listOf(reachedBy(fact.same.item, undefined, 'decoration')), fixed()), call(value('textsOf'), listOf(reachedBy(fact.same.node, arm.kind)), fixed()))];
			const holds = and([call(value('isNode'), item), ...free, paren(planOf(fact.test, { node: item })), ...same]);
			const found = call(dot(id(items), 'findIndex'), lambda(holds, 'decoration', 'position'));
			const earlier = arm.facts.flatMap((other, j) => (j < i && other.name === fact.name ? [binary(id(`index${j}`), '>=', num(0))] : []));
			const gates = [...(fact.own === undefined ? [] : [paren(planOf(fact.own, { node: id('node'), kind: arm.kind }))]), ...(earlier.length === 0 ? [] : [not(paren(or(earlier)))])];
			body.push(constant(`index${i}`, gates.length === 0 ? found : ternary(and(gates), found, t.unaryExpression({ operator: '-', argument: num(1) }))));
			const spelled = fact.spelled === undefined || fact.same !== undefined ? t.array() : call(value('textsOf'), listOf(reachedBy([fact.spelled], undefined, 'decoration')), fixed());
			body.push(constant(`fact${i}`, call(value('factAt'), id(`index${i}`), id(items), lambda(spelled, 'decoration'))));
		});
		const held = (predicate: (fact: (typeof arm.facts)[number]) => boolean): readonly Operand[] => arm.facts.flatMap((fact, i) => (predicate(fact) ? [binary(id(`index${i}`), '>=', num(0))] : []));
		const pathFact = arm.facts.findIndex((fact) => fact.path === arm.path);
		if (pathFact >= 0) {
			const before = arm.facts.flatMap((fact, i) => (i < pathFact && fact.path !== undefined ? [binary(id(`index${i}`), '>=', num(0))] : []));
			body.push(when(or([binary(id(`index${pathFact}`), '<', num(0)), ...before]), ret(id('undefined'))));
		}
		arm.arm.presets.forEach((preset, i) => {
			if ((preset.text === undefined && preset.kind === undefined) || preset.steps.at(-1)?.mounted !== undefined) return;
			const { statements, last } = hopsOf({ name: '', steps: preset.steps, multiple: false, seats: [] }, 'node', `preset${i}`);
			const text = `preset${i}_text`;
			const contradicts =
				preset.text === undefined
					? some(call(value('valueKinds'), id(last)), binary(id('kind'), '!==', num(preset.kind!)), 'kind')
					: binary(binary(id(text), '!==', id('undefined')), '&&', not(call(dot(strings(preset.among ?? [preset.text]), 'includes'), id(text))));
			body.push(...statements);
			if (preset.text !== undefined) body.push(constant(text, textOf(id(last))));
			body.push(when(binary(not(call(dot(id('Array'), 'isArray'), id(last))), '&&', paren(contradicts)), ret(id('undefined'))));
		});
		const flagNames = [...new Set([...Object.keys(arm.flags), ...arm.facts.flatMap((fact) => (fact.flag === undefined ? [] : [fact.flag]))])];
		const setBy = (flag: string): readonly Operand[] => {
			const plan = arm.flags[flag];
			return [...(plan === undefined ? [] : [paren(planOf(plan, { node: id('node'), kind: arm.kind }))]), ...held((fact) => fact.flag === flag)];
		};
		const unbuilt = flagNames.filter((flag) => !arm.readable.includes(flag)).flatMap(setBy);
		if (unbuilt.length > 0) body.push(when(or(unbuilt), ret(id('undefined'))));
		body.push(
			constant(
				'flags',
				t.array(...arm.readable.filter((flag) => setBy(flag).length > 0).map((flag) => spread(paren(ternary(or(setBy(flag)), strings([flag]), t.array())))))
			)
		);
		const names = [...new Set(arm.facts.map((fact) => fact.name))];
		body.push(constant('at', object(...names.map((name) => optionalFact(name, arm)))));
		const routes = [...arm.arm.slots, ...(arm.arm.readOnly ?? [])];
		const members: Parameters<B['object']> = [pair('$path', str(arm.path))];
		members.push(spread(paren(ternary(binary(dot(id('flags'), 'length'), '===', num(0)), object(), object(pair('$flags', id('flags')))))));
		if (arm.facts.length > 0) members.push(pair('$at', id('at')));
		const read = (held_: Expression) => call(id('read'), held_);
		for (const name of new Set(routes.map((route) => route.name))) {
			const own = routes.filter((route) => route.name === name).sort((a, b) => b.steps.length - a.steps.length);
			const values = own.map((route, i) => {
				const prefix = `${name}${i}`;
				const { statements, last } = hopsOf(route, 'node', prefix);
				body.push(...statements);
				const reads = route.reads;
				const kept = reads === undefined ? id(last) : call(dot(call(value('asList'), id(last)), 'filter'), lambda(some(call(value('valueKinds'), id('at')), kindIn(id('kind'), reads), 'kind'), 'at'));
				return call(value('presentValue'), kept);
			});
			body.push(constant(`${name}_value`, values.slice(1).reduce<Expression>((first, next) => binary(first, '??', next), values[0]!)));
			const seat = `seat_${name}`;
			body.push(constant(seat, lambda(seatedBy(own[0]!), 'item')));
			if (own[0]!.list ?? own[0]!.multiple) members.push(pair(name, call(dot(call(dot(call(value('asList'), id(`${name}_value`)), 'flatMap'), id(seat)), 'map'), lambda(read(id('item')), 'item'))));
			else members.push(optional(name, `${name}_value`, read(call(value('oneOf'), call(id(seat), call(value('oneOf'), id(`${name}_value`)))))));
		}
		for (const route of arm.held) {
			if (routes.some((own) => own.name === route.name)) continue;
			const prefix = `held_${route.name}`;
			const { statements, last } = hopsOf(route, 'container', prefix);
			const taken = arm.facts.flatMap((fact, i) => (fact.slot === route.name ? [binary(id('position'), '!==', id(`index${i}`))] : []));
			const seat = `seat_${route.name}`;
			body.push(...statements, constant(`${route.name}_value`, call(value('presentValue'), id(last))), constant(seat, lambda(seatedBy(route), 'item')));
			const all = call(value('asList'), id(`${route.name}_value`));
			const rest = taken.length === 0 ? all : call(dot(all, 'filter'), lambda(and(taken), '_', 'position'));
			members.push(optional(route.name, `${route.name}_value`, call(dot(call(dot(rest, 'flatMap'), id(seat)), 'map'), lambda(read(id('item')), 'item'))));
		}
		body.push(ret(object(...members)));
		const name = `${arm.path.replaceAll('.', '_')}$${arm.kind}`;
		return t.exportStatementDefaultDeclaration({ content: constant(name, lambda(block(...body), 'node', 'container', 'read')) });
	};

	const optionalFact = (name: string, arm: ProjectionArm) => {
		const found = arm.facts.flatMap((fact, i) => (fact.name === name ? [id(`fact${i}`)] : []));
		const first = found.slice(1).reduce<Expression>((held_, next) => binary(held_, '??', next), found[0]!);
		return spread(paren(ternary(binary(paren(first), '===', id('undefined')), object(), object(pair(name, first)))));
	};

	const armFunctions = input.arms.map(armFunction);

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
	const pathOf = t.exportStatementDefaultDeclaration({
		content: constant(
			'pathOf',
			lambda(block(t.switchStatement({ value: paren(dot(id('node'), '$type')), body: t.switchBody(...cases, t.switchDefault({ statements: [ret(id('undefined'))] })) })), 'node')
		)
	});
	const header = t.comment.line(` ${GENERATED_HEADER_TEXT}`);
	const names = [...used].sort();
	const importValues = t.importStatement.clauseFrom({
		importClause: t.importClause(t.namedImports(...names.map((name) => t.importSpecifier.name({ name })) as [never, ...never[]])),
		source: str(input.imports.values)
	});
	return { root: t.program({ statements: [importValues.$trivia.leading(header), fixedTextFunction, ...kindSetFunctions, ...pathFunctions, pathOf, ...armFunctions] }), diagnostics: [] };
}
