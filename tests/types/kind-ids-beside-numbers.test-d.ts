import type { Engine } from '@semmetree/types';
import type { GoAPI } from '@semmetree/go';
import type { PythonAPI } from '@semmetree/python';
import type { RustAPI } from '@semmetree/rust';
import type { TypescriptAPI } from '@semmetree/typescript';

// A kind id is a number at run time, so where a number may go, only the types can refuse the id of a kind the slot doesn't hold.
declare const ts: Engine<TypescriptAPI>;
declare const py: Engine<PythonAPI>;
declare const pyStrict: Engine<PythonAPI, 'strict'>;
declare const rs: Engine<RustAPI>;
declare const go: Engine<GoAPI>;
declare const some: number;
declare enum Port {
	Http = 80
}

// In a config, bare, and in a list.
rs.build.letDeclaration({ name: 'a', value: 1 });
// @ts-expect-error
rs.build.letDeclaration({ name: rs.kinds.Underscore, value: rs.kinds.Underscore });
ts.build.returnStatement(45);
ts.build.returnStatement(ts.kinds.False);
ts.build.returnStatement(Port.Http);
// @ts-expect-error
ts.build.returnStatement(ts.kinds.Comma);
ts.build.array(['a', 1, ts.kinds.This]);
// @ts-expect-error
ts.build.array(['a', ts.kinds.Comma]);
// @ts-expect-error
py.build.whileStatement({ condition: py.kinds.Newline, body: [] });
// @ts-expect-error
py.build.whileStatement({ condition: 'x', body: py.kinds.Newline });
// @ts-expect-error
go.build.returnStatement(go.kinds.Comma);

// In a setter.
declare const decl: ReturnType<typeof ts.build.variableDeclaratorPlain>;
decl.$with.value(ts.kinds.False);
// @ts-expect-error
decl.$with.value(ts.kinds.Comma);

// In a slot that counts how often a word is written.
py.build.importPrefix({ dots: 2 });
py.build.importPrefix({ dots: some });
py.build.importPrefix({ dots: Port.Http });
pyStrict.build.importPrefix({ dots: 2 });
pyStrict.build.importPrefix({ dots: some });
py.build.importPrefix({ dots: 2 }).$with.dots(3);
// @ts-expect-error
py.build.importPrefix({ dots: py.kinds.Newline });
// @ts-expect-error
py.build.importPrefix({ dots: py.kinds.Dot });
// @ts-expect-error
pyStrict.build.importPrefix({ dots: py.kinds.Newline });
// @ts-expect-error
py.build.importPrefix({ dots: 2 }).$with.dots(py.kinds.Newline);
