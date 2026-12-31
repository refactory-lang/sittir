import { createEngine } from '@sittir/common';
import rust from '../src/index.ts';

const { build } = await createEngine(rust);

export const banner = build.blockComment('** banner **');
export const star = build.blockComment('*');
export const plain = build.blockComment(' a * b ');
// @ts-expect-error the text reads as an outer doc comment
export const outer = build.blockComment('* x');
// @ts-expect-error the text reads as an inner doc comment
export const inner = build.blockComment('! x');
export const doc = build.blockComment.docOuter(' x ');
// @ts-expect-error an outer doc comment has a text: /***/ is a plain comment
export const empty = build.blockComment.docOuter();
export const emptyInner = build.blockComment.docInner();
