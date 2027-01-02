import type {
	AmbientDeclaration,
	ExportStatementDefaultDeclaration,
	ExportStatementDefaultDeclarationDefaultKw,
	ExpressionStatement,
	ExportStatementDefaultFrom,
	GenericType,
	InterfaceDeclaration,
	LookupType,
	PropertySignature,
	QualifiedIdentifier,
	TypeAliasDeclaration,
	TypeParameter,
	OrTypeExpression
} from '@semmetree/typescript';
import { isNode, parsedTypescript, type Kinds, type Span, type Statement, type TypescriptSource } from './pinned-typescript.ts';
import { isPlaceName } from './facts.ts';
import { ANY_WITH, type ArityArm, arityOfArms, DEFAULT_FORM, type Declared, EXCLUDE, type FeatureIndex, MODIFIED, MODIFIER, GATED, type DeclaredSlot, type SlotArity, PATH_FACTS, SLOT, SUB_KIND_OF, TEXT } from './vocabulary.ts';

interface Source extends Omit<TypescriptSource, 'spelled'> {
	readonly text: (item: object | number) => string;
}

function identifier(name: { readonly $type: number } | number, kinds: readonly number[], source: Source): string {
	const spelled = source.text(name);
	if (typeof name !== 'number' && !kinds.includes(name.$type)) throw new Error(`vocabulary: ${spelled} is not a plain identifier; name slots and namespaces by identifiers`);
	return spelled;
}

async function parsed(code: string): Promise<{ readonly statements: readonly Statement[]; readonly source: Source }> {
	const { statements, source } = await parsedTypescript(code);
	const text = (item: object | number): string => {
		const spelled = source.spelled(item);
		if (typeof item !== 'number' && spelled.includes('\\')) throw new Error(`vocabulary: ${spelled} spells a name with an escape; spell it plainly, as the reader compares names as written`);
		return spelled;
	};
	return { statements, source: { K: source.K, engine: source.engine, span: source.span, text } };
}

export async function vocabularyDeclaredInProcess(code: string): Promise<Declared[]> {
	const { statements, source } = await parsed(code);
	const declared: Declared[] = [];
	collect(statements, [], declared, source);
	return declared;
}

export async function vocabularyFeatureIndexInProcess(code: string): Promise<FeatureIndex> {
	const { statements, source } = await parsed(code);
	const { K, text } = source;
	let marker: FeatureIndex['marker'] = null;
	const exports: string[] = [];
	for (const statement of statements) {
		if (isNode(statement) && statement.$type === K.ExportStatementDefaultFrom) {
			const from = exportedFrom(statement, source);
			if (from !== undefined) exports.push(from);
			continue;
		}
		const node = unwrap(statement, K);
		if (marker !== null || node?.$type !== K.InterfaceDeclaration) continue;
		const key = markerKey(node, source);
		if (key !== undefined) marker = { name: text(node.name()), key, parents: heritageNames(node.extendsTypeClause(), source) };
	}
	return { marker, exports };
}

type Wrapped =
	| Statement
	| ReturnType<ExportStatementDefaultDeclaration.Parsed['content']>
	| ReturnType<ExportStatementDefaultDeclarationDefaultKw.Parsed['content']>
	| ReturnType<AmbientDeclaration.Parsed['content']>
	| ReturnType<ExpressionStatement.Parsed['expression']>;

function unwrap(node: Wrapped, K: Kinds): Exclude<Wrapped, number | undefined> | undefined {
	if (!isNode(node)) return undefined;
	switch (node.$type) {
		case K.ExportStatementDefaultDeclaration:
		case K.ExportStatementDefaultDeclarationDefaultKw:
		case K.AmbientDeclaration:
			return unwrap(node.content(), K);
		case K.ExpressionStatement:
			return unwrap(node.expression(), K);
		default:
			return node;
	}
}

