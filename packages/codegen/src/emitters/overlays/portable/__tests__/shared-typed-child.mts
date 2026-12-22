import { generateTyped, publishTyped } from './shared-typed.ts';

const [grammar, file, root] = process.argv.slice(2) as [string, string, string];
publishTyped(file, await generateTyped(grammar, root));
