import { GENERATED_HEADER_TEXT, isAscii, unicodeEscape } from '../../util/generated-source.ts';
import type * as T from '@semmetree/typescript';
import type { PinnedBuilders, PinnedKinds } from './engine.ts';

export type B = PinnedBuilders;
export type Built<F> = F extends (...args: never[]) => infer R ? R : never;
type ConfigOf<F> = F extends (config: infer C, ...rest: never[]) => unknown ? Extract<C, object> : never;
type SlotOf<F, K extends string> = ConfigOf<F> extends infer C ? (C extends { readonly [P in K]?: infer V } ? Exclude<V, undefined> : never) : never;
export type Expression = T.Expression.Bound | Built<B['identifier']> | Built<B['number']['decimal']> | Built<B['true']> | Built<B['false']>;
export type Primary = T.PrimaryExpression.Bound | Built<B['identifier']>;
export type Argument = Expression | Built<B['spreadElement']>;
export type Operand = Expression;
type Operator = SlotOf<B['binaryExpression'], 'operator'>;
export type Statement =
	| Built<B['returnStatement']>
	| Built<B['lexicalDeclaration']>
	| Built<B['ifStatement']>
	| Built<B['switchStatement']>
	| Built<B['throwStatement']>
	| Built<B['statementBlock']>
	| Built<B['typeAliasDeclaration']>
	| Built<B['expressionStatement']>
	| Built<B['tryStatement']>
	| Built<B['forInStatement']>;
export type Consequence = Exclude<Statement, Built<B['lexicalDeclaration']> | Built<B['typeAliasDeclaration']>>;
export type TypeNode = string | T.Type.Bound | T.RestType.Bound;
export type TypeArgument = TypeNode;
export type UnionArm = string | T.PrimaryType.Bound | T.ReadonlyType.Bound;
export type Annotated = TypeNode | PinnedKinds['VoidKeyword'];

const docText = (lines: readonly string[]): string => (lines.length === 1 ? `* ${lines[0]} ` : `*\n${lines.map((line) => (line === '' ? ' *' : ` * ${line}`)).join('\n')}\n `);

export class Unfit extends Error {}

export class PinnedGap extends Unfit {}

const ESCAPES: Readonly<Record<string, string>> = { '\\': '\\', "'": "'", '\n': 'n', '\r': 'r', '\t': 't' };

const isPlain = (unit: string): boolean => unit >= ' ' && unit < '\u0080' && unit !== '\\' && unit !== "'";

export function stringOf(t: B, text: string): Built<B['stringSingle']> {
	const parts: (string | Built<B['escapeSequence']>)[] = [];
	let run = '';
	for (const unit of text.split('')) {
		if (isPlain(unit)) {
			run += unit;
			continue;
		}
		if (run !== '') parts.push(run);
		run = '';
		parts.push(t.escapeSequence(Object.hasOwn(ESCAPES, unit) ? ESCAPES[unit]! : unicodeEscape(unit)));
	}
	if (run !== '') parts.push(run);
	return t.stringSingle(...parts);
}

export function regexOf(t: B, pattern: { readonly source: string; readonly flags: string }): Built<B['regex']> | Built<B['parenthesizedExpression']['sequence']> {
	if (isAscii(pattern.source)) return t.regex({ pattern: new RegExp(pattern.source, pattern.flags).source, ...(pattern.flags === '' ? {} : { flags: pattern.flags }) });
	return t.parenthesizedExpression.sequence(t.newExpression({ callee: 'RegExp', arguments: t.arguments(stringOf(t, pattern.source), stringOf(t, pattern.flags)) }));
}

export const pinnedGapsOf = <T extends object>(builders: T, pin: string): T => {
	const wrap = (value: object, name: string): object =>
		new Proxy(value, {
			get: (target, key, receiver) => {
				const held: unknown = Reflect.get(target, key, receiver);
				const fixed = Object.getOwnPropertyDescriptor(target, key);
				if (typeof key !== 'string' || typeof held !== 'function' || (fixed !== undefined && !fixed.configurable && !fixed.writable)) return held;
				return wrap(held, `${name}.${key}`);
			},
			apply: (target, self, args) => {
				try {
					return Reflect.apply(target as (...args: unknown[]) => unknown, self, args);
				} catch (error) {
					if (error instanceof Unfit) throw error;
					throw new PinnedGap(`the pinned builders (${pin}) can't express ${name}: ${error instanceof Error ? error.message : String(error)}`);
				}
			}
		});
	return wrap(builders, 'b') as T;
};

