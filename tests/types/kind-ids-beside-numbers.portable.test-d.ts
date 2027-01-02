import type { PortableSurface } from '@semmetree/types';
import python, { type PythonAPI } from '@semmetree/python';
import typescript, { type TypescriptAPI } from '@semmetree/typescript';

// A portable build takes no kind id, and one given where a number may go would be written as that number.
declare const ts: PortableSurface<TypescriptAPI>;
declare const py: PortableSurface<PythonAPI>;
declare const some: number;
declare enum Port {
	Http = 80
}

ts.build.statement.return({ expression: 45 });
ts.build.statement.return({ expression: some });
ts.build.statement.return({ expression: Port.Http });
ts.build.expression.call({ callee: 'f', arguments: [1, some] });
ts.build.literal.number({ $value: 45 });
// @ts-expect-error
ts.build.statement.return({ expression: typescript.kinds.Comma });
// @ts-expect-error
ts.build.expression.call({ callee: 'f', arguments: [1, typescript.kinds.Comma] });
// @ts-expect-error
ts.build.statement.return({ expression: { $path: 'literal.number', $value: typescript.kinds.Comma } });
// @ts-expect-error
ts.build.literal.number({ $value: typescript.kinds.Comma });
// @ts-expect-error
py.build.statement.return({ expression: python.kinds.Newline });
