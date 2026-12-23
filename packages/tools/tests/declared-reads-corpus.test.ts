// What every accessor of every node of the corpora gives, in both storages,
// against what the node's `.Parsed` type declares: a kind id, a node of a kind,
// a list of those, a text, a boolean, a count, or nothing. A list's items are
// read through its index. The types come from each grammar's own `types.ts`,
// through the TypeScript compiler.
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

interface DeclaredKind {
	readonly accessors: ReadonlyMap<string, ReadonlySet<string>>;
	readonly items: ReadonlySet<string> | undefined;
}

const ABSENT = 'no accessor';
const members = (type: ts.Type): readonly ts.Type[] => (type.isUnion() ? type.types : [type]);

class Declarations {
	readonly #checker: ts.TypeChecker;
	readonly #kinds: ReadonlyMap<string, ts.Type>;

	constructor(grammar: GrammarName) {
		const dir = grammarPackageDir(grammar);
		const { options } = ts.parseJsonConfigFileContent(ts.readConfigFile(join(dir, 'tsconfig.json'), ts.sys.readFile).config, ts.sys, dir);
		const file = join(dir, 'src', 'types.ts');
		const program = ts.createProgram([file], { ...options, noEmit: true });
		this.#checker = program.getTypeChecker();
		const parsed = program.getSourceFile(file)!.statements.find((statement): statement is ts.InterfaceDeclaration => ts.isInterfaceDeclaration(statement) && statement.name.text === 'ParsedByKindId')!;
		this.#kinds = new Map(parsed.members.map((member) => [String((this.#checker.getTypeAtLocation((member.name as ts.ComputedPropertyName).expression) as ts.NumberLiteralType).value), this.#checker.getTypeAtLocation(member)]));
	}

	get kinds(): ReadonlyMap<string, DeclaredKind> {
		return new Map([...this.#kinds].map(([kind, type]) => [kind, { accessors: this.#accessorsOf(type), items: this.#itemsOf(type) }]));
	}

	#accessorsOf(type: ts.Type): ReadonlyMap<string, ReadonlySet<string>> {
		const isList = this.#itemsOf(type) !== undefined;
		const named = this.#checker.getPropertiesOfType(type).filter(({ name }) => !name.startsWith('$') && !name.startsWith('_') && !(isList && name in Array.prototype) && !['toString', 'toJSON'].includes(name));
		return new Map(named.map((property) => [property.name, new Set(members(this.#checker.getTypeOfSymbol(property)).flatMap((member) => (member.flags & ts.TypeFlags.Undefined ? [ABSENT] : member.getCallSignatures().flatMap((call) => [...this.#shapesOf(call.getReturnType())]))))]));
	}

	#itemsOf(type: ts.Type): ReadonlySet<string> | undefined {
		const item = members(type).every((member) => member.getProperty('at') !== undefined) ? this.#checker.getIndexTypeOfType(type, ts.IndexKind.Number) : undefined;
		return item === undefined ? undefined : this.#shapesOf(item);
	}

	#shapesOf(type: ts.Type): ReadonlySet<string> {
		return new Set(members(type).flatMap((member) => this.#shapeOf(member)));
	}

	#shapeOf(type: ts.Type): readonly string[] {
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

const admits = (declared: ReadonlySet<string>, shape: string): boolean => declared.has(shape) || (/^id |of id /.test(shape) && declared.has(shape.replace(/id \d+$/, 'number')));

function undeclaredReads(declared: ReadonlyMap<string, DeclaredKind>, kindName: (kind: number) => string | undefined, roots: Iterable<unknown>): { compared: number; undeclared: readonly string[] } {
	const undeclared = new Set<string>();
	let compared = 0;
	const seen = new Set<object>();
	const pending = [...roots];
	while (pending.length > 0) {
		const view = pending.pop();
		if (!isView(view) || seen.has(view)) continue;
		seen.add(view);
		const name = kindName(view.$type) ?? String(view.$type);
		const kind = declared.get(String(view.$type));
		const check = (site: string, shapes: readonly string[], admitted: ReadonlySet<string> | undefined): void => {
			compared++;
			for (const shape of shapes) if (admitted === undefined || !admits(admitted, shape)) undeclared.add(`${site} gives ${shape.replace(/(id|kind) (\d+)$/, (_, form: string, id: string) => `${form} ${kindName(Number(id)) ?? id}`)}`);
		};
		if (Symbol.iterator in view) check(`an item of ${name}`, itemsOf(view).flatMap(shapesOf), kind?.items);
		pending.push(...itemsOf(view));
		for (const [accessor, admitted] of kind?.accessors ?? []) {
			const read = view[accessor];
			const value = typeof read === 'function' ? (read as () => unknown).call(view) : undefined;
			check(`${name}.${accessor}`, typeof read === 'function' ? shapesOf(value) : [ABSENT], admitted);
			pending.push(value, ...itemsOf(value));
		}
	}
	return { compared, undeclared: [...undeclared].sort() };
}

describe('every accessor gives what its type declares', () => {
	for (const grammar of allGrammars()) {
		it(`of every node of the ${grammar} corpus`, async () => {
			const declared = new Declarations(grammar).kinds;
			for (const nodeStorage of ['object', 'arena'] as const) {
				using engine = await createEngine(await languageByName(grammar), { nodeStorage });
				const { compared, undeclared } = undeclaredReads(declared, (kind) => engine.trivia.kindName(kind as never), loadCorpusEntries(grammar).map(({ source }) => engine.parse(source)));
				expect(compared, nodeStorage).toBeGreaterThan(100);
				expect(undeclared, nodeStorage).toEqual([]);
			}
		}, FULL_PIPELINE_TIMEOUT);
	}
});
