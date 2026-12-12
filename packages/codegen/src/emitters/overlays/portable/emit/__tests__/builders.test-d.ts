import type { PinnedBuilders } from '../engine.ts';

declare const t: PinnedBuilders;
const value = t.stringSingle('x');
const returned = t.returnStatement(t.identifier('y'));
export const written = t.switchCase({ labels: value, statements: [returned] });
// @ts-expect-error
export const misspelled = t.switchCase({ labels: value, body: [returned] });
