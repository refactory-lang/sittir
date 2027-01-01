import { createEngine } from '@semmetree/common';
import type { Engine } from '@semmetree/types';
import typescript, { type TypescriptAPI } from '@semmetree/typescript';

// The descriptor's createEngine takes exactly what createEngine(typescript, …) takes.
const viaDescriptor: Promise<Engine<TypescriptAPI>> = typescript.createEngine();
const viaFunction: Promise<Engine<TypescriptAPI>> = createEngine(typescript);
void [viaDescriptor, viaFunction];
// @ts-expect-error a key the grammar's render options do not have
void typescript.createEngine({ render: { indnet: '\t' } });
// @ts-expect-error the function form refuses it the same way
void createEngine(typescript, { render: { indnet: '\t' } });
