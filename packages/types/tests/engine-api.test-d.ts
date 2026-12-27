import type {
	ApiOf,
	Engine,
	EngineOptions,
	ErrorNode,
	ErrorRegion,
	Interceptor,
	Language,
	LanguageAPI,
	LanguageHooks,
	ParsedRoot,
	Project,
	TriviaSetter,
	Types
} from '../src/index.ts';
import type { NodeMarker, HoldsTree } from '../src/node-surface.ts';
import type { IsExactly } from '../src/type-utils.ts';

interface FakeNode {
	readonly $type: 1;
}
interface EmptyFake extends FakeNode {
	readonly empty: true;
}
interface ParsedFake extends FakeNode, NodeMarker, HoldsTree {
	readonly parsed: true;
}
interface EmptyParsedFake extends ParsedFake {
	readonly emptyParsed: true;
}
interface NoEmptyForm {
	readonly $type: 2;
}
interface StrictNode extends FakeNode {
	readonly strict: true;
}
interface FakeAPI extends LanguageAPI {
	readonly name: 'fake';
	readonly build: {
		readonly default: { leaf(text: string): FakeNode; readonly number: { bigint(v: bigint): FakeNode } };
		readonly strict: { leaf(text: string): StrictNode; readonly number: { bigint(v: bigint): StrictNode } };
	};
	readonly is: { leaf(n: unknown): n is FakeNode };
	readonly kinds: { readonly Leaf: 1 };
	readonly types: { readonly leaf: FakeNode };
	readonly root: FakeNode & ParsedRoot;
	readonly node: FakeNode;
	readonly options: { readonly indent?: string };
	readonly empty: { readonly node: FakeNode; readonly empty: EmptyFake } | { readonly node: ParsedFake; readonly empty: EmptyParsedFake };
}

type API = ApiOf<Language<FakeAPI>>;

// An engine's recorded language names the same API.
declare const recorded: Engine<API>['language'];
export const sameApi: ApiOf<typeof recorded> = null as unknown as API;

export const leaf: Types<Engine<API>>['leaf'] = { $type: 1 };

// @ts-expect-error a kind the language doesn't have
export type Missing = Types<Engine<API>>['missing'];

export const strictTypes: Types<Engine<API, 'strict'>>['leaf'] = { $type: 1 };

export const descriptor: Language<FakeAPI> = {
	name: 'fake',
	fileTypes: [],
	is: { leaf: (n: unknown): n is FakeNode => typeof n === 'object' && n !== null && '$type' in n && n.$type === 1 },
	kinds: { Leaf: 1 },
	load: async (): Promise<LanguageHooks<FakeAPI>> => {
		throw new Error('type-only');
	},
	createEngine: async () => {
		throw new Error('type-only');
	}
};

declare const portable: Engine<API, 'portable'>;
export const noBuild: never = portable.build;

declare const engine: Engine<API>;
export const rendered: string = engine.render((b) => b.leaf('a')).toString();
// @ts-expect-error the default engine builds from the default builder namespace
export const looseLeaf: StrictNode = engine.build.leaf('a');

declare const strictEngine: Engine<API, 'strict'>;
export const strictLeaf: StrictNode = strictEngine.build.leaf('a');
export const strictVariant: StrictNode = strictEngine.build.number.bigint(1n);
export const strictRendered: string = strictEngine.render((b) => b.leaf('a')).toString();
export const strictSelected: Promise<Engine<API, 'strict'>> = descriptor.createEngine({ api: 'strict' });
export const defaultUnselected: Promise<Engine<API>> = descriptor.createEngine({ verifyStructure: 'runtime' });
// @ts-expect-error options without `api` build with the default engine's loose builders
export const strictUnselected: Promise<Engine<API, 'strict'>> = descriptor.createEngine({ verifyStructure: 'runtime' });
// @ts-expect-error strict options name their mode
export const strictOptions: EngineOptions<API, 'strict'> = { verifyStructure: 'runtime' };
declare const optionalStrict: { readonly api?: 'strict'; readonly verifyStructure: 'runtime' };
// @ts-expect-error strict options whose `api` may be absent are refused
export const maybeStrict = descriptor.createEngine(optionalStrict);
declare const eitherMode: { readonly api?: 'default' | 'strict' };
export const eitherEngineOf: Promise<Engine<API, 'default' | 'strict'>> = descriptor.createEngine(eitherMode);
declare const eitherEngine: Engine<API, 'default' | 'strict'>;
// @ts-expect-error an engine that may build loose is not a strict engine
export const eitherAsStrict: Engine<API, 'strict'> = eitherEngine;
// @ts-expect-error render options are the language's options
engine.render(leaf, { indnet: '\t' });

