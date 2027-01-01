import { createEngine } from '@semmetree/common';
import regex from '../src/index.ts';

// @ts-expect-error regex has no bindings, so it has no portable surface
void regex.createEngine({ api: 'portable' });
// @ts-expect-error regex has no bindings, so it has no portable surface
void createEngine(regex, { api: 'portable' });
