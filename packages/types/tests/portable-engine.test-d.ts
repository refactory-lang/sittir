import type { FeatureContract, WithFeatures } from '../src/index.ts';
import type * as V from '../src/vocabulary/index.ts';

declare const classes: WithFeatures<{ classes: true }>;
declare const chaining: WithFeatures<{ 'optional-chaining': true }>;
const x = { $path: 'identifier', $value: 'x' } as const;

classes.build.statement.return({ expression: x });
// @ts-expect-error a bare 1 is one language's short form, not every language's
classes.build.statement.return({ expression: 1 });
classes.build.declaration.type.class({ name: x, members: [] });
// @ts-expect-error the contract has no structs, so the path builds nothing
classes.build.declaration.type.struct({ name: x });
// @ts-expect-error python has classes and builds no block, so no contract with classes builds one
classes.build.statement.block({ statements: [] });
chaining.build.statement.block({ statements: [] });
// @ts-expect-error a slot takes no kind the contract lacks
classes.build.statement.if({ condition: x, statements: [{ $path: 'declaration.type.struct', name: x }] });

export function read(source: string) {
	const file = classes.parse(source);
	const [item] = file.statements ?? [];
	if (item !== undefined) classes.build.statement.if({ condition: x, statements: [item] });
	if (classes.is.statement.return(item)) {
		// @ts-expect-error a node or a text reads as the path too, and neither has a `$path`
		void item.$path;
		if (typeof item === 'string') return item;
		if (classes.isNode(item)) return item.$type;
		const path: 'statement.return' | `statement.return.${string}` = item.$path;
		return [path, item.expression] as const;
	}
	// @ts-expect-error a value outside the contract may have this path too, so only a guard looks into it
	if (typeof item === 'object' && '$path' in item && item.$path === 'statement.return') return item.expression;
	if (classes.is.expression.call(item) && typeof item === 'object' && !classes.isNode(item)) return item.callee;
	return undefined;
}

export function aValueThatHoldsNoNodeNeedsNoCheck(value: { readonly $path: `expression.${string}` }) {
	return classes.is.expression.call(value) ? value.callee : undefined;
}

export function methodsComeWithClasses(engine: WithFeatures<{ classes: true }>) {
	return engine.build.declaration.member.method({ name: x, parameters: [] });
}

export function aGuardSaysNothingItCannot(kind: number, other: unknown) {
	if (!classes.is.statement.return(kind)) {
		const stillANumber: [typeof kind] extends [never] ? never : true = true;
		return stillANumber;
	}
	if (classes.is.statement.return(other)) {
		// @ts-expect-error an unknown value may be a kind id or a node, which has no `$path`
		return other.$path;
	}
	return undefined;
}

export function aProjectionKeepsAPathTheContractLacks(node: { readonly $type: number }) {
	const value = classes.project(node);
	return typeof value === 'object' && '$path' in value && value.$path === 'declaration.type.struct';
}

export function aFailedGuardRulesOutNoNode(mixed: { readonly $type: number } | { readonly $path: 'statement.return' } | undefined) {
	if (classes.is.statement.return(mixed)) return undefined;
	const stillMayBeANode: { readonly $type: number } extends typeof mixed ? true : never = true;
	// @ts-expect-error the node is still there, so what is left is more than nothing
	const gone: undefined = mixed;
	return [stillMayBeANode, gone];
}

export function aKindIdStaysInTheNarrowedType(value: number | { readonly $path: `expression.${string}` }) {
	if (!classes.is.expression.call(value)) return undefined;
	// @ts-expect-error a kind id may answer true, and it has no `$path`
	void value.$path;
	return typeof value === 'object' ? value.callee : value;
}

export function aTextStaysOnlyWhereAGuardTakesOne(declared: string | { readonly $path: 'declaration.function' }, jump: string | { readonly $path: 'statement.break' }) {
	// no language with classes reads a bare text as a function declaration
	const path = classes.is.declaration.function(declared) ? declared.$path : undefined;
	if (!classes.is.statement.break(jump)) return path;
	// @ts-expect-error python reads `break` as its statement, so a text may answer true
	void jump.$path;
	return typeof jump === 'string' ? jump : jump.$path;
}

export function aLanguageWithoutTheContractDecidesNothing(imported: string | { readonly $path: 'declaration.import' }) {
	// only python reads a bare text as an imported name's declaration, and python has no optional chaining
	return chaining.is.declaration.import(imported) ? imported.$path : undefined;
}

export function aFailedGuardKeepsWhatItsTypeCannotNameExactly(clause: string | { readonly $path: 'clause.case.match' }, method: string | V.Declaration.Member.Method<FeatureContract<{ classes: true }>>) {
	if (!classes.is.clause.case.label(clause)) {
		// @ts-expect-error a `match` clause fails the guard, so it is still there
		void clause.toUpperCase();
	}
	if (!classes.is.declaration.member.method.static(method)) {
		// @ts-expect-error a method that is not static fails the guard, so it is still there
		void method.toUpperCase();
	}
}

export function aFailedGuardOfAKindPathRulesItOut(source: string) {
	const [item] = classes.parse(source).statements ?? [];
	if (classes.is.statement.return(item)) return undefined;
	const gone: [Extract<typeof item, { readonly $path: 'statement.return' }>] extends [never] ? true : never = true;
	return gone;
}

export function aTrueGuardReadsItsMembersBesideAStructureItCannotHold(value: { readonly $path: 'statement.return'; readonly expression: 1 } | { readonly $path: `literal.${string}` }) {
	return classes.is.statement.return(value) ? value.expression : undefined;
}
