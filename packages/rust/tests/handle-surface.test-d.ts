import type { FunctionItem, Identifier } from '@semmetree/rust';
import type { SourceFileTree } from '../src/records/views.ts';

declare const built: FunctionItem;
declare const leaf: Identifier;
declare const root: SourceFileTree;

// @ts-expect-error a node does not expose the allocation its record is in
void built.$allocation;
// @ts-expect-error nor its address
void built.$at;
// @ts-expect-error nor its tree handle
void built.$tree;
// @ts-expect-error nor its child cache
void built.$cache;
// @ts-expect-error nor whether it was moved
void built.$owned;
// @ts-expect-error a leaf does not expose its entry
void leaf.$textRef;
// @ts-expect-error nor its site
void leaf.$site;
// @ts-expect-error a parsed root does not expose the allocation its record is in
void root.$allocation;
// @ts-expect-error nor its address
void root.$at;
