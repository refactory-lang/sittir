import type { SlotModifierTests } from '@sittir/model/portable-read-table';
import type { PortableQueryEmitInput } from '../inputs/portable-query.ts';
import { codeKit, pinnedGapsOf, type B, type Expression, type Statement } from './code.ts';
import type { PinnedKinds } from './engine.ts';
import type { EmitBuilt } from './index.ts';

type Data = null | boolean | number | string | readonly Data[] | { readonly [key: string]: Data | undefined };

export function emitPortableQuery(builders: B, input: PortableQueryEmitInput, pin: string, kinds: PinnedKinds): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const { id, call, str, num, obj, paren, ret, block, constant, objectOf, freeze, header, types, values } = codeKit(t, kinds);
	const typed = (name: string, type: string, held: Expression) => t.lexicalDeclaration({ kind: 'const', declarators: [t.variableDeclaratorPlain({ name, type: t.typeAnnotation(type), value: held })] });
	const exported = (name: string, held: Expression, type: string) => t.exportStatementDefaultDeclaration({ content: typed(name, type, held) });
	const parameter = (name: string) => t.requiredParameter({ name, type: t.typeAnnotation(name === 'kind' ? kinds.NumberKeyword : kinds.StringKeyword) });
	const lambda = (names: readonly [string, ...string[]], body: ReturnType<typeof block>, returns?: string) => {
		const [first, ...rest] = names;
		return t.arrowFunction.callSignature({ parameters: t.formalParameters(t.formalParametersElements(parameter(first), ...rest.map(parameter))), ...(returns === undefined ? {} : { returnType: t.typeAnnotation(returns) }), body });
	};
	const written = (data: Data | undefined): Expression => {
		if (data === null) return t.null;
		if (data === undefined) return id('undefined');
		if (typeof data === 'string') return str(data);
		if (typeof data === 'number') return num(data);
		if (typeof data === 'boolean') return data ? t.true : t.false;
		return Array.isArray(data) ? t.array(...data.map(written)) : obj(Object.entries(data).flatMap(([name, held]) => (held === undefined ? [] : [[name, written(held)] as const])));
	};

	const typeNames = new Set(['QueryModifiers', 'QueryPaths', 'QuerySlotModifiers']);
	const constants = new Map<string, string>();
	const declarations: Statement[] = [];
	const shared = (base: string, type: string, data: Data): Expression => {
		const key = JSON.stringify(data);
		let name = constants.get(key);
		if (name === undefined) {
			name = `${base}${constants.size}`;
			constants.set(key, name);
			typeNames.add(type);
			declarations.push(typed(name, type, written(data)));
		}
		return id(name);
	};

	const switched = <K>(on: string, cases: readonly (readonly [labels: readonly K[], result: Statement])[], label: (key: K) => ReturnType<typeof str> | ReturnType<typeof num>, otherwise: Expression) =>
		t.switchStatement({
			value: paren(id(on)),
			body: t.switchBody(
				...cases.flatMap(([labels, result]) => labels.map((held, i) => t.switchCase({ labels: label(held), statements: i === labels.length - 1 ? [result] : [] }))),
				t.switchDefault({ statements: [ret(otherwise)] })
			)
		});
	const alike = <K, V>(entries: readonly (readonly [K, V])[]): readonly (readonly [readonly K[], V])[] => [...Map.groupBy(entries, ([, held]) => JSON.stringify(held)).values()].map((group) => [group.map(([key]) => key), group[0]![1]] as const);
	const byKind = <V>(record: Readonly<Record<number, V>>): readonly (readonly [readonly number[], V])[] => alike(Object.entries(record).map(([kind, held]) => [Number(kind), held] as const));
	const none = id('undefined');
	const answering = <K>(names: readonly [on: string, ...string[]], cases: Parameters<typeof switched<K>>[1], label: Parameters<typeof switched<K>>[2], otherwise: Expression) =>
		cases.length === 0 ? t.arrowFunction.callSignature({ parameters: t.formalParameters(), body: otherwise }) : lambda(names, block(switched(names[0], cases, label, otherwise)));

	const declaredCases = (names: readonly string[]) => (names.length === 0 ? [] : [[names, ret(t.true)] as const]);
	const namesOf = (held: readonly object[]): readonly string[] => [...new Set(held.flatMap((modifiers) => Object.keys(modifiers)))].sort();

	const queryPaths = exported(
		'queryPaths',
		lambda(
			['path'],
			block(
				switched(
					'path',
					input.paths.map(({ path, kinds: always, tested, test }) => [
						[path],
						ret(
							objectOf([
								t.pair({ key: 'kinds', value: t.array(...[...always, ...tested.map(({ kind }) => kind)].sort((a, b) => a - b).map(num)) }),
								...(test === undefined ? [] : [t.pair({ key: 'reads', value: id(test) })])
							])
						)
					]),
					str,
					none
				)
			)
		),
		'QueryPaths'
	);
	const queryModifiers = exported(
		'queryModifiers',
		freeze(
			t.object(
				t.pair({
					key: 'planOf',
					value: answering(
						['kind', 'modifier'],
						byKind(input.modifiers).map(([held, plans]) => [held, switched('modifier', alike(Object.entries(plans)).map(([names, plan]) => [names, ret(plan === null ? t.null : shared('plan', 'QueryPlan', plan as unknown as Data))]), str, none)]),
						num,
						none
					)
				}),
				t.pair({ key: 'isDeclared', value: answering(['modifier'], declaredCases(namesOf(Object.values(input.modifiers))), str, t.false) })
			)
		),
		'QueryModifiers'
	);
	const slots = Object.values(input.slotModifiers).flatMap((held: SlotModifierTests) => Object.entries(held));
	const slotFunctions = new Map<string, string>();
	const slotDeclarations: Statement[] = [];
	const testedBy = (held: SlotModifierTests[string]): Expression => {
		const key = JSON.stringify(held);
		let name = slotFunctions.get(key);
		if (name === undefined) {
			name = `slot${slotFunctions.size}`;
			slotFunctions.set(key, name);
			slotDeclarations.push(constant(name, lambda(['modifier'], block(switched('modifier', alike(Object.entries(held)).map(([names, test]) => [names, ret(shared('test', 'kind' in test ? 'SlotModifierRefusal' : 'SlotModifierTest', test as unknown as Data))]), str, none)))));
		}
		return call(id(name), id('modifier'));
	};
	const querySlotModifiers = exported(
		'querySlotModifiers',
		freeze(
			t.object(
				t.pair({
					key: 'testOf',
					value: answering(
						['kind', 'slot', 'modifier'],
						byKind(input.slotModifiers).map(([held, bySlot]) => [held, switched('slot', alike(Object.entries(bySlot)).map(([names, modifiers]) => [names, ret(testedBy(modifiers))]), str, none)]),
						num,
						none
					)
				}),
				t.pair({
					key: 'isDeclared',
					value: answering(
						['slot', 'modifier'],
						[...Map.groupBy(slots, ([slot]) => slot)].sort(([a], [b]) => (a < b ? -1 : 1)).map(([slot, held]) => [[slot], switched('modifier', declaredCases(namesOf(held.map(([, modifiers]) => modifiers))), str, t.false)]),
						str,
						t.false
					)
				})
			)
		),
		'QuerySlotModifiers'
	);
	const tests = [...new Set(input.paths.flatMap(({ test }) => test ?? []))];
	const imports = [
		types(input.imports.types, ...[...typeNames].sort()).$trivia.leading(header()),
		...(tests.length === 0 ? [] : [values(input.imports.is, ...tests)])
	];
	return { root: t.program({ statements: [...imports, ...declarations, ...slotDeclarations, queryPaths, queryModifiers, querySlotModifiers] }), diagnostics: [] };
}
