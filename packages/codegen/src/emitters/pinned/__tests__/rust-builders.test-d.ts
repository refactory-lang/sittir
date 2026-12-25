import type { PinnedRustBuilders } from '../engine.ts';

declare const t: PinnedRustBuilders;
const value = t.integerLiteral('1');
export const written = t.constItem({ name: 'A', type: 'Width', value });
// @ts-expect-error
export const misspelled = t.constItem({ name: 'A', type: 'Width', valu: value });
