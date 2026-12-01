import { afterAll, describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import typescript from '../src/index.ts';

describe.each(['object', 'arena'] as const)('a nested config option reaches the child it belongs to, %s storage', (nodeStorage) => {
	const engine = createEngine(typescript, { nodeStorage });
	afterAll(async () => {
		(await engine).dispose();
	});

	it('gives a try finalizer body its terminator', async () => {
		const ts = await engine;
		const stmt = ts.build.expressionStatement(ts.build.identifier('a'));
		const tried = ts.build.tryStatement({
			body: ts.build.statementBlock(),
			finalizer: { body: { statements: [stmt], $options: { terminator: ts.kinds.AutomaticSemicolon } } }
		} as never) as unknown as { finalizer(): { terminator(): unknown } };
		expect(tried.finalizer().terminator()).toBe(ts.kinds.AutomaticSemicolon);
	});

	it('gives a type parameter constraint its operator', async () => {
		const ts = await engine;
		const parameter = ts.build.typeParameter({
			name: ts.kinds.TypeIdentifier,
			constraint: { type: ts.kinds.TypeIdentifier, $options: { operator: ts.kinds.Colon } }
		} as never) as unknown as { constraint(): { operator(): unknown } };
		expect(parameter.constraint().operator()).toBe(ts.kinds.Colon);
	});

	it.each([
		['method_definition_setter', 'methodDefinitionSetter', { name: 'PropertyIdentifier' }],
		['method_signature_setter', 'methodSignatureSetter', { name: 'PropertyIdentifier' }],
		['abstract_method_signature_setter', 'abstractMethodSignatureSetter', { name: 'PropertyIdentifier' }]
	] as const)('renders the trailing comma a %s takes through its nested parameters config', async (_kind, builder, required) => {
		const ts = await engine;
		const config: Record<string, unknown> = {
			name: ts.kinds[required.name as keyof typeof ts.kinds],
			parameters: { elements: { item: { pattern: ts.kinds.This }, $options: { trailingComma: ts.kinds.Comma } } }
		};
		if (builder === 'methodDefinitionSetter') config['body'] = ts.build.statementBlock();
		const built = (ts.build as unknown as Record<string, (config: unknown) => { $render(): string }>)[builder]!(config);
		expect(built.$render()).toContain('(this,)');
	});
});

describe.each(['object', 'arena'] as const)('the option split of a nested config, %s storage', (nodeStorage) => {
	const engine = createEngine(typescript, { nodeStorage });
	afterAll(async () => {
		(await engine).dispose();
	});

	it('builds an empty nested body config as an empty block', async () => {
		const ts = await engine;
		const empty = ts.build.classStaticBlock({ body: {} } as never) as unknown as { $render(): string };
		const bare = ts.build.classStaticBlock({ body: { statements: [] } } as never) as unknown as { $render(): string };
		expect(empty.$render()).toBe(bare.$render());
	});
});

describe.each(['object', 'arena'] as const)('a nested config tagged with its kind id takes its options, %s storage', (nodeStorage) => {
	const engine = createEngine(typescript, { nodeStorage });
	afterAll(async () => {
		(await engine).dispose();
	});

	it('gives a tagged ambient module its terminator', async () => {
		const ts = await engine;
		const ambient = ts.build.ambientDeclaration({
			content: {
				$type: ts.kinds.AmbientDeclarationModule,
				name: ts.kinds.PropertyIdentifier,
				type: ts.kinds.Type,
				$options: { terminator: ts.kinds.AutomaticSemicolon }
			}
		} as never) as unknown as { content(): { terminator(): unknown } };
		expect(ambient.content().terminator()).toBe(ts.kinds.AutomaticSemicolon);
	});
});

describe.each(['object', 'arena'] as const)('an option given as undefined is absent, %s storage', (nodeStorage) => {
	const engine = createEngine(typescript, { nodeStorage });
	afterAll(async () => {
		(await engine).dispose();
	});

	it.each([['undefined', undefined], ['defined', '0X']] as const)('decodes a tagged number text when its option is %s', async (_label, radixPrefix) => {
		const ts = await engine;
		const built = ts.build.expressionStatement({ $type: ts.kinds.NumberHex, text: '0Xff', radixPrefix } as never) as unknown as { $render(): string };
		expect(built.$render()).toBe('0Xff;');
	});

	it('keeps a nested option when the options bag names it as undefined', async () => {
		const ts = await engine;
		const nested = { elements: { item: { pattern: ts.kinds.This }, $options: { trailingComma: ts.kinds.Comma } } } as never;
		const built = ts.build.formalParametersSetAccessorSignature(nested, { trailingComma: undefined } as never);
		expect(built.$render()).toBe('(this,)');
	});
});

describe.each(['object', 'arena'] as const)('an option split keeps the slots the config inherits, %s storage', (nodeStorage) => {
	const engine = createEngine(typescript, { nodeStorage });
	afterAll(async () => {
		(await engine).dispose();
	});

	it('builds a constraint whose type is inherited and whose operator is its own', async () => {
		const ts = await engine;
		const constraint = Object.assign(Object.create({ type: ts.kinds.TypeIdentifier }), { $options: { operator: ts.kinds.Colon } });
		const parameter = ts.build.typeParameter({ name: ts.kinds.TypeIdentifier, constraint } as never) as unknown as {
			constraint(): { operator(): unknown; type(): unknown };
		};
		expect(parameter.constraint().operator()).toBe(ts.kinds.Colon);
		expect(parameter.constraint().type()).toBeDefined();
	});

	it('builds a tagged constraint whose type is inherited and whose operator is its own', async () => {
		const ts = await engine;
		const constraint = Object.assign(Object.create({ type: ts.kinds.TypeIdentifier }), {
			$type: ts.kinds.Constraint,
			$options: { operator: ts.kinds.Colon }
		});
		const parameter = ts.build.typeParameter({ name: ts.kinds.TypeIdentifier, constraint } as never) as unknown as {
			constraint(): { operator(): unknown; type(): unknown };
		};
		expect(parameter.constraint().operator()).toBe(ts.kinds.Colon);
		expect(parameter.constraint().type()).toBeDefined();
	});

	it('reads a getter slot against the config it was written on', async () => {
		const ts = await engine;
		const colon = ts.kinds.Colon;
		const identifier = ts.kinds.TypeIdentifier;
		const constraint = {
			$options: { operator: colon },
			get type() {
				return this.$options.operator === colon ? identifier : undefined;
			}
		};
		const parameter = ts.build.typeParameter({ name: identifier, constraint } as never) as unknown as {
			constraint(): { operator(): unknown; type(): unknown };
		};
		expect(parameter.constraint().operator()).toBe(colon);
		expect(parameter.constraint().type()).toBeDefined();
	});

	it.each([
		['a class getter', (comma: unknown) =>
			new (class {
				get trailingComma() {
					return comma;
				}
			})()],
		['an inherited value', (comma: unknown) => Object.create({ trailingComma: comma }) as object]
	] as const)('reads a bag option held as %s', async (_label, makeBag) => {
		const ts = await engine;
		const built = ts.build.formalParametersSetAccessorSignature({ pattern: ts.kinds.This } as never, makeBag(ts.kinds.Comma) as never);
		expect(built.$render()).toBe('(this,)');
	});
});
