// Use the same bundled workload and independent output assertions as the browser.
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const { translate, destination } = await import(pathToFileURL(resolve(process.argv[2], 'translation.mjs')));
const load = async name => (await import(pathToFileURL(resolve('packages', name, 'dist/index.js')))).default;
await translate(await load('typescript'), destination(await load('python')), 0, 1, 0);
console.log('Native translation witnesses passed in both storages');
