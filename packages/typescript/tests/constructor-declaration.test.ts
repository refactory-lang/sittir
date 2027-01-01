import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import typescript from '../src/index.ts';

const ts = await createEngine(typescript);

const memberOf = (source: string) => {
	const declaration = ts.parse(source).statements()[0] as unknown as { body(): readonly { $type: number; $render(): { toString(): string }; methodDefinition(): { $type: number } }[] };
	return declaration.body()[0]!;
};

const spaceless = (node: unknown): string => String(node).replace(/\s+/g, '');

describe('a constructor declaration', () => {
	it('builds from its parameters and body, the constructor name stamped and spaced as a method name, and reads back as itself', () => {
		const built = ts.build.constructorDeclaration({ parameters: ts.build.formalParameters({}), body: ts.build.statementBlock({}) });
		const text = built.$render().toString();
		expect(text).toBe('constructor() {}');
		const member = memberOf(`class A { ${text} }`);
		expect(member.$type).toBe(ts.kinds.ConstructorDeclaration);
		expect(member.$render().toString()).toBe(text);
		const scoped = ts.build.constructorDeclaration({ accessibilityModifier: typescript.kinds.PrivateKeyword, parameters: ts.build.formalParameters({}), body: ts.build.statementBlock({}) });
		expect(scoped.$render().toString()).toBe('private constructor() {}');
	});

	it('is a member of the class body by itself, and a static method that shares the name is a method', () => {
		expect(memberOf('class A { constructor() {} }').$type).toBe(ts.kinds.ConstructorDeclaration);
		expect(memberOf('class A { static constructor() {} }').methodDefinition().$type).toBe(ts.kinds.MethodDefinitionPlain);
	});

	it('without a body builds from its parameters, and reads back as a constructor signature', () => {
		const text = ts.build.constructorSignature({ accessibilityModifier: typescript.kinds.PrivateKeyword, parameters: ts.build.formalParameters() }, { terminator: ts.kinds.Semi }).$render().toString();
		expect(text).toBe('private constructor();');
		const member = memberOf(`class A { ${text} }`);
		expect(member.$type).toBe(ts.kinds.ConstructorSignature);
		expect(member.$render().toString()).toBe(text);
	});

	it('holds its decorators, with a body or without, and stands in the class body by itself', () => {
		const declared = ts.build.constructorDeclaration({ attributes: ['d'], parameters: [], body: [] });
		expect(String(declared)).toBe('@d\nconstructor() {}');
		expect(spaceless(ts.build.classBody(declared))).toBe('{@dconstructor(){}}');
		const signature = ts.build.constructorSignature({ attributes: ['d', 'e'], parameters: ['a'] }, { terminator: ts.kinds.Semi });
		expect(String(signature)).toBe('@d\n@e\nconstructor(a);');
		for (const [source, kind] of [['@d constructor() {}', ts.kinds.ConstructorDeclaration], ['@d constructor(a: A);', ts.kinds.ConstructorSignature]] as const) expect(memberOf(`class A { ${source} }`).$type).toBe(kind);
	});
});
