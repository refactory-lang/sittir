// A list's config takes the list's settings beside its items, and only the
// separators and delimiters the list itself can have.
import { Delimiter } from '@semmetree/common/utils';
import { TSKindId, type VarSpec, type VarSpecs } from '../../packages/go/src/types.ts';

declare const spec: VarSpec.Bound;

export const taken: VarSpecs.LooseConfig[] = [
	{ items: [spec] },
	{ items: [spec], separator: TSKindId.Semi },
	{ items: [spec], separator: TSKindId.Semi, delimiter: Delimiter.Trailing }
];

export const refused: VarSpecs.LooseConfig[] = [
	// @ts-expect-error -- a kind that separates nothing here
	{ items: [spec], separator: TSKindId.Dash },
	// @ts-expect-error -- a number that is no kind of the language
	{ items: [spec], separator: 12345 },
	// @ts-expect-error -- this list has no leading delimiter
	{ items: [spec], delimiter: Delimiter.Leading }
];
