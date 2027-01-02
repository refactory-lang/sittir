import type { Engine, Pending, Types } from '@semmetree/types';
import type { FunctionItem, RustAPI } from '@semmetree/rust';
import type { SourceFileTree } from '../src/records/views.ts';

declare const rs: Engine<RustAPI>;

export const functionItem: Types<typeof rs>['functionItem'] = null as unknown as FunctionItem;
export const sameType: FunctionItem = null as unknown as Types<typeof rs>['functionItem'];

// @ts-expect-error a kind the grammar does not have
export type Missing = Types<typeof rs>['notAKind'];

export const parsed: SourceFileTree = rs.parse('fn f() {}\n');

import { createEngine } from '@semmetree/common';
import rust, { type RustNode } from '@semmetree/rust';

declare const node: RustNode;
const wide: string = 'x';

void createEngine(rust, { render: { layout: { indent: '\t' } } });
void createEngine(rust, { render: { layout: { indent: '    ' } } });
void createEngine(rust, { render: { layout: { indent: wide } } });
// @ts-expect-error 'x' is not an indent character
void createEngine(rust, { render: { layout: { indent: 'x' } } });
// @ts-expect-error a line break is not an indent character
void createEngine(rust, { render: { layout: { indent: ' \n' } } });
// @ts-expect-error an empty unit indents nothing
void createEngine(rust, { render: { layout: { indent: '' } } });

rs.render(node, { layout: { indent: '\t' } });
rs.render(node, { layout: { indent: wide } });
// @ts-expect-error per-call units are checked the same way
rs.render(node, { layout: { indent: 'x' } });
// @ts-expect-error a key the grammar's render options do not have
void createEngine(rust, { render: { layout: { indent: '\t' }, indnet: '\t' } });
// @ts-expect-error per-call options take no unknown key either
rs.render(node, { layout: { indent: '\t' }, indnet: '\t' });

// The descriptor's createEngine takes exactly what createEngine(rust, …) takes.
const viaDescriptor: Promise<Engine<RustAPI>> = rust.createEngine({ render: { layout: { indent: '\t' } } });
const viaFunction: Promise<Engine<RustAPI>> = createEngine(rust, { render: { layout: { indent: '\t' } } });
void [viaDescriptor, viaFunction];
void rust.createEngine();
void rust.createEngine({ render: { layout: { indent: '    ' } } });
void rust.createEngine({ render: { layout: { indent: wide } } });
// @ts-expect-error 'x' is not an indent character
void rust.createEngine({ render: { layout: { indent: 'x' } } });
// @ts-expect-error a line break is not an indent character
void rust.createEngine({ render: { layout: { indent: ' \n' } } });
// @ts-expect-error an empty unit indents nothing
void rust.createEngine({ render: { layout: { indent: '' } } });
// @ts-expect-error a key the grammar's render options do not have
void rust.createEngine({ render: { layout: { indent: '\t' }, indnet: '\t' } });
// @ts-expect-error a mistyped value
void rust.createEngine({ render: { layout: { indent: 4 } } });

export const writesParsed: Pending = rs.write('a.rs', rs.parse('fn f() {}\n'));
export const writesBuilt: Pending = rs.write('a.rs', rs.build.sourceFile({}));
export const createsBuilt: Pending = rs.create('a.rs', (build) => build.sourceFile({}));
export const createsParsed: Pending = rs.create('a.rs', () => rs.parse('fn f() {}\n'));
const parsedRoot = rs.parse('fn f() {}\n');
export const writesEdited: Pending = rs.write('a.rs', parsedRoot.$with.statements(...parsedRoot.statements()));
export const createsEdited: Pending = rs.create('a.rs', () => parsedRoot.$with.statements(...parsedRoot.statements()));
export const createsBuiltEdited: Pending = rs.create('a.rs', (build) => build.sourceFile({}).$with.statements());
// @ts-expect-error an edited node that isn't the root kind
void rs.write('a.rs', rs.build.expressionStatement.terminated(rs.build.identifier('a')).$with.expression(rs.build.identifier('b')));
// @ts-expect-error write takes the grammar's root kind, parsed or built, not any node
void rs.write('a.rs', rs.build.identifier('a'));
// @ts-expect-error create's builder returns the grammar's root kind
void rs.create('a.rs', (build) => build.identifier('a'));
export const savesParsed: Pending = parsedRoot.$save('a.rs');
export const savesBuilt: Pending = rs.build.sourceFile({}).$save('a.rs');
export const savesEdited: Pending = parsedRoot.$with.statements(...parsedRoot.statements()).$save('a.rs');
// @ts-expect-error only the grammar's root kind saves itself
void rs.build.expressionStatement.terminated(rs.build.identifier('a')).$save;
// @ts-expect-error a parsed node of another kind has no $save
void parsedRoot.statements()[0]?.$save;
