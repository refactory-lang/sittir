import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { readVocabularySource } from '../index.ts';

const dirs: string[] = [];
afterAll(() => {
	for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
});

const kind = (name: string, path: string, parent: string, members: readonly string[] = []): string =>
	`export interface ${name}<G, K extends Under<'${path}'> = '${path}'> extends SubKindOf<V.${parent}<G>> {\n\treadonly $path: K;\n${members.map((member) => `\t${member}\n`).join('')}}`;

const DECLARATION = [
	"export interface Declaration<G, K extends Under<'declaration'> = 'declaration'> {",
	'\treadonly $path: K;',
	'}',
	'export namespace Declaration {',
	kind('Method', 'declaration.method', 'Declaration', ['readonly name: string;', 'readonly computed?: Modifier;']),
	'export namespace Method {',
	kind('Static', 'declaration.method.static', 'Declaration.Method'),
	'}',
	kind('Variable', 'declaration.variable', 'Declaration'),
	'}'
].join('\n');

const VALUES = `export namespace AccessLevel {
	export interface Public<G, K extends string = string> {}
	export namespace Public {
		export interface Restricted<G, K extends string = string> {
			readonly path: string;
		}
	}
	export interface Hidden<G, K extends Exclude<Under<'declaration.method'>, Under<'declaration.method.static'>> = never> {
		readonly computed?: never;
	}
}`;

const method = (line: string, beneath = ''): string =>
	`export namespace Declaration {\n\texport interface Method<G> {\n\t\treadonly ${line};\n\t}\n${beneath === '' ? '' : `\texport namespace Method {\n\t\texport interface Static<G> {\n\t\t\treadonly ${beneath};\n\t\t}\n\t}\n`}}`;

const factsOf = async (features: Readonly<Record<string, string>>, order = "'accessLevel'", values = VALUES, base: Readonly<Record<string, string>> = {}) => {
	const dir = mkdtempSync(join(tmpdir(), 'path-facts-'));
	dirs.push(dir);
	const files: Record<string, string> = { 'utils.ts': `export type PathFacts = readonly [${order}];`, 'declaration.ts': DECLARATION, 'features/levels/index.ts': "export type * from './access-level.ts';\nexport interface Levels {\n\treadonly levels: true;\n}", ...base };
	files['features/levels/access-level.ts'] = values;
	for (const [name, text] of Object.entries(features)) {
		files[`features/${name}/index.ts`] = `export type * from './declaration.ts';\nexport interface ${name[0]!.toUpperCase()}${name.slice(1)} {\n\treadonly ${name}: true;\n}`;
		files[`features/${name}/declaration.ts`] = text;
	}
	for (const [file, text] of Object.entries(files)) {
		mkdirSync(dirname(join(dir, file)), { recursive: true });
		writeFileSync(join(dir, file), `${text}\n`);
	}
	return (await readVocabularySource(dir)).facts;
};
const pathsOf = async (...given: Parameters<typeof factsOf>): Promise<string[]> => (await factsOf(...given)).derived.map(({ path }) => path).sort();

const EVERY = 'accessLevel?: Modifier<V.AccessLevel.Any<G>>';

