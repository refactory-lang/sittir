import { createEngine } from '@semmetree/common';
import typescript from '../src/index.ts';

const { build: t } = await createEngine(typescript);
const name = t.objectPattern('build');
t.arrowFunction.callSignature({ parameters: t.formalParameters(t.requiredParameter({ name })), body: 'x' });
t.arrowFunction.parameter({ content: 'build', body: 'x' });
// @ts-expect-error Destructuring requires a parenthesized parameter list.
t.arrowFunction.parameter({ content: name, body: 'x' });
