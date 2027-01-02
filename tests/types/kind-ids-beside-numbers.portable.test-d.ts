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

// In a value that is one of several structures.
declare const either: boolean;
const one = { $path: 'literal.number.integer', $value: 1 } as const;
const half = { $path: 'literal.number.float', $value: 1.5 } as const;
const comma = { $path: 'literal.number', $value: typescript.kinds.Comma } as const;
ts.build.statement.return({ expression: either ? one : half });
// @ts-expect-error
ts.build.statement.return({ expression: either ? comma : one });
// @ts-expect-error
ts.build.statement.return({ expression: either ? typescript.kinds.Comma : 1 });
// @ts-expect-error
ts.build.statement.return({ expression: either ? { $path: 'expression.await', expression: typescript.kinds.Comma } : one });

// @ts-expect-error
py.build.statement.return({ expression: python.kinds.Newline });
