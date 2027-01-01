/**
 * A callback's `build` takes what the engine's own `build` takes at the same
 * path, and a draft node of a kind wherever that kind is admitted. It
 * refuses what the engine's refuses, and the engine's own builders refuse a
 * draft node.
 *
 * Compile-time only: `pnpm run type-check:cross-language`.
 */

import type { DraftBuilders, Engine, DraftNode } from '@semmetree/types';
import type { PythonAPI } from '@semmetree/python';
import type { RustAPI } from '@semmetree/rust';

declare const engine: Engine<RustAPI>;
declare const loose: DraftBuilders<Engine<RustAPI>['build']>;
declare const strict: DraftBuilders<Engine<RustAPI, 'strict'>['build']>;
declare const python: Engine<PythonAPI>;
declare const pythonLoose: DraftBuilders<Engine<PythonAPI>['build']>;
declare const pythonStrict: DraftBuilders<Engine<PythonAPI, 'strict'>['build']>;
declare const text: string;

const word = loose.identifier('x');
export const draftWord: DraftNode = word;
const parameter = loose.parameter({ name: 'x', type: word });

loose.parameter({ name: word, type: 'T', mutable: true });
loose.parameter({ name: engine.build.identifier('x'), type: engine.build.identifier('T') });
loose.parameters([parameter, parameter]);
loose.functionItem({ name: 'f', parameters: [parameter], body: loose.block({ statements: [] }) });
loose.functionItem({ name: word, parameters: loose.parameters([parameter]), body: loose.block() });
loose.arguments([word, word]);
loose.expressionStatement.terminated(loose.callExpression({ function: 'f', arguments: [word] }));
strict.parameter({ name: strict.identifier('x'), type: strict.identifier('T') });
strict.parameter({ name: engine.build.identifier('x'), type: strict.identifier('T') });

pythonLoose.identifier('name');
pythonLoose.identifier(text);
// @ts-expect-error `class` is a reserved word of python, for the engine's own builder
python.build.identifier('class');
// @ts-expect-error `class` is a reserved word of python, for a callback's builder
pythonLoose.identifier('class');
// @ts-expect-error `class` is a reserved word of python, for a callback's strict builder
pythonStrict.identifier('class');

// @ts-expect-error the strict surface takes no bare text for a name, in a callback or outside one
strict.parameter({ name: 'x', type: strict.identifier('T') });
// @ts-expect-error a block is no type, for the engine's own builder
engine.build.parameter({ name: 'x', type: engine.build.block() });
// @ts-expect-error a block is no type, for a callback's builder
loose.parameter({ name: 'x', type: loose.block() });
// @ts-expect-error `nme` is no slot of a parameter
loose.parameter({ name: 'x', type: 'T', nme: 'y' });
// @ts-expect-error `nme` is no slot of a parameter given inside a function
loose.functionItem({ name: 'f', parameters: [{ name: 'x', type: 'T', nme: 1 }], body: [] });
// @ts-expect-error the engine's own builders take no draft node
engine.build.parameter({ name: word, type: 'T' });
// @ts-expect-error the engine's own builders take no draft node in a list
engine.build.functionItem({ name: 'f', parameters: [parameter], body: [] });
// @ts-expect-error a draft node has no members
word.$text();
// @ts-expect-error a draft node has no $with
parameter.$with.name(word);
