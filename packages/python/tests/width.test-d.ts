import python from '../src/index.ts';
import { createEngine } from '@semmetree/common';

const py = await createEngine(python);

export const newlineOnly: string = py.render(py.build.identifier('a'), { layout: { newline: '\n' } }).toString();
// @ts-expect-error python's lists cannot break, so it has no width
export const noWidth: string = py.render(py.build.identifier('a'), { layout: { width: 80 } }).toString();
