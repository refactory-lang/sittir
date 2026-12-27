import { afterAll, describe, expect, it } from 'vitest';
import { createEngine } from '../../common/src/index.ts';
import { spanOf } from '../../common/src/utils.ts';
import csharp from '../../csharp/src/index.ts';
import go from '../../go/src/index.ts';
import java from '../../java/src/index.ts';
import { requireGrammarModule } from '../src/grammar-internals.ts';
import {
	buildFactoryNodeFromReference,
	buildReadHandle,
	disposeNativeEngines,
	loadKindNameFromId,
	loadNativeRender,
	loadNodeModel,
	loadScopedFactoryMap,
	loadSlotAccessorOf,
	loadStorageKindNameFromId,
	materializeBuildInput,
	readNodeOf,
	walkWrappedTree
} from '../src/validate/common.ts';

async function rebuiltThroughBuilders(grammar: string, source: string): Promise<string> {
	const factoryModule = await requireGrammarModule(grammar, 'factories/raw.ts');
	const model = await loadNodeModel(grammar);
	const factoryMap = await loadScopedFactoryMap(grammar, factoryModule._factoryMap as never);
	const storageName = await loadStorageKindNameFromId(grammar);
	const displayName = await loadKindNameFromId(grammar);
	const accessorOf = await loadSlotAccessorOf(grammar);
	const readNode = await readNodeOf(grammar);
	const render = await loadNativeRender(grammar);
	const handle = await buildReadHandle(grammar, source);
	const found: { start: number; end: number; node: any }[] = [];
	walkWrappedTree(readNode(handle) as never, accessorOf, (node: any) => {
		const span = spanOf(node);
		if (span != null) found.push({ start: span.start, end: span.end, node });
	});
	const root = found.sort((a, b) => a.start - b.start || b.end - a.end)[0]!.node;
	const kind = model.folds.has(displayName(root.$type)!) ? displayName(root.$type) : storageName(root.$type);
	const built = buildFactoryNodeFromReference(
		materializeBuildInput(root, accessorOf) as never,
		kind!,
		{ factoryMap, factoryShapes: model.factoryShapes, fieldAliasMap: model.fieldAliasMap, factoryFields: model.factoryFields, factorySlots: model.factorySlots } as never,
		{ kindNameFromId: storageName, accessorOf, tree: handle } as never
	);
	return render(built as never);
}

const GO = `package shapes

import (
\t"fmt"
\t"strings"
)

type Point struct {
\tX, Y int
\tName string
}

func Describe(points []Point) error {
\tvar out strings.Builder
\tfor i, p := range points {
\t\tif p.X == 0 {
\t\t\tcontinue
\t\t}
\t\tswitch {
\t\tcase i > 3:
\t\t\treturn nil
\t\tdefault:
\t\t\tout.Reset()
\t\t}
\t\tswitch v := p.value.(type) {
\t\tcase int:
\t\t\tuse(v)
\t\t}
\t\tout.WriteString(fmt.Sprintf("%s=%d", p.Name, points[i].X))
\t\ti++
\t}
\tvar visit func(int) bool
\tq := &Point{X: -1, Y: len(points[1:])}
\treturn visit(q.X)
}
`;

const JAVA = `import java.util.List;
import java.util.Map;

public class Shapes {
    private final Map<String, List<Integer>> index;

    public Shapes(Map<String, List<Integer>> index) {
        this.index = index;
    }

    @Override
    public String describe(List<Integer> values, int limit) {
        for (int i = 0; i < limit; i++) {
            if (!values.isEmpty()) {
                continue;
            }
        }
    }
}
`;

const CSHARP = `using System;
using System.Collections.Generic;

var seed = new[] { 1, 2 };
int? limit = seed[0];
for (int i = 0; i < limit; i++)
{
    if (!(seed.Length > 0))
    {
        continue;
    }
    else
    {
        limit--;
    }
}
Console.WriteLine(format: seed[0], -limit);
`;

