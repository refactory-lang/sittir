// What every accessor of every node of the corpora gives, in both storages,
// against what the node's `.Parsed` type declares: a kind id, a node of a kind,
// a list of those, a text, a boolean, a count, or nothing. A list's items are
// read through its index. Then the same for a draft of each of those nodes: it
// has the properties its `Draft` type names, no more and no fewer, and each
// gives what the type declares. The types come from each grammar's own
// `types.ts`, through the TypeScript compiler.
import { join } from 'node:path';
import ts from 'typescript6';
import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { allGrammars, grammarPackageDir } from '@sittir/codegen/grammars';
import type { GrammarName } from '@sittir/model/grammars';
import { FULL_PIPELINE_TIMEOUT } from '@sittir/model/timeouts';
import { languageByName } from '../src/languages.ts';
import { loadCorpusEntries } from '../src/validate/common.ts';

type View = { readonly $type: number } & Readonly<Record<string, unknown>>;
type Shapes = ReadonlySet<string>;

interface DeclaredKind {
	readonly reads: ReadonlyMap<string, Shapes>;
	readonly items: Shapes | undefined;
}

type Declared = ReadonlyMap<string, DeclaredKind>;

const ABSENT = 'no accessor';
const DRAFTS = `import type { Draft } from '@sittir/types';
import type { ParsedByKindId } from './types.ts';
export type DraftByKindId = { [Kind in keyof ParsedByKindId]: Draft<ParsedByKindId[Kind]> };
export const expression = [0];
`;
const members = (type: ts.Type): readonly ts.Type[] => (type.isUnion() ? type.types : [type]);

class Declarations {
	readonly #checker: ts.TypeChecker;
	readonly #expression: ts.Expression;
	readonly nodes: Declared;
	readonly drafts: Declared;

	constructor(grammar: GrammarName) {
		const dir = grammarPackageDir(grammar);
		const { options } = ts.parseJsonConfigFileContent(ts.readConfigFile(join(dir, 'tsconfig.json'), ts.sys.readFile).config, ts.sys, dir);
		const types = join(dir, 'src', 'types.ts');
		const drafts = join(dir, 'src', 'types.drafts.ts');
		const host = ts.createCompilerHost(options);
		const program = ts.createProgram(
			[types, drafts],
			{ ...options, noEmit: true },
			{
				...host,
				fileExists: (path) => path === drafts || host.fileExists(path),
				readFile: (path) => (path === drafts ? DRAFTS : host.readFile(path)),
				getSourceFile: (path, version, ...rest) => (path === drafts ? ts.createSourceFile(path, DRAFTS, version, true) : host.getSourceFile(path, version, ...rest))
			}
		);
		this.#checker = program.getTypeChecker();
		this.#expression = program.getSourceFile(drafts)!.statements.flatMap((statement) => (ts.isVariableStatement(statement) ? [statement.declarationList.declarations[0]!.initializer!] : []))[0]!;
		this.nodes = this.#byKind(program.getSourceFile(types)!, 'ParsedByKindId', (read) => (read.flags & ts.TypeFlags.Undefined ? [ABSENT] : read.getCallSignatures().flatMap((call) => [...this.#shapesOf(call.getReturnType())])));
		this.drafts = this.#byKind(program.getSourceFile(drafts)!, 'DraftByKindId', (read) => this.#shapeOf(read));
	}

	#byKind(file: ts.SourceFile, name: string, shapesOfRead: (read: ts.Type) => readonly string[]): Declared {
		const table = file.statements.find((statement): statement is ts.InterfaceDeclaration | ts.TypeAliasDeclaration => (ts.isInterfaceDeclaration(statement) || ts.isTypeAliasDeclaration(statement)) && statement.name.text === name)!;
		return new Map(this.#checker.getPropertiesOfType(this.#checker.getTypeAtLocation(table.name)).map((kind) => [kind.name, this.#declaredKind(this.#checker.getTypeOfSymbol(kind), shapesOfRead)]));
	}

