import { allGrammars, REPO_ROOT } from '@semmetree/codegen/grammars';
import { regenerateGrammars } from '../regen.ts';

const force = process.argv.includes('--force') || process.env.SMTREE_REGEN_FORCE === '1';
const verbose = process.argv.includes('--verbose') || process.env.SMTREE_REGEN_VERBOSE === '1';
const status = await regenerateGrammars(allGrammars(), REPO_ROOT, { force, verbose });
if (status !== 0) process.exit(status);
