import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = resolve(process.argv[2] || '.')
const load = async lang => (await import(pathToFileURL(resolve(root, 'packages', lang, 'dist/index.js')))).default
const [typescript, python] = await Promise.all(['typescript', 'python'].map(load))
const source = 'client.fetch(url);\nclient.fetch(path);\nclient.fetch(url, opts);\nbackup.fetch(url);\nclient?.fetch(url);\n'
const expected = 'client.request({ url: url });\n' + source.slice(source.indexOf('\n') + 1)

function runEdit(ts, kind) {
	const tree = ts.parse(source)
	const calls = tree.$query().$descendants.ofType(kind)
	const hits = calls.where(c =>
		c.callee.some(m =>
			m.object.eq('client').and(m.property.eq('fetch')).and(m.is('optionalChain').not())
		).and(c.arguments.count().eq(1))
	)
	const names = [...hits].map(c => String(ts.render(c.arguments()[0])))
	assert.deepEqual(names, ['url', 'path'])
	hits.at(0).$update((draft, build) => {
		const value = draft.arguments[0]
		draft.callee.property = 'request'
		draft.arguments[0] = build.object(build.pair({ key: build.identifier('url'), value }))
	})
	const output = String(ts.render(tree))
	assert.equal(output, expected)
	assert.equal(String(ts.render(ts.parse(output))), output)
	return names
}

function checkStructures(from, to) {
	const project = code => from.parse(code).statements[0]
	const render = call => String(to.render(to.build.file({ statements: [call] })))
	const call = project('client.fetch(url);')
	const { typeArguments, ...simple } = call
	assert.deepEqual(typeArguments, [])
	const emptyAccepted = (() => {
		try {
			render(call)
			return true
		} catch (error) {
			assert.match(error.message, /typeArguments/)
			return false
		}
	})()
	assert.equal(render(simple).trim(), 'client.fetch(url)')
	assert.ok(project('client.fetch<T>(url);').typeArguments.length > 0)

	const { typeArguments: omitted, ...request } = project('client.request({url: path});')
	assert.deepEqual(omitted, [])
	const [object] = request.arguments
	assert.equal(object.$path, 'expression.collection.object')
	const [field] = object.properties
	assert.equal(field.$path, 'element.pair')
	assert.equal(field.key, 'url')
	assert.equal(field.value, 'path')
	const key = { $path: 'literal.string', elements: [{ $path: 'literal.string.text', $value: field.key }] }
	const map = { $path: 'expression.collection.map', elements: [{ ...field, key }] }
	const lowered = { ...request, arguments: [map] }
	const text = render(lowered)
	assert.equal(text.trim(), 'client.request({"url": path})')
	assert.deepEqual(JSON.parse(JSON.stringify(to.parse(text).statements[0])), lowered)
	const { typeArguments: empty, ...optional } = project('client?.ping(url);')
	assert.deepEqual(empty, [])
	assert.throws(() => render(optional), /optionalChain/)
	return { emptyAccepted, text }
}

for (const nodeStorage of ['object', 'arena']) {
	const ts = await typescript.createEngine({ nodeStorage })
	const py = await python.createEngine({ nodeStorage })
	const from = await typescript.createEngine({ nodeStorage, api: 'portable' })
	const to = await python.createEngine({ nodeStorage, api: 'portable' })
	try {
		const direct = runEdit(ts, ts.kinds.CallExpressionCall)
		const portable = runEdit(ts, ts.kinds.portable.expression.call.member)
		assert.deepEqual(portable, direct)
		const tree = py.parse('client.fetch(url)\nclient.fetch(url, opts)\n')
		const calls = tree.$query().$descendants.ofType(py.kinds.portable.expression.call.member)
		const lengths = nodes => [...nodes].map(c => c.arguments().length)
		const getter = lengths(calls.filter(c => c.arguments().length === 1))
		const recorded = lengths(calls.where(c => c.arguments.count().eq(1)))
		assert.deepEqual(getter, [1])
		if (JSON.stringify(recorded) !== JSON.stringify(getter)) console.warn('Python count diverges from getter', nodeStorage, recorded)
		console.log(JSON.stringify({ nodeStorage, direct, portable, getter, recorded, ...checkStructures(from, to) }))
	} finally {
		for (const engine of [to, from, py, ts]) engine.dispose()
	}
}