// @ts-expect-error the whole-file edit callback is retired
export const fileEdit = engine.edit;

declare const project: Project;
export const saved: Promise<void> = project.save();
// @ts-expect-error a project saves files; commit belongs to tree drafts
export const projectCommit = project.commit;

type FileVerb = Parameters<NonNullable<Interceptor<API>['file']>>[0]['verb'];
export const createFile: FileVerb = 'create';
export const writeFile: FileVerb = 'write';
// @ts-expect-error edit is no longer a file operation
export const editFile: FileVerb = 'edit';

interface OtherNode {
	readonly $type: 2;
}
interface OtherAPI extends LanguageAPI {
	readonly name: 'other';
	readonly build: { readonly default: { leaf(text: string): OtherNode }; readonly strict: { leaf(text: string): OtherNode } };
	readonly is: object;
	readonly kinds: object;
	readonly types: { readonly leaf: OtherNode };
	readonly root: OtherNode & ParsedRoot;
	readonly node: OtherNode;
	readonly options: object;
}
declare const other: Engine<OtherAPI>;
// @ts-expect-error a node of another language
engine.render(other.build.leaf('a'));
// @ts-expect-error a build callback returning another language's node
engine.render(() => other.build.leaf('a'));

declare const guardEngine: Engine<API>;
declare const unknownValue: unknown;
if (guardEngine.isNode(unknownValue)) unknownValue satisfies FakeNode;
if (guardEngine.isErrorNode(unknownValue)) unknownValue satisfies ErrorNode;
// @ts-expect-error an engine asks no node whether a parser or a builder made it
guardEngine.isParsedNode(unknownValue);
// @ts-expect-error an engine asks no node whether a parser or a builder made it
guardEngine.isFactoryNode(unknownValue);

declare const fakeNode: FakeNode;
if (guardEngine.isEmptyNode(fakeNode)) fakeNode satisfies EmptyFake;

// A parsed form assignable to the plain form leaves the plain node's narrowing to the plain empty form.
if (guardEngine.isEmptyNode(fakeNode)) {
	const plainOnly: IsExactly<typeof fakeNode, FakeNode & EmptyFake> = true;
	void plainOnly;
}
declare const parsedFake: ParsedFake;
if (guardEngine.isEmptyNode(parsedFake)) parsedFake satisfies EmptyParsedFake;
declare const eitherFake: FakeNode | ParsedFake;
if (guardEngine.isEmptyNode(eitherFake)) eitherFake satisfies EmptyFake | EmptyParsedFake;
declare const narrowedFake: ParsedFake & { readonly $type: 1 };
if (guardEngine.isEmptyNode(narrowedFake)) {
	const emptyParsed: true = narrowedFake.emptyParsed;
	void emptyParsed;
}
declare const plainNarrowedFake: FakeNode & { readonly $type: 1 };
if (guardEngine.isEmptyNode(plainNarrowedFake)) {
	const plainEmpty: true = plainNarrowedFake.empty;
	void plainEmpty;
}
declare const taggedFake: (FakeNode | ParsedFake) & { readonly reviewTag: 'tracked' };
if (guardEngine.isEmptyNode(taggedFake)) {
	const tag: 'tracked' = taggedFake.reviewTag;
	void tag;
}

declare const noEmptyForm: NoEmptyForm;
// @ts-expect-error a kind the language's empty map does not name has no empty form
guardEngine.isEmptyNode(noEmptyForm);

// A parsed root always lists the regions that did not parse.
declare const parsing: Engine<API>;
export const parsedErrors: readonly ErrorRegion[] = parsing.parse('').$errors;
export const thrown = parsing.parse('', { errors: 'throw' });
// @ts-expect-error the errors option has only the throwing mode
export const reported = parsing.parse('', { errors: 'report' });

// A trivia position holds the grammar's trivia nodes and the ERROR nodes read there, and takes them back.
declare const trivia: TriviaSetter<FakeNode, NoEmptyForm>;
declare const errorNode: ErrorNode;
export const triviaItems: readonly (NoEmptyForm | ErrorNode)[] = trivia.leading();
export const reattached: FakeNode = trivia.with({ trailing: [errorNode] });
// @ts-expect-error a position is read, and changed through `with` or `$update`
trivia.trailing(errorNode);

// The error guard narrows a trivia item to the ERROR node, exposing its text.
const firstItem = trivia.leading()[0];
if (parsing.isErrorNode(firstItem)) firstItem.$text() satisfies string;