describe('the paths a fact kept in the path gives', () => {
	it('are one for each value at the kind that takes them and at each kind beneath it, where the value admits it', async () => {
		expect(await pathsOf({ methods: method(EVERY) })).toEqual([
			'declaration.method.hidden',
			'declaration.method.public',
			'declaration.method.public.restricted',
			'declaration.method.static.public',
			'declaration.method.static.public.restricted'
		]);
	});

	it('have the kind above by value, the slots of their value, and the features of the line and of the value', async () => {
		const { derived } = await factsOf({ methods: method(EVERY) });
		expect(derived.find(({ path }) => path === 'declaration.method.static.public.restricted')).toMatchObject({
			qname: 'Declaration.Method.Static.Public.Restricted',
			parent: 'Declaration.Method.Static.Public',
			owner: 'declaration.method.static',
			value: 'AccessLevel.Public.Restricted',
			line: { path: 'declaration.method', fact: 'accessLevel', feature: 'Methods' },
			feature: 'Levels',
			slots: [{ name: 'path' }]
		});
	});

	it('are those of the values a line names, and of every value where it names none', async () => {
		expect(await pathsOf({ methods: method('accessLevel?: Modifier<V.AccessLevel.Hidden<G>>') })).toEqual(['declaration.method.hidden']);
	});

	it('carry the holder their line names', async () => {
		const { derived } = await factsOf({ methods: method("accessLevel?: Modifier<V.AccessLevel.Any<G>, 'declaration.variable'>") });
		expect(derived.map(({ path, holder }) => [path, holder]).sort()).toEqual([
			['declaration.method.hidden', 'declaration.variable'],
			['declaration.method.public', 'declaration.variable'],
			['declaration.method.public.restricted', 'declaration.variable'],
			['declaration.method.static.public', 'declaration.variable'],
			['declaration.method.static.public.restricted', 'declaration.variable']
		]);
		expect((await factsOf({ methods: method(EVERY) })).derived.every(({ holder }) => holder === undefined)).toBe(true);
	});

	it('stop where a kind beneath says never, for every line above it', async () => {
		expect(await pathsOf({ methods: method(EVERY, 'accessLevel?: never') })).toEqual(['declaration.method.hidden', 'declaration.method.public', 'declaration.method.public.restricted']);
	});

	it('take the feature of the nearest line that names the value, and of the nearest that takes any value otherwise', async () => {
		const { derived } = await factsOf({ methods: method(EVERY), hiding: method('accessLevel?: Modifier<V.AccessLevel.Hidden<G>>') });
		expect(derived.filter(({ owner }) => owner === 'declaration.method').map(({ path, line, feature }) => [path, line.feature, feature])).toEqual([
			['declaration.method.public', 'Methods', 'Levels'],
			['declaration.method.hidden', 'Hiding', 'Levels'],
			['declaration.method.public.restricted', 'Methods', 'Levels']
		]);
	});

	it('write the facts in the order the vocabulary names them, each alone and both together', async () => {
		const both = `export interface Extern<G, K extends string = string> {}\n${VALUES}`;
		expect(await pathsOf({ methods: method('accessLevel?: Modifier<V.AccessLevel.Public<G>>;\n\t\treadonly extern?: Modifier<V.Extern<G>>', 'accessLevel?: never') }, "'extern', 'accessLevel'", both)).toEqual([
			'declaration.method.extern',
			'declaration.method.extern.public',
			'declaration.method.public',
			'declaration.method.static.extern'
		]);
	});

	it('stand where every fact they keep stands, and are refused where two facts name two holders', async () => {
		const both = `export interface Extern<G, K extends string = string> {}\n${VALUES}`;
		const withHolders = (level: string, extern: string) => factsOf({ methods: method(`accessLevel?: Modifier<V.AccessLevel.Public<G>${level}>;\n\t\treadonly extern?: Modifier<V.Extern<G>${extern}>`, 'accessLevel?: never') }, "'extern', 'accessLevel'", both);
		const { derived } = await withHolders('', ", 'declaration.variable'");
		expect(derived.map(({ path, holder }) => [path, holder]).sort()).toEqual([
			['declaration.method.extern', 'declaration.variable'],
			['declaration.method.extern.public', 'declaration.variable'],
			['declaration.method.public', undefined],
			['declaration.method.static.extern', 'declaration.variable']
		]);
		await expect(withHolders(", 'declaration.method'", ", 'declaration.variable'")).rejects.toThrow('vocabulary: declaration.method.extern.public stands in declaration.variable and in declaration.method; the facts of a path name one holder');
	});

	it.each([
		['two lines that take any value', { methods: method(EVERY), more: method(EVERY) }],
		['two lines that name one value', { methods: method('accessLevel?: Modifier<V.AccessLevel.Hidden<G>>'), more: method('accessLevel?: Modifier<V.AccessLevel.Hidden<G>>') }],
		['a line that takes a value and one that takes none', { methods: method(EVERY), more: method('accessLevel?: never') }]
	])('are refused for a kind with %s', async (_, features) => {
		await expect(factsOf(features)).rejects.toThrow('vocabulary: declaration.method says twice whether it takes accessLevel');
	});

	it('are refused for a value a base file declares', async () => {
		await expect(factsOf({ methods: method(EVERY) }, undefined, undefined, { 'access-level.ts': 'export namespace AccessLevel {\n\texport interface Open<G> {}\n}' })).rejects.toThrow(
			'vocabulary: a base file declares AccessLevel.Open, and only a feature declares a value of accessLevel'
		);
	});
});
