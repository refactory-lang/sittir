import { createEngine } from '@sittir/common';
import csharp from '../src/index.ts';

const loose = await createEngine(csharp);
loose.build.realLiteralPoint('1.2');
// @ts-expect-error the builder has one parameter
loose.build.realLiteralPoint('1.2', {});
// @ts-expect-error the builder has one parameter
loose.build.realLiteralLeadingPoint('.2', 'x');
const strict = await createEngine(csharp, { api: 'strict' });
strict.build.realLiteralPoint({ integer: '1', fraction: '2' });
// @ts-expect-error the builder has one parameter
strict.build.realLiteralPoint({ integer: '1', fraction: '2' }, {});
