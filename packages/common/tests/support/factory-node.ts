import { NODE_BRAND } from '../../src/node-brand.ts';

/** A hand-written node: its members, then the brand that tells it from a plain object. */
export const factoryNode = <T extends object>(node: T): T => ({ ...node, [NODE_BRAND]: true });
