import { readFileSync } from 'node:fs';
import { translate } from './translate.mjs';

const file = process.argv[2];
if (!file || process.argv.length !== 3) throw new Error('Expected one input path');
process.stdout.write(translate(readFileSync(file, 'utf8'), file));
