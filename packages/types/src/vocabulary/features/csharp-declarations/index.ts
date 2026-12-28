export type * from './declaration.ts';

import type { ClassVisibility } from '../visibility/class-visibility/index.ts';
import type { TypeVisibility } from '../visibility/type-visibility/index.ts';
import type { Records } from '../methods/classes/records/index.ts';
import type { Structs } from '../structs/index.ts';
import type { OperatorOverloading } from '../operator-overloading/index.ts';
import type { ModuleDeclarations } from '../modules/module-declarations/index.ts';
import type { Accessors } from '../methods/accessors/index.ts';
import type { AccessorSignatures } from '../methods/accessors/accessor-signatures/index.ts';
import type { ForeignFunctionInterface } from '../foreign-function-interface/index.ts';
import type { Indexers } from '../methods/accessors/indexers/index.ts';
import type { Events } from '../methods/accessors/events/index.ts';
import type { Destructors } from '../methods/classes/destructors/index.ts';
import type { WhereClauses } from '../parametric-polymorphism/bounded-quantification/where-clauses/index.ts';

/** C#'s declarations: delegates, record structs, file-scoped modules, init-only setters, and the modifiers no other language states on them. */
export interface CsharpDeclarations extends ClassVisibility, TypeVisibility, Records, Structs, OperatorOverloading, ModuleDeclarations, Accessors, AccessorSignatures, ForeignFunctionInterface, Indexers, Events, Destructors, WhereClauses {
	readonly 'csharp-declarations': true;
}