function collect(statements: readonly Statement[], scope: readonly string[], out: Declared[], source: Source): void {
	const { K } = source;
	for (const statement of statements) {
		const node = unwrap(statement, K);
		if (node === undefined) continue;
		if (node.$type === K.InternalModule || node.$type === K.Module) {
			const name = node.name();
			if (isNode(name) && (name.$type === K.StringSingle || name.$type === K.StringDouble)) {
				const augmented: Declared[] = [];
				collect(node.body()?.statements() ?? [], scope, augmented, source);
				const kind = augmented.find((d) => d.path !== undefined);
				if (kind !== undefined) throw new Error(`vocabulary: the kind ${kind.path} is declared inside the module augmentation ${source.text(name)}; declare a kind in a namespace`);
				continue;
			}
			collect(node.body()?.statements() ?? [], [...scope, identifier(name, [K.Identifier, K.QualifiedIdentifier], source)], out, source);
			continue;
		}
		if (node.$type === K.InterfaceDeclaration) declare(node, scope, out, source);
		if (node.$type === K.TypeAliasDeclaration) declareText(node, scope, out, source);
	}
}

type AliasType =
	| ReturnType<LookupType.Parsed['indexType']>
	| ReturnType<TypeAliasDeclaration.Parsed['value']>
	| ReturnType<GenericType.Parsed['typeArguments']>[number]
	| ReturnType<OrTypeExpression.Parsed['types']>[number]
	| ReturnType<TypeParameter.Parsed['default']>
	| Annotation;

function stringIndex(index: AliasType | undefined, source: Source): string | undefined {
	const { K, text } = source;
	if (!isNode(index) || index.$type !== K.LiteralType) return undefined;
	const literal = index.content();
	return isNode(literal) && (literal.$type === K.StringSingle || literal.$type === K.StringDouble) ? text(literal).slice(1, -1) : undefined;
}

function textsPath(type: AliasType | undefined, source: Source): string | undefined {
	const { K, text } = source;
	if (!isNode(type) || type.$type !== K.GenericType || text(type.type()) !== TEXT) return undefined;
	return stringIndex(type.typeArguments()[1], source);
}

function flagNames(type: AliasType | undefined, source: Source): string[] {
	const { K } = source;
	if (isNode(type) && type.$type === K.OrTypeExpression) return type.types().flatMap((member) => flagNames(member, source));
	const name = stringIndex(type, source);
	if (name === undefined) throw new Error(`vocabulary: ${MODIFIED} names its modifiers as a union of string literals`);
	return [name];
}

function aliasTarget(value: AliasType, source: Source): string | undefined {
	const { K, text } = source;
	if (!isNode(value) || value.$type !== K.GenericType) return undefined;
	const name = value.type();
	if (name.$type !== K.QualifiedIdentifier) return undefined;
	const spelled = text(name);
	return spelled.startsWith('V.') ? spelled.slice(2) : undefined;
}

function placeIn(declaration: TypeAliasDeclaration.Parsed, scope: readonly string[], source: Source): string {
	const value = declaration.value();
	const place = stringIndex(value, source);
	if (place !== undefined && isPlaceName(place)) return place;
	throw new Error(`vocabulary: the ${DEFAULT_FORM} of ${scope.join('.')} is ${source.text(value)}; write a kind beneath it as V.…<G>, or a form of the bindings as a text like 'Path'`);
}

