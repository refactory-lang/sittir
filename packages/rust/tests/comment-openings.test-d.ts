import { createEngine } from '@semmetree/common';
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
// @ts-expect-error nothing follows the star: /***/ is a plain comment
export const emptyText = build.blockComment.docOuter('');
// @ts-expect-error a slash behind the star closes the comment
export const slash = build.blockComment.docOuter('/ x');
// @ts-expect-error /*** opens a plain comment
export const stars = build.blockComment.docOuter('** x');
export const spelled = build.blockComment.docOuter('* x');
export const plainConfig = build.blockComment({ content: ' x' });
// @ts-expect-error nothing follows the star
export const emptyConfig = build.blockComment.docOuter({ doc: '' });
// @ts-expect-error a config's text is the text itself, so its star is a second one
export const starConfig = build.blockComment.docOuter({ doc: '* x' });
export const docConfig = build.blockComment.docOuter({ doc: ' x' });
declare const text: string;
export const unknownText = [build.blockComment(text), build.blockComment({ content: text }), build.blockComment.docOuter(text), build.blockComment.docOuter({ doc: text })];
