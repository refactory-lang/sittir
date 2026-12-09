import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import { scopeBuilders } from '@sittir/common/engine';
import { _factoryMap } from '../src/factories/raw.ts';
import rust from '../src/index.ts';

const trusting = await createEngine(rust);
const trustingStrict = await createEngine(rust, { api: 'strict' });
const verifying = await createEngine(rust, { verifyStructure: 'runtime' });
const verifyingStrict = await createEngine(rust, { verifyStructure: 'runtime', api: 'strict' });

describe('verifyStructure', () => {
	it("refuses a strict build that leaves a required slot empty, in 'runtime' mode at the call", () => {
		expect(() => (verifyingStrict.build.expressionStatement as unknown as () => unknown)()).toThrow("Missing required slot 'content' on expression_statement");
	});

	it('trusts the types by default: the build stands, and the render refuses it natively', () => {
		const built = (trustingStrict.build.expressionStatement as unknown as () => { $render(): string })();
		expect(() => built.$render()).toThrow('Missing field `_content`');
	});

	it('passes a well-formed rebuild in either mode', () => {
		type Renamable = { $with: { name(value: unknown): { $render(): string } } };
		const renamed = (engine: typeof trusting) => {
			const [fn] = [...engine.parse('fn f() { g(); }').$query().$descendants.ofType(engine.kinds.FunctionItem)] as unknown as Renamable[];
			return fn!.$with.name(engine.build.identifier('h')).$render();
		};
		expect(renamed(verifying)).toBe('fn h() { g(); }');
		expect(renamed(trusting)).toBe('fn h() { g(); }');
	});

	it("scopes a table of builders to an engine, so they settle as that engine's own builders do", () => {
		const emptyStatement = (engine: typeof trusting) =>
			(scopeBuilders(engine, _factoryMap).expression_statement as unknown as () => unknown)();
		expect(() => emptyStatement(verifying)).toThrow("Missing required slot 'content' on expression_statement");
		expect(() => emptyStatement(trusting)).not.toThrow();
	});

	it('refuses to scope builders to an object createEngine did not make', () => {
		expect(() => scopeBuilders({}, _factoryMap)).toThrow('scopeBuilders: the engine was not made by createEngine');
	});
});

type Built = { $render(): string };
type AttributeRead = { path(): unknown; input(): { value(): unknown; arguments(): unknown } };
type InputBuild = (config: Record<string, unknown>) => Built;
const tokens = (built: Built): string => built.$render().replace(/\s+/g, '');
const arms = "an arm holds 'value' and needs 'value'; an arm holds 'arguments' and needs 'arguments'";
const storages = {
	arena: {
		verifying: await sharedEngine(() => createEngine(rust, { verifyStructure: 'runtime', nodeStorage: 'arena' })),
		trusting: await sharedEngine(() => createEngine(rust, { nodeStorage: 'arena' }))
	},
	object: {
		verifying: await sharedEngine(() => createEngine(rust, { verifyStructure: 'runtime', nodeStorage: 'object' })),
		trusting: await sharedEngine(() => createEngine(rust, { nodeStorage: 'object' }))
	}
};

describe.each(Object.entries(storages))("an attribute input's choice of arms, in %s storage", (_, engines) => {
	const slotsOf = (engine: typeof trusting) => {
		const parsed = engine.parse('#[a = 1]\n#[b(c)]\nfn f() {}');
		const [eq, call] = [...parsed.$query().$descendants.ofType(engine.kinds.Attribute)] as unknown as AttributeRead[];
		const build = (engine.build.attribute as unknown as { input: InputBuild }).input;
		return { build, path: eq!.path(), value: eq!.input().value(), args: call!.input().arguments() };
	};

	it("builds either arm, and refuses both and neither in 'runtime' mode, naming the slots", () => {
		const { build, path, value, args } = slotsOf(engines.verifying);
		expect(tokens(build({ path, value }))).toBe('a=1');
		expect(tokens(build({ path, arguments: args }))).toBe('a(c)');
		expect(() => build({ path, value, arguments: args })).toThrow(`attribute_input: fills 'value', 'arguments', which no arm of its choice admits; ${arms}`);
		expect(() => build({ path })).toThrow(`attribute_input: fills none of 'value', 'arguments', which no arm of its choice admits; ${arms}`);
	});

	it('trusts the types by default, and checks nothing', () => {
		const { build, path, value, args } = slotsOf(engines.trusting);
		expect(() => build({ path, value, arguments: args })).not.toThrow();
	});

	it("leaves a built child with its caller's handle when it refuses the build", () => {
		const { build, path, args } = slotsOf(engines.verifying);
		const child = (engines.verifying.build as unknown as { parenthesizedExpression(inner: unknown): Built & Disposable }).parenthesizedExpression(
			engines.verifying.build.identifier('x')
		);
		expect(() => build({ path, value: child, arguments: args })).toThrow('which no arm of its choice admits');
		engines.verifying.parse('fn g() {}');
		expect(child.$render()).toBe('(x)');
		expect(() => child[Symbol.dispose]()).not.toThrow();
	});
});
