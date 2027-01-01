import type { Engine } from '@semmetree/types';
import type { RustAPI } from '../src/index.ts';
import type * as T from '../src/types.ts';

declare const strict: Engine<RustAPI, 'strict'>;
declare const read: T.MatchBlock.Bound;
type Arm = ReturnType<T.MatchBlock.Bound['matchBlockArms']>[number];
declare const arm: Exclude<Arm, { readonly $type: T.LastMatchArm['$type'] }>;
declare const last: Extract<Arm, { readonly $type: T.LastMatchArm['$type'] }>;

export const none = strict.build.matchBlock([]);
export const again = strict.build.matchBlock(read.matchBlockArms());
export const ended = strict.build.matchBlock([last]);
// @ts-expect-error the last arm of a match stands last
export const misplaced = strict.build.matchBlock([last, arm]);
