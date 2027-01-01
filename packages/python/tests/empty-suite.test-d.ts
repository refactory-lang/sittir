import { createEngine } from '@semmetree/common';
import python from '../src/index.ts';

const { build, kinds } = await createEngine(python);

build.suiteEmpty();
// @ts-expect-error the line break is no value
build.suiteEmpty(kinds.Newline);
// @ts-expect-error a line break is no body
build.whileStatement({ condition: 'x', body: kinds.Newline });