	#declaredKind(type: ts.Type, shapesOfRead: (read: ts.Type) => readonly string[]): DeclaredKind {
		const items = members(type).every((member) => member.getProperty('at') !== undefined) ? this.#checker.getIndexTypeOfType(type, ts.IndexKind.Number) : undefined;
		const named = this.#checker.getPropertiesOfType(type).filter(({ name }) => !name.startsWith('$') && !name.startsWith('_') && !(items !== undefined && name in Array.prototype) && !['toString', 'toJSON'].includes(name));
		return {
			reads: new Map(named.map((property) => [property.name, new Set(members(this.#checker.getTypeOfSymbol(property)).flatMap(shapesOfRead))])),
			items: items === undefined ? undefined : this.#shapesOf(items)
		};
	}

	#shapesOf(type: ts.Type): Shapes {
		return new Set(members(type).flatMap((member) => this.#shapeOf(member)));
	}

	/** The checker answers `any` once it has made 5,000,000 types since it last checked an expression, which the drafts of all kinds of a C# expression do together, so it checks one before each. */
	#shapeOf(type: ts.Type): readonly string[] {
		this.#checker.getTypeAtLocation(this.#expression);
		const { flags } = type;
		if (flags & ts.TypeFlags.Undefined) return ['undefined'];
		if (flags & ts.TypeFlags.Null) return ['null'];
		if (flags & ts.TypeFlags.BooleanLike) return ['boolean'];
		if (flags & ts.TypeFlags.StringLike) return ['string'];
		if (flags & ts.TypeFlags.NumberLike) return [type.isNumberLiteral() ? `id ${type.value}` : 'number'];
		const tag = type.getProperty('$type');
		if (tag !== undefined) return members(this.#checker.getTypeOfSymbol(tag)).map((kind) => `kind ${(kind as ts.NumberLiteralType).value}`);
		const item = this.#checker.getIndexTypeOfType(type, ts.IndexKind.Number);
		return item === undefined ? [this.#checker.typeToString(type)] : ['list', ...[...this.#shapesOf(item)].map((shape) => `list of ${shape}`)];
	}
}

const isView = (value: unknown): value is View => typeof value === 'object' && value !== null && typeof (value as Partial<View>).$type === 'number';

function shapesOf(value: unknown): readonly string[] {
	if (value === undefined || value === null) return [String(value)];
	if (typeof value === 'number') return [`id ${value}`];
	if (typeof value !== 'object') return [typeof value];
	if (isView(value)) return [`kind ${value.$type}`];
	return ['list', ...[...(value as Iterable<unknown>)].flatMap((item) => shapesOf(item).map((shape) => `list of ${shape}`))];
}

const itemsOf = (value: unknown): readonly unknown[] => (typeof value === 'object' && value !== null && Symbol.iterator in value ? [...(value as Iterable<unknown>)] : []);

function propertiesOf(draft: View): readonly string[] {
	const names = 'text' in draft ? ['text'] : [];
	for (const name in draft) if (!/^\d+$/.test(name)) names.push(name);
	return names;
}

const admits = (declared: Shapes, shape: string): boolean => declared.has(shape) || (/^id |of id /.test(shape) && declared.has(shape.replace(/id \d+$/, 'number')));

class Reads {
	readonly #undeclared = new Set<string>();
	readonly #declared: Declared;
	readonly #kindName: (kind: number) => string | undefined;
	compared = 0;

	constructor(declared: Declared, kindName: (kind: number) => string | undefined) {
		this.#declared = declared;
		this.#kindName = kindName;
	}

	get undeclared(): readonly string[] {
		return [...this.#undeclared].sort();
	}

	compare(view: View, read: (name: string) => readonly string[], names?: readonly string[]): void {
		const kind = this.#kindName(view.$type) ?? String(view.$type);
		const declared = this.#declared.get(String(view.$type));
		if (Symbol.iterator in view) this.#check(`an item of ${kind}`, itemsOf(view).flatMap(shapesOf), declared?.items);
		for (const [name, admitted] of declared?.reads ?? []) this.#check(`${kind}.${name}`, read(name), admitted);
		for (const name of names ?? []) if (!declared?.reads.has(name)) this.#undeclared.add(`${kind} has ${name}`);
	}

	#check(site: string, shapes: readonly string[], admitted: Shapes | undefined): void {
		this.compared++;
		for (const shape of shapes) if (admitted === undefined || !admits(admitted, shape)) this.#undeclared.add(`${site} gives ${shape.replace(/(id|kind) (\d+)$/, (_, form: string, id: string) => `${form} ${this.#kindName(Number(id)) ?? id}`)}`);
	}
}

function compareReads({ nodes, drafts }: Declarations, kindName: (kind: number) => string | undefined, roots: Iterable<unknown>): { nodes: Reads; drafts: Reads } {
	const reads = { nodes: new Reads(nodes, kindName), drafts: new Reads(drafts, kindName) };
	const seen = new Set<object>();
	const pending = [...roots];
	while (pending.length > 0) {
		const view = pending.pop();
		if (!isView(view) || seen.has(view)) continue;
		seen.add(view);
		pending.push(...itemsOf(view));
		reads.nodes.compare(view, (name) => {
			const read = view[name];
			if (typeof read !== 'function') return [ABSENT];
			const value = (read as () => unknown).call(view);
			pending.push(value, ...itemsOf(value));
			return shapesOf(value);
		});
		(view as any).$update((edited: unknown) => {
			const draft = edited as View;
			reads.drafts.compare(draft, (name) => (name in draft ? shapesOf(draft[name]) : [ABSENT]), propertiesOf(draft));
		});
	}
	return reads;
}

describe('every accessor gives what its type declares, and every property of a draft', () => {
	for (const grammar of allGrammars()) {
		it(`of every node of the ${grammar} corpus`, async () => {
			const declarations = new Declarations(grammar);
			for (const nodeStorage of ['object', 'arena'] as const) {
				using engine = await createEngine(await languageByName(grammar), { nodeStorage });
				const { nodes, drafts } = compareReads(declarations, (kind) => engine.trivia.kindName(kind as never), loadCorpusEntries(grammar).map(({ source }) => engine.parse(source)));
				expect(nodes.compared, nodeStorage).toBeGreaterThan(100);
				expect(nodes.undeclared, nodeStorage).toEqual([]);
				expect(drafts.compared, nodeStorage).toBeGreaterThan(100);
				expect(drafts.undeclared, `a draft, ${nodeStorage}`).toEqual([]);
			}
		}, FULL_PIPELINE_TIMEOUT);
	}
});
