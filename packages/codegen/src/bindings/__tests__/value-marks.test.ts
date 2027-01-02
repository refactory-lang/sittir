import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { readVocabulary } from '../index.ts';

const dirs: string[] = [];
afterAll(() => {
	for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
});

const DECLARATION = `export interface Declaration<G, K extends Under<'declaration'> = 'declaration'> {
	readonly $path: K;
}
export namespace Declaration {
	export interface Method<G, K extends Under<'declaration.method'> = 'declaration.method'> extends SubKindOf<V.Declaration<G, K>> {
		readonly $path: K;
		readonly name: string;
	}
	export namespace Method {
		export interface Static<G, K extends Under<'declaration.method.static'> = 'declaration.method.static'> extends SubKindOf<V.Declaration.Method<G, K>>, ModifierOf<'receiver'> {
			readonly $path: K;
		}
		export interface Signature<G, K extends Under<'declaration.method.signature'> = 'declaration.method.signature'> extends SubKindOf<V.Declaration.Method<G, K>> {
			readonly $path: K;
		}
	}
}`;

const LEVELS = {
	'features/levels/index.ts': "export type * from './access-level.ts';\nexport type * from './declaration.ts';\nexport interface Levels {\n\treadonly levels: true;\n}",
	'features/levels/access-level.ts': 'export namespace AccessLevel {\n\texport interface Public<G> {}\n\texport namespace Public {\n\t\texport interface Restricted<G> {}\n\t}\n}',
	'features/levels/declaration.ts': 'export namespace Declaration {\n\texport interface Method<G> {\n\t\treadonly accessLevel?: Modifier<V.AccessLevel.Any<G>>;\n\t}\n}'
};

const vocabularyOf = async (declaration = DECLARATION, added = LEVELS['features/levels/declaration.ts']) => {
	const dir = mkdtempSync(join(tmpdir(), 'value-marks-'));
	dirs.push(dir);
	for (const [file, text] of Object.entries({ 'utils.ts': "export type PathFacts = readonly ['accessLevel'];", 'declaration.ts': declaration, ...LEVELS, 'features/levels/declaration.ts': added })) {
		mkdirSync(dirname(join(dir, file)), { recursive: true });
		writeFileSync(join(dir, file), `${text}\n`);
	}
	return readVocabulary(dir);
};

describe('the fact a path segment is a value of', () => {
	it('is the one its kind names with ModifierOf, and a kind without the mark is a value of none', async () => {
		const { kinds } = await vocabularyOf();
		expect(kinds.get('declaration.method.static')!.fact).toBe('receiver');
		expect(kinds.get('declaration.method')!.fact).toBeUndefined();
		expect(kinds.get('declaration.method.signature')!.fact).toBeUndefined();
	});

	it('is the fact the path keeps, for a path that a value of it gives', async () => {
		const { kinds } = await vocabularyOf();
		for (const path of ['declaration.method.public', 'declaration.method.public.restricted', 'declaration.method.static.public', 'declaration.method.signature.public']) expect(kinds.get(path)!.fact, path).toBe('accessLevel');
	});

	it('leaves the kind its parent and its slots', async () => {
		const vocabulary = await vocabularyOf();
		expect(vocabulary.kinds.get('declaration.method.static')!.parent).toBe('declaration.method');
		expect([...vocabulary.slots('declaration.method.static').keys()]).toContain('name');
	});

	it('is refused on a declaration that only adds members to a kind', async () => {
		const marked = "export namespace Declaration {\n\texport interface Method<G> extends ModifierOf<'receiver'> {\n\t\treadonly accessLevel?: Modifier<V.AccessLevel.Any<G>>;\n\t}\n}";
		await expect(vocabularyOf(DECLARATION, marked)).rejects.toThrow('vocabulary: Levels names Declaration.Method a value of receiver; the declaration with its $path says so');
	});

	it('is refused where the mark names no fact as a text', async () => {
		await expect(vocabularyOf(DECLARATION.replace("ModifierOf<'receiver'>", 'ModifierOf<string>'))).rejects.toThrow("vocabulary: Static names the fact it is a value of as a text, ModifierOf<'…'>");
	});
});
