import { readFile } from 'node:fs/promises'
import { resolve, relative } from 'node:path'
import { createRequire } from 'node:module'

const root = resolve(process.argv[2] || '.')
const tooling = resolve(process.argv[3] || root)
const { build, version } = createRequire(resolve(tooling, 'package.json'))('esbuild')
for (const language of ['typescript', 'python']) {
	const pkg = resolve(root, 'packages', language)
	const bytes = await readFile(resolve(pkg, '.sittir/parser.wasm'))
	const module = await WebAssembly.compile(bytes)
	console.log({ language, grammarBytes: bytes.length, exports: WebAssembly.Module.exports(module).map(x => x.name) })
	const options = {
		absWorkingDir: root,
		entryPoints: [resolve(pkg, 'dist/index.js')],
		bundle: true,
		splitting: true,
		format: 'esm',
		platform: 'browser',
		minify: true,
		write: false,
		outdir: 'size-only',
		logLevel: 'silent'
	}
	try {
		await build(options)
		console.log('Browser graph resolved. Test it in a worker before claiming support.')
	} catch (e) {
		if (!e.errors?.length || !e.errors.every(error => error.text.includes('Could not resolve "node:'))) throw e
		console.log('Unresolved Node imports', e.errors.length)
		for (const { location, text } of e.errors) console.log(location.file, text)
	}
	const { outputFiles } = await build({ ...options, external: ['node:*'] })
	console.log({
		version,
		diagnosticOnlyJSBytes: outputFiles.reduce((n, file) => n + file.contents.length, 0),
		chunks: outputFiles.map(file => [relative(resolve(root, 'size-only'), file.path), file.contents.length])
	})
}
