import { Delimiter } from '@semmetree/common/utils';
import rust from '../src/index.ts';
import { createEngine } from '@semmetree/common';

const rs = await createEngine(rust);
const name = rs.build.identifier('a');

export const admitted: string = rs.render(name, { argumentsElements: { item: { delimiter: Delimiter.TrailingIfBroken } } }).toString();
export const beside: string = rs.render(name, { argumentsElements: { item: { delimiter: Delimiter.Trailing } } }).toString();