function declareText(declaration: TypeAliasDeclaration.Parsed, scope: readonly string[], out: Declared[], source: Source): void {
	const { K, text } = source;
	const value = declaration.value();
	if (text(declaration.name()).startsWith(ANY_WITH)) {
		out.push({ qname: [...scope, text(declaration.name())].join('.'), path: undefined, parent: undefined, heritage: [], restated: [], slots: [], shared: true });
		return;
	}
	if (scope.length === 0 && text(declaration.name()) === PATH_FACTS) {
		out.push({ qname: PATH_FACTS, path: undefined, parent: undefined, heritage: [], restated: [], slots: [], facts: isNode(value) ? stringsWithin(value, source) : [] });
		return;
	}
	const target = aliasTarget(value, source);
	if (scope.length > 0 && text(declaration.name()) === DEFAULT_FORM) {
		out.push({ qname: scope.join('.'), path: undefined, parent: undefined, heritage: [], restated: [], slots: [], defaultForm: target === undefined ? { place: placeIn(declaration, scope, source) } : { name: target } });
		return;
	}
	if (target !== undefined) {
		out.push({ qname: [...scope, text(declaration.name())].join('.'), path: undefined, parent: undefined, heritage: [], restated: [], slots: [], target });
		return;
	}
	const flagged = isNode(value) && value.$type === K.GenericType && text(value.type()) === MODIFIED ? value : undefined;
	const [looked, named] = flagged === undefined ? [value, undefined] : flagged.typeArguments();
	const path = textsPath(looked, source);
	if (path === undefined) return;
	const flags = flagged === undefined ? [] : flagNames(named, source).sort();
	out.push({
		qname: [...scope, text(declaration.name())].join('.'),
		path,
		parent: scope.length === 0 ? undefined : scope.join('.'),
		heritage: [],
		restated: [],
		slots: flags.map((name) => ({ name, optional: true, type: MODIFIER, modifier: true, references: [], literals: [] })),
		text: true
	});
}

function declare(declaration: InterfaceDeclaration.Parsed, scope: readonly string[], out: Declared[], source: Source): void {
	const { K, text } = source;
	let path: string | undefined;
	const slots: DeclaredSlot[] = [];
	for (const member of declaration.body().members() ?? []) {
		if (member.$type !== K.PropertySignature) continue;
		const name = identifier(member.name(), [K.Identifier], source);
		const annotation = member.type();
		const typed = annotation;
		if (name === '$path') {
			path = kindPath(declaration, annotation, source);
			continue;
		}
		slots.push({
			name,
			optional: member.optional(),
			type: annotation === undefined ? 'any' : text(annotation),
			...arityOf(annotation, source),
			modifier: isNode(annotation) && annotation.$type === K.Identifier && text(annotation) === MODIFIER,
			...(isNode(annotation) && annotation.$type === K.GenericType && text(annotation.type()) === MODIFIER ? { fact: true as const } : {}),
			references: typed === undefined ? [] : references(typed, source),
			...(typed !== undefined && slotted(typed, source) ? { slotted: true as const } : {}),
			...(typed !== undefined && slotAdmitsNull(typed, source) ? { admitsNull: true as const } : {}),
			literals: annotation === undefined ? [] : (stringLiterals(annotation, source) ?? []),
			...(isNode(annotation) && annotation.$type === K.ObjectType ? { keys: (annotation.members() ?? []).flatMap((key) => (key.$type === K.PropertySignature ? [propertyName(key, source)] : [])) } : {})
		});
	}
	const heritage = declaration.extendsTypeClause();
	const parent = heritage === undefined ? undefined : vocabularyReference(heritage, source);
	out.push({
		qname: [...scope, text(declaration.name())].join('.'),
		path,
		parent,
		heritage: heritageNames(heritage, source),
		restated: restatedKeys(heritage, source),
		slots,
		...(path === undefined ? boundPaths(declaration, source) : {})
	});
}

function kindPath(declaration: InterfaceDeclaration.Parsed, annotation: Annotation | undefined, source: Source): string | undefined {
	const { K, text } = source;
	if (!isNode(annotation)) return undefined;
	const name = text(declaration.name());
	if (annotation.$type === K.LiteralType && stringIndex(annotation, source) !== undefined) throw new Error(`vocabulary: ${name} spells its $path; declare it as a type parameter whose default is its path`);
	if (annotation.$type !== K.Identifier) return undefined;
	const parameter = text(annotation);
	const declared = (declaration.typeParameters() ?? []).find((at) => text(at.name()) === parameter);
	const path = stringIndex(declared?.default(), source);
	if (path === undefined) throw new Error(`vocabulary: ${name} declares $path as ${parameter}, which is no type parameter whose default is its path`);
	return path;
}

const stringsWithin = (node: Parameters<Source['engine']['query']>[0], source: Source): string[] =>
	[...source.engine.query(node).$descendants.ofType(source.K.LiteralType)].flatMap((literal) => stringLiterals(literal, source) ?? []);

