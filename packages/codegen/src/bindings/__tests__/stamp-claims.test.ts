import { describe, expect, it } from 'vitest';
import { compileGrammar, withOwnModel } from '../../compiler/compile.ts';
import { loadPackageIdTables } from '../../compiler/generated-metadata.ts';
import { takesNumber, wholeTextShape, numericSlotShape } from '../../compiler/model/interior.ts';
import { nameTextOf } from '../../compiler/model/name-text.ts';
import { storageNodeOf } from '../../compiler/model/node-map.ts';
import { buildNodeModel } from '../../emitters/node-model.ts';
import { scalarLeafKinds } from '../../emitters/shared.ts';
import { allGrammars, grammarPackage } from '../../grammars.ts';
import { grammarInput } from '../input.ts';
import { stampClaims } from '../stamp-claims.ts';

const stampedModel = async (grammar: string) => {
	const pkg = grammarPackage(grammar);
	const { raw, nodeMap, generatedIdTables } = await compileGrammar({ package: pkg, generatedIdTables: await loadPackageIdTables(pkg) });
	const input = await grammarInput(grammar, raw, buildNodeModel(nodeMap, generatedIdTables));
	if (input !== undefined) stampClaims(nodeMap, input);
	return nodeMap;
};

/** The kinds that spell a character by its octal digits, and take them as a number although they claim none. */
const OCTAL_CHARACTERS: Readonly<Record<string, readonly string[]>> = {
	typescript: ['escape_sequence'],
	python: ['escape_sequence_octal'],
	go: ['escape_sequence_octal', 'rune_literal_escaped_octal'],
	java: ['character_literal_escaped_octal', 'escape_sequence_octal']
};

describe.each(allGrammars())("the numbers and booleans %s's bindings claim", (grammar) => {
	it('are every kind whose own text is one, so a default builder takes a value the vocabulary names and no other', async () => {
		const nodeMap = await stampedModel(grammar);
		const spells = [...nodeMap.nodes].filter(([kind, node]) => wholeTextShape(kind, node) !== undefined || storageNodeOf(node).slots.some((slot) => numericSlotShape(slot) !== undefined));
		const claimsNumber = (claims: readonly { readonly path: string }[]): boolean => claims.some(({ path }) => path.startsWith('literal.number'));
		expect(spells.filter(([, node]) => !takesNumber(node)).map(([kind]) => kind)).toEqual([]);
		expect(spells.filter(([, { claims }]) => !claimsNumber(claims)).map(([kind]) => kind).sort()).toEqual(OCTAL_CHARACTERS[grammar] ?? []);
	});

	it('hold both booleans or none', async () => {
		const booleans = scalarLeafKinds(await stampedModel(grammar)).boolean;
		expect(booleans === undefined).toBe(['regex', 'scm'].includes(grammar));
	});
});

/** The builders that take a whole qualified name as one text, each with its mark and what one name alone is. */
const NAME_BUILDERS: Readonly<Record<string, readonly string[]>> = {
	typescript: ['qualifiedIdentifier . refused', 'typeQueryMemberExpression . refused'],
	java: ['scopedIdentifier . refused', 'scopedTypeIdentifier . refused'],
	csharp: ['aliasQualifiedName :: refused', 'qualifiedName . refused'],
	python: ['dottedName . the name'],
	rust: ['qualifiedIdentifier :: behind the mark'],
	go: ['qualifiedType . refused']
};

it.each(allGrammars())("the qualified names %s's bindings claim are taken as one text by every builder of such a kind", async (grammar) => {
	const nodeMap = await stampedModel(grammar);
	const taking = [...nodeMap.nodes.values()].flatMap((node) => {
		const text = node.foldedInto === undefined && node.irKey !== undefined ? nameTextOf(node, nodeMap) : undefined;
		return text === undefined ? [] : [`${node.irKey} ${text.mark} ${text.alone}`];
	});
	expect(taking.sort()).toEqual(NAME_BUILDERS[grammar] ?? []);
});

/** The kind each language builds a qualified name as where no slot decides, and the forms of its bindings that other kinds of the path are. */
const QUALIFIED_KINDS: Readonly<Record<string, readonly string[]>> = {
	typescript: ['nested_identifier'],
	java: ['scoped_identifier'],
	csharp: ['qualified_name'],
	python: ['dotted_name'],
	rust: ['scoped_identifier'],
	go: ['qualified_type']
};

it.each(allGrammars())("the kind %s builds a qualified name as on its own is the one whose claim has the default form's name, or the only one", async (grammar) => {
	const nodeMap = await stampedModel(grammar);
	expect([...nodeMap.nodes.values()].flatMap(({ kind, claims }) => (claims.some((claim) => claim.path === 'identifier.qualified' && claim.default === true) ? [kind] : []))).toEqual(QUALIFIED_KINDS[grammar] ?? []);
});

const NO_BINDINGS = { bindings: { claims: [], slots: [] }, vocabulary: { kinds: new Map() } };

it('are one run\'s: a second run of one compilation gets a model of its own, and reads its own bindings from it', async () => {
	const pkg = grammarPackage('regex');
	const compilation = await compileGrammar({ package: pkg, generatedIdTables: await loadPackageIdTables(pkg) });
	const input = await grammarInput('regex', compilation.raw, buildNodeModel(compilation.nodeMap, compilation.generatedIdTables));
	stampClaims(compilation.nodeMap, input!);
	expect(() => stampClaims(compilation.nodeMap, NO_BINDINGS)).toThrow('a run with other bindings needs a model of its own');
	const { nodeMap } = withOwnModel(compilation);
	expect([...nodeMap.nodes.keys()]).toEqual([...compilation.nodeMap.nodes.keys()]);
	stampClaims(nodeMap, NO_BINDINGS);
	expect(takesNumber(compilation.nodeMap.nodes.get('decimal_digits')!)).toBe(true);
	expect(takesNumber(nodeMap.nodes.get('decimal_digits')!)).toBe(false);
});
