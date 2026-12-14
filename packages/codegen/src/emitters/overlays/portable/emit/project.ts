import { GENERATED_HEADER_TEXT } from '../../../../util/generated-source.ts';
import { loadPinnedBuild } from '../../../../bootstrap/pinned.ts';
import { readPin } from '../../../../bootstrap/bootstrap.ts';
import type { QueryPlan, QuerySlotEntry, QuerySubject, SlotSubject, StepAnchor } from '../../../../../../types/src/query.ts';
import type { PortableStep } from '../../../../../../types/src/portable.ts';
import { codeKit, pinnedGapsOf, regexOf, type B, type Built, type Expression, type Operand, type Primary, type Statement } from './code.ts';

export interface ProjectionEntry {
	readonly path: string;
	readonly test: readonly { readonly via: readonly PortableStep[]; readonly plan: QueryPlan<QuerySubject> }[];
	readonly refinedBy: readonly number[];
}

export interface ProjectionEmitInput {
	readonly grammar: string;
	readonly imports: { readonly values: string };
	readonly querySlots: Readonly<Record<number, readonly QuerySlotEntry[]>>;
	readonly fixedText: Readonly<Record<number, string>>;
	readonly entries: Readonly<Record<number, readonly ProjectionEntry[]>>;
}

export function emitProjectionModule(builders: B, input: ProjectionEmitInput, pin: string): Built<B['program']> {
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

	const reachedBy = (steps: readonly PortableStep[], kind: number): Reached => {
		let reached: Reached = { node: id('node'), kind };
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
	return t.program({ statements: [importValues.$trivia.leading(header), fixedTextFunction, ...kindSetFunctions, ...pathFunctions, pathOf] });
}

export async function emitProjectionInProcess(input: ProjectionEmitInput): Promise<string> {
	const pinned = await loadPinnedBuild();
	using engine = await pinned.common.createEngine(pinned.typescript.default);
	return String(engine.render(emitProjectionModule(engine.build, input, readPin())));
}
