import { generateMap, publishMap } from './shared-map.ts';

const [grammar, file, root] = process.argv.slice(2) as [string, string, string];
publishMap(file, await generateMap(grammar, root));
