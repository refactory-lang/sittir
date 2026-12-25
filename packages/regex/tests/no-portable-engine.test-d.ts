import { createEngine } from '@sittir/common';
import regex from '../src/index.ts';

// @ts-expect-error regex has no bindings, so it has no portable engine
void regex.createEngine({ api: 'portable' });
// @ts-expect-error regex has no bindings, so it has no portable engine
void createEngine(regex, { api: 'portable' });
