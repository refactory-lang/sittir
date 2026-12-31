import type { EngineHandle } from './engine-scope.ts';
import type { ListViewWrapper } from './list-fills.ts';

export type DraftStep = readonly [kind: number, slot: string];

export interface DraftFunctions {
	fromSlots(kind: number, slots: Readonly<Record<string, unknown>>, options: object): unknown;
	hasDraft(kind: number): boolean;
	isRepeated(kind: number, slot: string): boolean;
	holdsUnits(kind: number, slot: string): boolean;
	holdsText(kind: number, slot: string): boolean;
	restaged(kind: number, again: (slot: string) => void): void;
	wrapperAt(kind: number, slot: string): number | undefined;
	contentSlot(wrapper: number): string | undefined;
	groupAt(kind: number, key: string): string | undefined;
	listAt(kind: number, slot: string): number | undefined;
	readsAsList(kind: number, slot: string): boolean;
	clearCrossed(kind: number, slot: string, clear: (slot: string) => void): void;
	clearBranch(kind: number, slot: string, clear: (slot: string) => void): void;
	branchSlots(kind: number): readonly string[];
	settingKey(kind: number, option: string): string | undefined;
	checkSetting(kind: number, option: string, value: unknown): void;
	itemsSlot(kind: number): string | undefined;
	itemWrapper(kind: number): ListViewWrapper | undefined;
	loneDelimiter(kind: number): readonly [itemsSlot: string, side: 'leading' | 'trailing'] | undefined;
	shownNames(kind: number): readonly string[];
	checkDraft(kind: number, node: Readonly<Record<string, () => unknown>>, handle: EngineHandle): void;
	leafText(kind: number, text: string): string | undefined;
	triviaInterior(kind: number): boolean;
	refusedComments(kind: number, side: 'leading' | 'trailing'): readonly number[];
}
