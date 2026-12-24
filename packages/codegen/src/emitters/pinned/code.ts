import { GENERATED_HEADER_TEXT, isAscii, unicodeEscape } from '../../util/generated-source.ts';
import type { PinnedBuilders, PinnedKinds } from './engine.ts';

export type B = PinnedBuilders;
export type Built<F> = F extends (...args: never[]) => infer R ? R : never;
type ConfigOf<F> = F extends (config: infer C, ...rest: never[]) => unknown ? Extract<C, object> : never;
type SlotOf<F, K extends string> = ConfigOf<F> extends infer C ? (C extends { readonly [P in K]?: infer V } ? Exclude<V, undefined> : never) : never;
export type Expression = SlotOf<B['pair'], 'value'>;
export type Primary = SlotOf<B['memberExpression'], 'object'>;
export type Argument = Expression | Built<B['spreadElement']>;
export type Operand = SlotOf<B['binaryExpression'], 'left'>;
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
export type TypeNode = string | Built<B['functionType']> | Built<B['arrayType']> | Built<B['tupleType']> | Built<B['restType']> | Built<B['genericType']> | Built<B['literalType']> | Built<B['unionType']> | Built<B['lookupType']> | Built<B['typeQuery']> | Built<B['objectType']> | Built<B['readonlyType']> | Built<B['indexTypeQuery']> | Built<B['parenthesizedType']> | Built<B['qualifiedIdentifier']>;
export type TypeArgument = TypeNode | Built<B['intersectionType']>;

export type Annotated = TypeArgument | Built<B['constructorType']> | Built<B['objectType']['curly']> | PinnedKinds['VoidKeyword'];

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
	return t.parenthesizedExpression.sequence(t.newExpression({ function: 'RegExp', arguments: t.arguments(stringOf(t, pattern.source), stringOf(t, pattern.flags)) }));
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

export function codeKit(t: B) {
	const id = (name: string) => t.identifier(name);
	const dot = (object: Primary, property: string) => t.memberExpression({ object, operator: '.', property });
	const call = (callee: Primary, ...args: Argument[]) => t.callExpressionCall({ function: callee, arguments: t.arguments(...args) });
	const builderRef = (builder: string) => builder.split('.').reduce<Built<B['identifier']> | Built<B['memberExpression']>>((object, property) => dot(object, property), id('b'));
	const str = (text: string) => stringOf(t, text);
	const num = (value: number) => t.number.decimal(String(value));
	const key = (name: string) => (/^[A-Za-z_$][\w$]*$/.test(name) ? name : str(name));
	const obj = (entries: readonly (readonly [string, Expression])[]) => t.object(...entries.map(([name, value]) => t.pair({ key: key(name), value })));
	const binary = (left: Operand, operator: Operator, right: Operand) => t.binaryExpression({ left, operator, right });
	const and = (parts: readonly Operand[]): Operand | undefined => (parts.length === 0 ? undefined : parts.reduce((left, right) => binary(left, '&&', right)));
	const paren = (value: Expression) => t.parenthesizedExpression.sequence(value);
	const typeIs = (value: Operand, name: string) => binary(t.unaryExpression({ operator: 'typeof', argument: value }), '===', str(name));
	const ternary = (condition: Operand, consequence: Expression, alternative: Expression) => t.ternaryExpression({ condition, consequence, alternative });
	const ret = (value?: Expression) => t.returnStatement(value);
	const block = (...statements: Statement[]) => t.statementBlock(...statements);
	const when = (condition: Expression, consequence: Consequence) => t.ifStatement({ condition: paren(condition), consequence });
	const constant = (name: string, value: Expression) => t.lexicalDeclaration({ kind: 'const', declarators: [t.variableDeclaratorPlain({ name, value })] });
	const typeRef = (name: string, first: TypeArgument, ...rest: TypeArgument[]) => t.genericType({ name, typeArguments: t.typeArguments(first, ...rest) });
	const queried = (segments: readonly string[]): SlotOf<B['typeQueryMemberExpression'], 'object'> => {
		if (segments.length === 1) return segments[0]!;
		const [object, property] = [queried(segments.slice(0, -1)), segments.at(-1)!];
		try {
			return t.typeQueryMemberExpression({ object, operator: '.', property });
		} catch (error) {
			if (!(error instanceof PinnedGap)) throw error;
			return t.typeQuerySubscriptExpression({ object, index: str(property) });
		}
	};
	const builtType = (builder: string) => typeRef('ReturnType', t.typeQuery({ expression: queried(['b', ...builder.split('.')]) }));
	const union = (types: readonly TypeNode[]): TypeNode => types.reduce((left, right) => t.unionType({ left, right }));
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
	const raise = (message: Expression) => t.throwStatement(t.newExpression({ function: 'Error', arguments: t.arguments(message) }));
	const kindOf = (value: Primary) => ternary(typeIs(value, 'number'), value, dot(value, '$type'));
	const kinded = union(['number', shaped('$type', 'number')]);
	const header = () => t.comment.line(` ${GENERATED_HEADER_TEXT}`);
	const doc = (...lines: string[]) => t.comment.block(docText(lines));
	const specifier = (name: string) => t.importSpecifier.name({ name });
	const typeSpecifier = (name: string) => t.importSpecifier.name({ typeKeyword: 'type', name });
	const renamed = (name: string, alias: string, typeOnly?: boolean) => t.importSpecifier.as({ ...(typeOnly === true ? { typeKeyword: 'type' as const } : {}), name, alias });
	const clause = (specifiers: readonly (Built<B['importSpecifier']['name']> | Built<B['importSpecifier']['as']>)[]) => {
		const [first, ...rest] = specifiers;
		return t.importClause(t.namedImports(first!, ...rest));
	};
	const imported = (source: string, ...specifiers: Parameters<typeof clause>[0]) => t.importStatement.clauseFrom({ importClause: clause(specifiers), source: str(source) });
	const typeImported = (source: string, ...specifiers: Parameters<typeof clause>[0]) => t.importStatement.clauseFrom({ typeKeyword: 'type', importClause: clause(specifiers), source: str(source) });
	const values = (source: string, ...names: string[]) => imported(source, ...names.map(specifier));
	const types = (source: string, ...names: string[]) => typeImported(source, ...names.map(specifier));
	const literal = (text: string) => t.literalType(str(text));
	const member = (name: string, type: Annotated) => t.propertySignature({ readonly: true, name, type: t.typeAnnotation(type) });
	const lambda = (names: readonly string[], body: Expression, type?: string) => {
		const [first, ...rest] = names.map((name) => t.requiredParameter({ name, ...(type === undefined ? {} : { type: t.typeAnnotation(type) }) }));
		return t.arrowFunction.callSignature({ parameters: first === undefined ? t.formalParameters() : t.formalParameters(t.formalParametersElements(first, ...rest)), body });
	};
	const freeze = (value: Expression) => call(dot(id('Object'), 'freeze'), value);
	return { header, doc, specifier, typeSpecifier, renamed, imported, typeImported, values, types, literal, member, lambda, freeze, id, dot, call, builderRef, str, num, key, obj, binary, and, paren, typeIs, ternary, ret, block, when, constant, typeRef, queried, builtType, union, arrow, listOf, flagged, shaped, raise, kindOf, kinded };
}
