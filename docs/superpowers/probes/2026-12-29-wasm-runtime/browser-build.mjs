import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readFile, mkdir, copyFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fixtures } from './cases.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const [root, out, ...filter] = process.argv.slice(2);
const loader = join(here, 'loader.mjs');
const denied = names => 'export { ' + names.map(name => 'refuse as ' + name).join(', ') +
  ' } from ' + JSON.stringify(loader);
const host = {
  name: 'semmetree-worker-host',
  setup(b) {
    // This experiment substitutes only at bundle time. Keep generated sources untouched.
    b.onResolve({ filter: /\/backend\.(js|ts)$/ }, () => ({ path: loader }));
    b.onLoad({ filter: /\/native-binding\.(js|ts)$/ }, () => ({
      contents: denied(['hostPlatform', 'platformSuffix', 'targetSuffix', 'platformPackageName',
        'addonFileName', 'engineLibraryName', 'isStdLibrary', 'stdLibrariesLinkedBy', 'engineStampOf',
        'recordLoadedEngine', 'nativeBinaryHome', 'nativeLoadFailure', 'LOADED_ENGINE', 'ENGINE_REFUSAL']),
      resolveDir: here
    }));
    b.onLoad({ filter: /\/pending\.(js|ts)$/ }, () => ({
      contents: denied(['currentText', 'pendingFile']), resolveDir: here
    }));
    b.onLoad({ filter: /\/metrics\.(js|ts)$/ }, () => ({
      contents: 'export const metricsEnabled = false; export function withMetrics(_, __, f) {return f()} ' +
        'export function recordFfi() {} ' + denied(['dumpMetrics', 'dataBytes']), resolveDir: here
    }));
    b.onLoad({ filter: /\/render-engine\.js$/ }, async ({ path }) => {
      const code = await readFile(path, 'utf8');
      return { contents: code
        .replace(/^import .* from ['"]node:(path|url)['"];?$/gm, '')
        .replace(/^const __dirname = .*;$/m, '')
        .replace(/templatesPath: join\([^)]*\)/, "templatesPath: ''") };
    });
    b.onLoad({ filter: /\/common\/(dist|src)\/engine\.(js|ts)$/ }, async ({ path }) => ({
      loader: path.endsWith('.ts') ? 'ts' : 'js',
      contents: 'import { refuse as refuseOutput } from ' + JSON.stringify(loader) + ';\n' +
        (await readFile(path, 'utf8')).replace('process.stdout.write(text)', 'refuseOutput()')
    }));
  }
};
// Build a test-only entry in memory. Neither the page nor the worker can request
// a live engine from the bundles we serve.
async function testModule(lang) {
  const dist = resolve(root, 'packages', lang, 'dist');
  const { outputFiles } = await build({
    stdin: {
      contents: `
        import language from ${JSON.stringify(join(dist, 'index.js'))};
        import { RENDER_MODULE_HASH } from ${JSON.stringify(join(dist, 'hash.js'))};
        import { initialize } from './loader.mjs';
        export async function open(bytes, nodeStorage) {
          await initialize(bytes, RENDER_MODULE_HASH);
          return language.createEngine({ nodeStorage });
        }
      `, resolveDir: here
    },
    plugins: [host], bundle: true, format: 'esm', platform: 'browser', target: 'es2023',
    define: { 'process.versions.bun': 'undefined' }, minify: true, write: false
  });
  const bytes = await readFile(join(out, lang + '.wasm'));
  const url = 'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64');
  return async (storage, id) => (await import(url + '#' + storage + id)).open(bytes, storage);
}

async function checkInstances(from, to, ownSource) {
  const openSource = await testModule(from);
  const openTarget = from === to ? openSource : await testModule(to);
  for (const storage of ['object', 'arena']) {
    const first = await openSource(storage, 1);
    let second;
    try {
      second = await openTarget(storage, 2);
      const node = first.parse(fixtures[from]);
      const own = second.parse(ownSource);
      assert.equal(String(first.render(node)), fixtures[from]);
      assert.throws(() => second.render(node), {
        message: `cannot render a ${from} node through a ${to} engine`
      });
      assert.throws(() => structuredClone(node), { name: 'DataCloneError' });
      assert.equal(String(second.render(own)), ownSource);
    } finally {
      first.dispose();
      second?.dispose();
    }
  }
  console.log(`${from} → ${to}: separate Wasm instances refused foreign nodes in both storages`);
}

await mkdir(out, { recursive: true });
const languages = filter.length ? filter : Object.keys(fixtures);
if (languages.includes('regex')) await checkInstances('regex', 'regex', 'z(y|x)+');
if (languages.includes('typescript') && languages.includes('rust')) {
  await checkInstances('typescript', 'rust', fixtures.rust);
}
for (const lang of languages) {
  if (!Object.hasOwn(fixtures, lang)) throw Error('Unknown language ' + lang);
  const dist = resolve(root, 'packages', lang, 'dist');
  const result = await build({
    stdin: {
      contents: `
        import language from ${JSON.stringify(join(dist, 'index.js'))};
        import { RENDER_MODULE_HASH } from ${JSON.stringify(join(dist, 'hash.js'))};
        import { initialize } from './loader.mjs';
        import { run } from './cases.mjs';
        import { measure } from './workload.mjs';
        export async function execute(bytes, input) {
          const t = performance.now();
          const { memory, exported } = await initialize(bytes, RENDER_MODULE_HASH);
          const initMs = performance.now() - t;
          const before = memory.buffer.byteLength;
          const results = await run(language, ${JSON.stringify(lang)}, input);
          const workload = {};
          if (${JSON.stringify(lang)} === 'rust') {
            for (const storage of ['object', 'arena']) {
              workload[storage] = await measure(language, storage, () => memory.grow(1));
            }
          }
          return { results, exported, initMs, before, after: memory.buffer.byteLength, workload };
        }
      `, resolveDir: here
    },
    plugins: [host], bundle: true, format: 'esm', platform: 'browser', target: 'es2023',
    define: { 'process.versions.bun': 'undefined' }, minify: true, metafile: true,
    outfile: join(out, lang + '.mjs')
  });
  for (const [path, info] of Object.entries(result.metafile.outputs)) {
    if (info.imports.some(i => i.external)) throw Error('external dependency in ' + path);
    console.log(lang, info.bytes);
  }
}

for (const name of ['worker.mjs', 'verify.mjs', 'index.html']) await copyFile(join(here, name), join(out, name));