afterAll(disposeNativeEngines);

describe('a file already laid out as its formatter lays it comes back unchanged through the builders', () => {
	it.each([
		['go', GO],
		['java', JAVA],
		['csharp', CSHARP]
	])('%s', async (grammar, source) => {
		expect((await rebuiltThroughBuilders(grammar, source)).trimEnd()).toBe(source.trimEnd());
	});
});

describe('a statement list set to the statements it holds', () => {
	it.each([
		['java', java],
		['csharp', csharp]
	])('leaves a comment on its own line before the statement it precedes (%s)', async (_, language) => {
		using engine = (await createEngine(language as never, { nodeStorage: 'object' })) as any;
		const root = engine.parse('class A { void F() { a();\n/* c1 */\nb(); } }');
		const block = [...root.$query().$descendants.ofType(engine.kinds.Block)][0] as any;
		const text: string = block.$with.statements(...block.statements()).$render();
		expect(text).toMatch(/a\(\);\n[ \t]*\/\* c1 \*\/\n[ \t]*b\(\);/);
	});
});

describe('a string that spans lines, rebuilt inside an indented block', () => {
	it.each([
		['java', 'class A {\n    String f() {\n        return """\n            one\n              two\n            """;\n    }\n}\n', '"""\n            one\n              two\n            """'],
		['csharp', 'class A\n{\n    string F()\n    {\n        return @"one\n#if two\n";\n    }\n}\n', '@"one\n#if two\n"']
	])('keeps its text (%s)', async (grammar, source, literal) => {
		expect(await rebuiltThroughBuilders(grammar, source)).toContain(literal);
	});
});

describe.each(['object', 'arena'] as const)('a parsed text block placed into a built, indented block (%s storage)', (nodeStorage) => {
	it('keeps its text', async () => {
		const literal = '"""\n   a\n   """';
		using engine = (await createEngine(java as never, { nodeStorage })) as any;
		const root = engine.parse(`class A { String f() { return ${literal}; } }`);
		const block = [...root.$query().$descendants.ofType(engine.kinds.Block)][0] as any;
		const returned = block.statements()[0].expression();
		const built: string = engine.build.block(engine.build.returnStatement(returned)).$render();
		expect(built).toContain(literal);
	});
});

