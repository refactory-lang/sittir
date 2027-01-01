import { createEngine } from '@semmetree/common';
import python from '../src/index.ts';

const { build } = await createEngine(python);
const code = build.string({ contents: [build.stringContent('q')] });
build.execStatement({ code });
// @ts-expect-error the builder has one parameter
build.execStatement({ code }, {});
