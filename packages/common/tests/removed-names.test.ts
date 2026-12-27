import { expect, it } from 'vitest';
import * as common from '../src/index.ts';
import * as utils from '../src/utils.ts';

/** Names that said where a node came from, or linked a changed copy to the node it was made from. */
const ORIGINS = ['isParsedNode', 'isFactoryNode', 'Source', 'SOURCE', 'sourceOf', 'isParsed', 'carryParsed', 'carryPlace', 'placeOf'];

/** Names that wrote a side or a unit's sides of a node in place. A draft writes them. */
const SIDE_WRITERS = ['writeTrivia', 'writeUnitSides', 'setSides', 'handleTrivia', 'triviaSide', 'leafLeading', 'leafTrailing', 'leafInner', 'objectLeading', 'objectTrailing', 'objectInner'];

const REMOVED = [...ORIGINS, ...SIDE_WRITERS];

it('no removed name is exported', () => {
	expect(Object.keys({ ...common, ...utils }).filter((name) => REMOVED.includes(name))).toEqual([]);
});