export const alike = <K, V>(entries: readonly (readonly [K, V])[]): readonly (readonly [readonly K[], V])[] =>
	[...Map.groupBy(entries, ([, held]) => JSON.stringify(held)).values()].map((group) => [group.map(([key]) => key), group[0]![1]] as const);

export function codeKit(t: B, kinds: PinnedKinds) {
	const id = (name: string) => t.identifier(name);
	const dot = (object: Primary, property: string) => t.memberExpression({ object, operator: '.', property });
	const call = (callee: Primary | PinnedKinds['Import'], ...args: Argument[]) => t.callExpressionCall({ callee: callee, arguments: t.arguments(...args) });
	const builderRef = (builder: string) => builder.split('.').reduce<Built<B['identifier']> | Built<B['memberExpression']>>((object, property) => dot(object, property), id('b'));
	const str = (text: string) => stringOf(t, text);
	const num = (value: number) => t.number.decimal(String(value));
	const key = (name: string) => (/^[A-Za-z_$][\w$]*$/.test(name) ? name : str(name));
	const objectOf = (members: readonly (Built<B['pair']> | Built<B['spreadElement']>)[]) => {
		const [first, ...rest] = members;
		return first === undefined ? t.object() : t.object(first, ...rest);
	};
	const obj = (entries: readonly (readonly [string, Expression])[]) => objectOf(entries.map(([name, value]) => t.pair({ key: key(name), value })));
	const binary = (left: Operand, operator: Operator, right: Operand) => t.binaryExpression({ left, operator, right });
	const and = (parts: readonly Operand[]): Operand | undefined => (parts.length === 0 ? undefined : parts.reduce((left, right) => binary(left, '&&', right)));
	const paren = (value: Expression) => t.parenthesizedExpression.sequence(value);
	const typeIs = (value: Operand, name: string) => binary(t.unaryExpression({ operator: 'typeof', argument: value }), '===', str(name));
	const ternary = (condition: Operand, consequence: Expression, alternative: Expression) => t.ternaryExpression({ condition, consequence, alternative });
	const ret = (value?: Expression) => t.returnStatement(value);
	const block = (...statements: Statement[]) => t.statementBlock(...statements);
	const when = (condition: Expression, consequence: Consequence) => t.ifStatement({ condition: paren(condition), consequence });
	const constant = (name: string, value: Expression) => t.lexicalDeclaration({ kind: 'const', declarators: [t.variableDeclaratorPlain({ name, value })] });
	const kindSwitch = (subject: Expression, members: readonly number[]) =>
		t.switchStatement({
			value: paren(subject),
			body: t.switchBody(...members.map((member, i) => t.switchCase({ labels: num(member), statements: i === members.length - 1 ? [ret(t.true)] : [] })), t.switchDefault({ statements: [ret(t.false)] }))
		});
	const typeRef = (name: string, first: TypeArgument, ...rest: TypeArgument[]) => t.genericType({ type: name, typeArguments: t.typeArguments(first, ...rest) });
	const queried = (segments: readonly string[]): SlotOf<B['typeQueryMemberExpression'], 'object'> =>
		segments.length === 1 ? segments[0]! : t.typeQueryMemberExpression({ object: queried(segments.slice(0, -1)), operator: '.', property: segments.at(-1)! });
	const builtType = (builder: string) => typeRef('ReturnType', t.typeQuery({ expression: queried(['b', ...builder.split('.')]) }));
	const armsOf = (kind: PinnedKinds['OrTypeExpression'] | PinnedKinds['AndTypeExpression'], type: TypeNode): readonly TypeNode[] => (typeof type === 'object' && type.$type === kind ? type.types() : [type]);
	const union = (types: readonly TypeNode[]): TypeNode => {
		const [first, second, ...rest] = types.flatMap((type) => armsOf(kinds.OrTypeExpression, type)) as UnionArm[];
		return second === undefined ? first! : t.orTypeExpression(first!, second, ...rest);
	};
	const intersection = (types: readonly TypeNode[]): TypeNode => {
		const [first, second, ...rest] = types.flatMap((type) => armsOf(kinds.AndTypeExpression, type)) as UnionArm[];
		return second === undefined ? first! : t.andTypeExpression(first!, second, ...rest);
	};
	const arrow = (name: string, type: TypeNode, body: Built<B['statementBlock']>, returns?: TypeNode, more: readonly (readonly [string, TypeNode])[] = []) =>
		t.arrowFunction.callSignature({
			parameters: t.formalParameters(
				t.formalParametersElements(
					t.requiredParameter({ name, type: t.typeAnnotation(type) }),
					...more.map(([parameter, annotated]) => t.requiredParameter({ name: parameter, type: t.typeAnnotation(annotated) }))
				)
			),
			...(returns === undefined ? {} : { returnType: t.typeAnnotation(returns) }),
			body
		});
	const listOf = (value: Operand) => paren(binary(value, '??', t.array()));
	const flagged = (value: Primary, flag: string) => call(dot(listOf(dot(value, '$modifiers')), 'includes'), str(flag));
	const shaped = (property: string, type: TypeNode, optional = false) =>
		t.objectType({ opening: '{', members: [t.propertySignature({ readonly: true, name: property, ...(optional ? { optional } : {}), type: t.typeAnnotation(type) })], closing: '}' });
	const raise = (message: Expression) => t.throwStatement(t.newExpression({ callee: 'Error', arguments: t.arguments(message) }));
	const kindOf = (value: Primary) => ternary(typeIs(value, 'number'), value, dot(value, '$type'));
	const header = () => t.comment.line(` ${GENERATED_HEADER_TEXT}`);
	const doc = (...lines: string[]) => t.comment.block(docText(lines));
	const specifier = (name: string) => t.importSpecifier.name({ name });
	const typeSpecifier = (name: string) => t.importSpecifier.name({ typeOnly: true, name });
	const renamed = (name: string, alias: string, typeOnly?: boolean) => t.importSpecifier.as({ ...(typeOnly === true ? { typeOnly: true } : {}), export: name, name: alias });
	const clause = (specifiers: readonly (Built<B['importSpecifier']['name']> | Built<B['importSpecifier']['as']>)[]) => {
		const [first, ...rest] = specifiers;
		return t.importClause(t.namedImports(first!, ...rest));
	};
	const imported = (source: string, ...specifiers: Parameters<typeof clause>[0]) => t.importStatement.clauseFrom({ importClause: clause(specifiers), source: str(source) });
	const typeImported = (source: string, ...specifiers: Parameters<typeof clause>[0]) => t.importStatement.clauseFrom({ typeOnly: true, importClause: clause(specifiers), source: str(source) });
	const values = (source: string, ...names: string[]) => imported(source, ...names.map(specifier));
	const types = (source: string, ...names: string[]) => typeImported(source, ...names.map(specifier));
	const defaultImport = (source: string, name: string) => t.importStatement.clauseFrom({ importClause: t.importClause.defaultImport({ identifier: id(name) }), source: str(source) });
	const literal = (text: string) => t.literalType(str(text));
	const member = (name: string, type: Annotated) => t.propertySignature({ readonly: true, name, type: t.typeAnnotation(type) });
	const lambda = (names: readonly string[], body: Expression | Built<B['statementBlock']>, type?: string) => {
		const [first, ...rest] = names.map((name) => t.requiredParameter({ name, ...(type === undefined ? {} : { type: t.typeAnnotation(type) }) }));
		return t.arrowFunction.callSignature({ parameters: first === undefined ? t.formalParameters() : t.formalParameters(t.formalParametersElements(first, ...rest)), body });
	};
	const switched = <K>(on: string, cases: readonly (readonly [labels: readonly K[], result: Statement])[], label: (key: K) => Expression, otherwise: Expression) =>
		t.switchStatement({
			value: paren(id(on)),
			body: t.switchBody(
				...cases.flatMap(([labels, result]) => labels.map((held, i) => t.switchCase({ labels: label(held), statements: i === labels.length - 1 ? [result] : [] }))),
				t.switchDefault({ statements: [ret(otherwise)] })
			)
		});
	const freeze = (value: Expression) => call(dot(id('Object'), 'freeze'), value);
	return { defaultImport, header, doc, specifier, typeSpecifier, renamed, imported, typeImported, values, types, literal, member, lambda, freeze, id, dot, call, builderRef, str, num, key, obj, objectOf, binary, and, paren, typeIs, ternary, ret, block, switched, when, constant, kindSwitch, typeRef, queried, builtType, union, intersection, arrow, listOf, flagged, shaped, raise, kindOf };
}
