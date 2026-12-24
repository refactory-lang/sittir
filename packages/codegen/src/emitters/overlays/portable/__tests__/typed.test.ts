import { beforeAll, describe, expect, it } from 'vitest';
import { SHARED_HOOK_MS } from './shared-generated.ts';
import { portableTypedOf, type SharedTyped } from './shared-typed.ts';

let typed: SharedTyped;

beforeAll(async () => {
	typed = await portableTypedOf('rust');
}, SHARED_HOOK_MS);

const factoryOf = (source: string, name: string): readonly string[] => {
	const body = new RegExp(`function ${name}\\(n: T\\.FunctionItem\\.Parsed, set: readonly string\\[\\] = \\[\\]\\): VocabViews\\["declaration\\.function"\\] \\{\\n\\treturn \\{ (.*) \\};\\n\\}`).exec(source);
	if (body?.[1] === undefined) throw new Error(`no factory ${name}`);
	return body[1].split(', ');
};

describe('emitPortableTyped', () => {
	it("declares rust's declaration.function as the view form of its interface", () => {
		expect(typed.source).toContain('\t"declaration.function": ViewForm<V.Declaration.Function<RustMap>>;');
	});

	it('writes no slot the map types never: a repeat array reads its element and length, and has no elements', () => {
		const name = /function (ArrayExpressionRepeatAsExpressionCollectionListRepeat\d*)\(n: /.exec(typed.source)?.[1];
		expect(name).toBeDefined();
		expect(typed.source).not.toContain(`${name}$elements`);
		expect(typed.source).toContain(`element: ${name}$element, length: ${name}$length`);
	});

	it('prints each read entry as a literal whose only data field is $type, naming slot functions written once, its symbol keys last', () => {
		const name = /function (FunctionItemAsDeclarationFunction\d*)\(n: T\.FunctionItem\.Parsed/.exec(typed.source)?.[1];
		expect(name).toBeDefined();
		const fields = factoryOf(typed.source, name!);
		const [type, ...slots] = fields.slice(0, -2);
		expect(type).toBe('$type: kindOf(n)');
		expect(fields.slice(-2)).toEqual(['[low]: n', '[flags]: set']);
		expect(slots.length).toBeGreaterThan(0);
		for (const slot of slots) {
			const [key, value] = slot.split(': ');
			expect(value === 'none' || value === `${name}$${key}`, slot).toBe(true);
			if (value !== 'none') expect(typed.source.split(`function ${value}(this: Held<T.FunctionItem.Parsed>)`).length - 1, value).toBe(1);
		}
	});

	it('reads a slot through the declared read and the reader its route names', () => {
		const name = /function (FunctionItemAsDeclarationFunction\d*)\(n: T\.FunctionItem\.Parsed/.exec(typed.source)?.[1];
		expect(typed.source).toContain(`function ${name}$name(this: Held<T.FunctionItem.Parsed>) {\n\treturn read(this[low].name());\n}`);
	});

	it('types a container whose slot holds only a list as that list, since an empty one reads as []', () => {
		expect(typed.source).toContain('type VK_EnumVariantList = VK_EnumVariantListElements;');
		expect(typed.source).toContain('type VK_Arguments = VK_ArgumentsElements;');
		expect(typed.source).toContain('type VK_BlockCommentDocInner = VK_BlockCommentContent | undefined;');
	});

	it("reads a slot through each of its routes in the route table's order, and an absent list as []", () => {
		const name = /function (FunctionItemAsDeclarationFunction\d*)\(n: T\.FunctionItem\.Parsed/.exec(typed.source)?.[1];
		expect(typed.source).toContain(
			`function ${name}$parameters(this: Held<T.FunctionItem.Parsed>) {\n\treturn read(of(stored<T.Parameters.Parsed>(this[low], "_parameters").elements(), TSKindId.ParametersElements)?.items()) ?? read(stored<T.ParametersElements.Parsed | undefined>(of(stored<T.Parameters.Parsed>(this[low], "_parameters").elements(), TSKindId.ParametersElementsReceiver)?.parametersElementsReceiverGroup(), "_elements")?.items()) ?? [];\n}`
		);
	});






	it('reads a list slot without a fallback, since its accessor always returns a list', () => {
		expect(typed.source).not.toMatch(/read\(this\[low\]\.attributes\(\)\) \?\? \[\]/);
		expect(typed.source).toMatch(/return read\(this\[low\]\.attributes\(\)\);/);
	});

	it("reads an entry's node through its claim's guarantee, narrowing each wrapper it stores at the slot that holds it", () => {
		const name = /function (ConstItemAsDeclarationConstantPublicRestricted\d+)\$path/.exec(typed.source)?.[1];
		expect(typed.source).toContain(
			`function ${name}$path(this: Held<T.ConstItem.Parsed>) {\n\treturn read(of(stored<Present<T.VisibilityModifierPublicScope.Parsed, { readonly content: [TSKindId.VisibilityModifierPublicScopePath, {}]; }>>(of(stored<Present<T.VisibilityModifier.Parsed, { readonly content: [TSKindId.VisibilityModifierPublic, {}]; }>>(this[low], "_visibility_modifier").content(), TSKindId.VisibilityModifierPublic), "_visibility_modifier_public_scope").content(), TSKindId.VisibilityModifierPublicScopePath).path());\n}`
		);
	});

	it("writes no route through a kind the claim rules out: a restricted visibility's path reads through the in-path form only", () => {
		expect(typed.source).toMatch(
			/function VisibilityModifierPublicAsModifierVisibilityPublicRestricted(\d+)\$path\(this: Held<T\.VisibilityModifierPublic\.Parsed>\) \{\n\treturn read\(of\(stored<Present<T\.VisibilityModifierPublicScope\.Parsed, \{ readonly content: \[TSKindId\.VisibilityModifierPublicScopePath, \{\}\]; \}>>\(this\[low\], "_visibility_modifier_public_scope"\)\.content\(\), TSKindId\.VisibilityModifierPublicScopePath\)\.path\(\)\);\n\}/
		);
	});

	it('reads text and a boolean as themselves, since only a kind id or a node reads as a view', () => {
		expect(typed.source).toContain('\t\t\t\t: N extends string | boolean\n\t\t\t\t\t? N\n\t\t\t\t\t: unknown;');
		expect(typed.source).toContain('return read(this[low].suffix());');
	});

	it('reads an absent value and a hole as themselves', () => {
		expect(typed.source).toContain('export type ViewOf<N> = N extends undefined | null\n\t? N\n');
	});

	it('skips no read: every read entry has a typed surface and every slot a path', () => {
		expect(typed.unemitted).toEqual([]);
	});

	it("reads rust's implements through either clause: a negative impl names the trait its type does not implement", () => {
		const body = /function ImplItemAsDeclarationExtension\d*\$implements\([^)]*\) \{([\s\S]*?)\n\}/.exec(typed.source)?.[1];
		expect(body).toContain('TSKindId.ImplItemPositiveClause');
		expect(body).toContain('TSKindId.ImplItemNegativeClause');
	});

	it('types a kind by the entries its node can read as: a receiver, never the parameter its own test refines', () => {
		expect(typed.source).toContain('type VK_ReceiverParameterDeclaration = VocabViews["declaration.parameter.receiver"];');
	});


	it('reads a claim on a name the parser shows once, as the kind it shows', () => {
		expect(typed.unemitted.filter((u) => u.kind === 'let_chain')).toEqual([]);
		expect(typed.source.match(/function LetChainAsClauseLetChain\d*\(/g)).toHaveLength(1);
	});
});

describe('emitPortableTyped, python', () => {
	let python: SharedTyped;

	beforeAll(async () => {
		python = await portableTypedOf('python');
	}, SHARED_HOOK_MS);

	it.each(['VK_Subscripts'])('types %s, a list claimed by its own separator, as its claim or the one value it holds when the claim fails', (alias) => {
		const type = new RegExp(`type ${alias} = (.*);`).exec(python.source)?.[1];
		expect(type?.startsWith('VocabViews["expression.collection.tuple.bare"] | ')).toBe(true);
		expect(type).not.toContain('readonly');
	});

	it("types a slot whose text its claim's #eq? fixes as that text: python's __new__ names its method", () => {
		expect(python.source).toMatch(/function MethodDeclarationAsDeclarationMemberMethodSpecial\d*\$name\(this: Held<T\.MethodDeclaration\.Parsed>\) \{\n\treturn "__new__" as const;\n\}/);
	});

	it("reads the parameters after self as a list, and a setter's one value as the second, which its claim counts", () => {
		const body = (name: string) => new RegExp(`function ${name}\\$param\\w+\\([^)]*\\) \\{([\\s\\S]*?)\\n\\}`).exec(python.source)?.[1];
		expect(body('MethodDeclarationAsDeclarationMemberMethod\\d+')).toMatch(/\.items\(\)\??\.slice\(1\)/);
		expect(body('MethodDeclarationAsDeclarationMemberAccessorSetter\\d+')).toMatch(/\.items\(\)\[1\]!/);
	});

	it('types a leaf no claim names as its text, as the reader gives it: a format specifier holds text beside its interpolations', () => {
		expect(python.source).toContain('type VK_FormatSpecifierText = string;');
	});

	it("reads a base path's slot without what its refinement's selector on that slot takes: an attribute callee reads as expression.call.member", () => {
		expect(python.source).toMatch(/type CallAsExpressionCallMember\d*\$Held = Present<T\.Call\.Parsed, \{ readonly callee: \[TSKindId\.Attribute, \{\}\]; \}>;/);
		expect(python.source).toMatch(/function CallAsExpressionCall\d*\$callee\(this: Held<T\.Call\.Parsed>\) \{\n\treturn read\(without\(this\[low\]\.callee\(\), TSKindId\.Attribute\)\);\n\}/);
	});
});

describe('emitPortableTyped, typescript', () => {
	let typescript: SharedTyped;

	beforeAll(async () => {
		typescript = await portableTypedOf('typescript');
	}, SHARED_HOOK_MS);

	it("reads a nested capture that names one kind in a list slot as a list of that kind: an else-if is the if's alternative of one if", () => {
		const body = /function IfStatementAsStatementIf\d*\$alternative\(this: Held<T\.IfStatement\.Parsed>\) \{\n([^]*?)\n\}/.exec(typescript.source)?.[1];
		expect(body).toContain('listed(read(of(stored<T.ElseClause.Parsed | undefined>(this[low], "_alternative")?.body(), TSKindId.IfStatement)))');
	});
});

describe.each(['python', 'rust', 'typescript'])('corpus validation — generator produces usable output, %s', (grammar) => {
	it(
		'generate emits all files + sane NodeMap',
		async () => {
			const { generated } = await portableTypedOf(grammar);
			expect(generated.factoriesHoldFactoryMap).toBe(true);
			expect(generated.fromHoldsFromMap).toBe(true);
			expect(generated.nodeCount).toBeGreaterThan(0);
		},
		SHARED_HOOK_MS
	);
});
