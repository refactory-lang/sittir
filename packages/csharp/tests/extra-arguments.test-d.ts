import { createEngine } from '@semmetree/common';
import csharp from '../src/index.ts';

const loose = await createEngine(csharp);
loose.build.integerLiteralDecimal('5');
// @ts-expect-error the builder has one parameter
loose.build.integerLiteralDecimal('5', {});
// @ts-expect-error the builder has one parameter
loose.build.realLiteralSuffixed('2f', 'x');
const strict = await createEngine(csharp, { api: 'strict' });
strict.build.integerLiteralDecimal({ content: '5' });
// @ts-expect-error the builder has one parameter
strict.build.integerLiteralDecimal({ content: '5' }, {});