describe('a C# directive inside an edited declaration', () => {
	it.each([
		['object', '#pragma warning disable CS0618'],
		['object', '#if X'],
		['arena', '#if X']
	] as const)('stays first on its line (%s storage, %s)', async (nodeStorage, directive) => {
		using engine = (await createEngine(csharp as never, { nodeStorage })) as any;
		const closing = directive.startsWith('#if') ? '\n#endif' : '';
		const root = engine.parse(`class A {\n    [Old]\n${directive}\n    public int Z;${closing}\n}\n`);
		const field = [...root.$query().$descendants.ofType(engine.kinds.FieldDeclaration)][0] as any;
		if (field === undefined) return expect.fail('the source reads no field declaration');
		const text = String(field.$with.modifiers(...field.modifiers()));
		expect(text).toMatch(/(^|\n)[ \t]*#/);
		expect(text).not.toMatch(/[^ \t\n][ \t]*#/);
	});
});

describe.each(['object', 'arena'] as const)('a go statement list rendered on its own (%s storage)', (nodeStorage) => {
	const source = 'package p\n\nfunc f() {\n\tif x > 0 {\n\t\tif y > 0 {\n\t\t\ta()\n\t\t}\n\t}\n\tb()\n}\n';

	it('starts at the margin, edited', async () => {
		using engine = (await createEngine(go as never, { nodeStorage })) as any;
		const list = [...engine.parse(source).$query().$descendants.ofType(engine.kinds.StatementList)][0] as any;
		expect(String(list.$with.items(...[...list].reverse()).$render())).toBe('b()\nif x > 0 {\n\tif y > 0 {\n\t\ta()\n\t}\n}\n');
	});

	it('starts at the margin, built', async () => {
		using engine = (await createEngine(go as never, { nodeStorage })) as any;
		const list = [...engine.parse(source).$query().$descendants.ofType(engine.kinds.StatementList)][0] as any;
		const built = engine.build.statementList(...list);
		expect(String(built.$render())).toBe('if x > 0 {\n\tif y > 0 {\n\t\ta()\n\t}\n}\nb()');
	});
});

describe.each(['object', 'arena'] as const)('a comment with its line break set before a go statement (%s storage)', (nodeStorage) => {
	const listOf = (engine: any, root: any) => [...root.$query().$descendants.ofType(engine.kinds.StatementList)][0] as any;

	const commented = async (source: string): Promise<string> => {
		using engine = (await createEngine(go as never, { nodeStorage })) as any;
		const root = engine.parse(source);
		[...listOf(engine, root)][1].$update((draft: any) => {
			draft.$trivia.with({ leading: ['// c'] });
		});
		return String(root.$render());
	};

	const sources = [
		['package p\n\nfunc f() {\n\ta(); b()\n}\n', 'package p\n\nfunc f() {\n\ta(); // c\n\tb()\n}\n'],
		['package p\n\nfunc f() { a(); b() }\n', 'package p\n\nfunc f() { a(); // c\n\tb() }\n']
	] as const;

	it.each(sources)('keeps the text of the file around it (%j)', async (source, expected) => {
		expect(await commented(source)).toBe(expected);
	});

	it('starts at the margin when the list is rendered alone', async () => {
		using engine = (await createEngine(go as never, { nodeStorage })) as any;
		const list = listOf(engine, engine.parse('package p\n\nfunc f() {\n\ta(); b()\n}\n'));
		const [first, second] = [...list];
		expect(String(list.$with.items(first, second.$trivia.with({ leading: ['// c'] })).$render())).toBe('a(); // c\nb()\n');
	});
});

describe('a rebuild keeps what the source means', () => {
	it.each([
		['go', 'package p\n\nfunc f(x int) int {\n\ta := - -x\n\tb := + +x\n\tc := & &x\n\td := & ^x\n\treturn x - -x\n}\n', ['- -x', '+ +x', '& &x', '& ^x', 'x - -x']],
		['go', 'package p\n\nfunc f(ok bool, p *int, ch chan int, x int) {\n\ta := !ok\n\tb := -x\n\tc := *p\n\td := &T{}\n\te := <-ch\n}\n', [':= !ok', ':= -x', ':= *p', ':= &T{}', ':= <-ch']],
		['java', 'class A<T, U> {\n    void f(int x, A<T, U> y) {\n        int a = - -x;\n        int b = + +x;\n    }\n}\n', ['<T, U> {', '- -x', '+ +x']],
		['csharp', 'class A<T, U>\n{\n    void F<V>(int x)\n    {\n        var a = - -x;\n    }\n}\n', ['class A<T, U>', 'F<V>(', '- -x']],
		['csharp', 'class A\n{\n#if X\n    [System.Obsolete]\n#endif\n    void F()\n    {\n    }\n}\n', ['#endif\n']],
		['rust', 'fn f(a: i32) {\n    let x = &&a;\n    let y = a == &&b && &&c == d;\n    return & &a;\n}\n', ['= &&a;', 'a == &&b && &&c == d;', 'return & &a;']],
		['rust', 'fn f(a: i32) {\n    if let 5.. = a {}\n    let x = match a {\n        1.. => &&a,\n        _ if (b..) == c => &&d,\n    };\n}\n', ['5.. = a', '1.. => &&a', '(b..) == c => &&d']]
	])('%s', async (grammar, source, kept) => {
		const text = await rebuiltThroughBuilders(grammar, source);
		for (const fragment of kept) expect(text).toContain(fragment);
	});
});
