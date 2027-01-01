import type { ModifierPlans, SlotModifierTests } from '@semmetree/model/portable-read-table';
import type { GuardedPath } from './portable-is.ts';

export interface PortableQueryEmitInput {
	readonly imports: { readonly is: string; readonly types: string };
	readonly paths: readonly GuardedPath[];
	readonly modifiers: Readonly<Record<number, ModifierPlans>>;
	readonly slotModifiers: Readonly<Record<number, SlotModifierTests>>;
}
