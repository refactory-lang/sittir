import { expect, it } from 'vitest';
import * as common from '../src/index.ts';
import * as utils from '../src/utils.ts';

/** Names that said where a node came from, or linked a changed copy to the node it was made from. */
const REMOVED = ['isParsedNode', 'isFactoryNode', 'Source', 'SOURCE', 'sourceOf', 'isParsed', 'carryParsed', 'carryPlace', 'placeOf'];

it('no removed name is exported', () => {
	expect(Object.keys({ ...common, ...utils }).filter((name) => REMOVED.includes(name))).toEqual([]);
});