function boundPaths(declaration: InterfaceDeclaration.Parsed, source: Source): { readonly within: readonly string[]; readonly without: readonly string[] } {
	const { K, text, engine } = source;
	const constraints = (declaration.typeParameters() ?? []).flatMap((parameter) => parameter.constraint() ?? []).filter(isNode);
	const without = constraints.flatMap((constraint) =>
		[...engine.query(constraint).$descendants.ofType(K.GenericType)].flatMap((generic) => {
			const [, excluded] = text(generic.type()) === EXCLUDE ? generic.typeArguments() : [];
			return isNode(excluded) ? stringsWithin(excluded, source) : [];
		})
	);
	return { within: constraints.flatMap((constraint) => stringsWithin(constraint, source)).filter((path) => !without.includes(path)), without };
}

function propertyName(member: PropertySignature.Parsed, source: Source): string {
	const { K, text } = source;
	const name = member.name();
	return typeof name !== 'number' && (name.$type === K.StringSingle || name.$type === K.StringDouble) ? text(name).slice(1, -1) : text(name);
}

function qualifiedNames(heritage: Heritage, source: Source): QualifiedIdentifier.Parsed[] {
	const { K, engine } = source;
	return heritage.flatMap((type) => {
		if (!isNode(type)) return [];
		if (type.$type === K.QualifiedIdentifier) return [type, ...engine.query(type).$descendants.ofType(K.QualifiedIdentifier)];
		return type.$type === K.GenericType ? [...engine.query(type).$descendants.ofType(K.QualifiedIdentifier)] : [];
	});
}

function vocabularyReference(heritage: Heritage, source: Source, within?: Span): string | undefined {
	const { text, span } = source;
	for (const name of qualifiedNames(heritage, source)) {
		const at = span(name);
		if (within !== undefined && (at === undefined || at.start < within.start || at.end > within.end)) continue;
		const reference = text(name);
		if (reference.startsWith('V.')) return reference.slice(2);
	}
	return undefined;
}

type PropertySignatureType = NonNullable<ReturnType<PropertySignature.Parsed['type']>>;

type Annotation = PropertySignatureType;

function arrayType(type: Annotation | undefined, source: Source): boolean {
	const { K } = source;
	if (!isNode(type)) return false;
	if (type.$type === K.ArrayType) return true;
	return type.$type === K.ReadonlyType && arrayType(type.type(), source);
}

const FEATURES = 'features.';

function featuresIn(type: Annotation | undefined, source: Source): readonly string[] {
	const { K, text, engine } = source;
	if (!isNode(type)) return [];
	const names = [...(type.$type === K.QualifiedIdentifier ? [type] : []), ...engine.query(type).$descendants.ofType(K.QualifiedIdentifier)];
	return names.map((name) => text(name)).filter((name) => name.startsWith(FEATURES)).map((name) => name.slice(FEATURES.length));
}

function arityArms(type: Annotation | undefined, source: Source): readonly ArityArm[] {
	const { K, text } = source;
	if (!isNode(type)) return ['one'];
	if (type.$type === K.OrTypeExpression) return type.types().flatMap((member) => arityArms(member, source));
	if (type.$type !== K.GenericType || text(type.type()) !== GATED) return [arrayType(type, source) ? 'list' : 'one'];
	const [, feature, within, without] = type.typeArguments();
	return [{ features: featuresIn(feature, source), within: arityArms(within, source), without: without === undefined ? [] : arityArms(without, source) }];
}

function arityOf(type: Annotation | undefined, source: Source): { readonly arity?: SlotArity; readonly gatedArity?: readonly ArityArm[] } {
	const arms = arityArms(type, source);
	const arity = arityOfArms(arms);
	return { ...(arity === undefined ? {} : { arity }), ...(arms.every((arm) => typeof arm === 'string') ? {} : { gatedArity: arms }) };
}

