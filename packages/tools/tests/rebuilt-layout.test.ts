import { afterAll, describe, expect, it } from 'vitest';
import { createEngine } from '../../common/src/index.ts';
import { spanOf } from '../../common/src/utils.ts';
import csharp from '../../csharp/src/index.ts';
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
		{ kindNameFromId: storageName, accessorOf } as never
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