function stringLiterals(type: AliasType, source: Source): string[] | undefined {
	const { K, text } = source;
	if (!isNode(type)) return undefined;
	if (type.$type === K.OrTypeExpression) {
		const members = type.types().map((member) => stringLiterals(member, source));
		return members.every((member) => member !== undefined) ? members.flat() : undefined;
	}
	if (type.$type !== K.LiteralType) return undefined;
	const literal = type.content();
	return isNode(literal) && (literal.$type === K.StringSingle || literal.$type === K.StringDouble) ? [text(literal).slice(1, -1)] : undefined;
}

type Heritage = NonNullable<ReturnType<InterfaceDeclaration.Parsed['extendsTypeClause']>>;

type HeritageType = Heritage[number];

function restatedKeys(heritage: Heritage | undefined, source: Source): string[] {
	const { K, text } = source;
	if (heritage === undefined) return [];
	return heritage.flatMap((type: HeritageType) => {
		if (!isNode(type) || type.$type !== K.GenericType || text(type.type()) !== SUB_KIND_OF) return [];
		const keys = type.typeArguments()[1];
		return keys === undefined ? [] : (stringLiterals(keys, source) ?? []);
	});
}

function heritageNames(heritage: Heritage | undefined, source: Source): string[] {
	const { K, text } = source;
	return heritage === undefined ? [] : heritage.flatMap((type: HeritageType) => (!isNode(type) ? [] : [text(type.$type === K.GenericType ? type.type() : type)]));
}

function markerKey(declaration: InterfaceDeclaration.Parsed, source: Source): string | undefined {
	const { K, text } = source;
	const [member, ...rest] = declaration.body().members() ?? [];
	if (member === undefined || rest.length > 0 || member.$type !== K.PropertySignature) return undefined;
	const annotation = member.type();
	if (!isNode(annotation) || annotation.$type !== K.LiteralType || text(annotation) !== 'true') return undefined;
	const name = member.name();
	if (typeof name === 'number' || name.$type === K.Identifier) return text(name);
	return name.$type === K.StringSingle || name.$type === K.StringDouble ? text(name).slice(1, -1) : undefined;
}

function exportedFrom(statement: ExportStatementDefaultFrom.Parsed, source: Source): string | undefined {
	const { K, text } = source;
	const star = statement.content();
	return isNode(star) && star.$type === K.ExportStatementDefaultFromStarFrom ? text(star.source()).slice(1, -1) : undefined;
}

function genericTypesIn(typed: PropertySignatureType, source: Source): GenericType.Parsed[] {
	const { K, engine } = source;
	if (!isNode(typed)) return [];
	const below = engine.query(typed).$descendants.ofType(K.GenericType);
	return typed.$type === K.GenericType ? [typed, ...below] : [...below];
}

type TypeArgument = ReturnType<GenericType.Parsed['typeArguments']>[number];

function admitsNull(type: AliasType | TypeArgument | undefined, source: Source): boolean {
	const { K, text } = source;
	if (type === undefined) return false;
	if (isNode(type) && type.$type === K.OrTypeExpression) return type.types().some((arm) => admitsNull(arm, source));
	if (isNode(type) && type.$type === K.GenericType && text(type.type()) === GATED) return admitsNull(type.typeArguments()[2], source);
	return ['null', 'unknown'].includes(text(type));
}

function slotAdmitsNull(typed: PropertySignatureType, source: Source): boolean {
	return genericTypesIn(typed, source).some((generic) => source.text(generic.type()) === SLOT && admitsNull(generic.typeArguments()[3], source));
}

function slotted(typed: PropertySignatureType, source: Source): boolean {
	const { text } = source;
	return genericTypesIn(typed, source).some((generic) => text(generic.type()) === SLOT);
}

function references(typed: PropertySignatureType, source: Source): string[] {
	const { K, text } = source;
	return genericTypesIn(typed, source).flatMap((generic) => {
		const name = generic.type();
		const spelled = name.$type === K.QualifiedIdentifier ? text(name) : '';
		return spelled.startsWith('V.') ? [spelled.slice(2)] : [];
	});
}
