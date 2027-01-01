// A print that fails, and one with options of its own, leave an edited file as
// it was: the next default print writes what the first one did.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, onTestFinished } from 'vitest';
import { createEngine } from '@semmetree/common';
import rust from '../../rust/src/index.ts';

const SOURCE = '/* a */ fn a( x:X ) { b(1 , 2); }\n\nfn d( ) { "one\ntwo"; }\n';
const EDITED = SOURCE.replace('fn a(', 'fn n(');

let directory: string;
beforeAll(() => {
	directory = mkdtempSync(join(tmpdir(), 'semmetree-failed-prints-'));
});
afterAll(() => rmSync(directory, { recursive: true, force: true }));

describe.each(['object', 'arena'] as const)('in %s storage', (nodeStorage) => {
	const edited = async (): Promise<{ readonly engine: any; readonly root: any }> => {
		const engine: any = await createEngine(rust, { nodeStorage });
		onTestFinished(() => engine.dispose());
		const root: any = engine.parse(SOURCE);
		root.$update((draft: any) => void (draft.statements[0].name = 'n'));
		return { engine, root };
	};
	const liveOf = (engine: any): number | undefined => engine.diagnostics.arenaMemory()?.live;

	it.each(['before any print', 'after a print'])('an edited file whose write to disk fails %s prints and is written as it stands', async (when) => {
		const { engine, root } = await edited();
		if (when === 'after a print') expect(String(root)).toBe(EDITED);
		const fails = (): Promise<void> => expect((async () => engine.write(join(directory, 'none', 'a.rs'), root))()).rejects.toThrow(/none/);
		await fails();
		const live = liveOf(engine);
		await fails();
		expect(liveOf(engine)).toBe(live);
		expect([String(root), String(root)]).toEqual([EDITED, EDITED]);
		const path = join(directory, `${nodeStorage}-${when.length}.rs`);
		await engine.write(path, root);
		expect(readFileSync(path, 'utf8')).toBe(EDITED);
	});

	it('an edited file that holds a node no template can write prints again once that node is replaced', async () => {
		const { engine, root } = await edited();
		const unfinished = engine.build.functionItem({ name: 'u', parameters: [engine.build.parameter({ name: 'x' })], body: engine.build.block() });
		root.$update((draft: any) => void draft.statements.push(unfinished));
		const fails = (): void => expect(() => String(root)).toThrow(/Missing field `_type`/);
		fails();
		const live = liveOf(engine);
		fails();
		expect(liveOf(engine)).toBe(live);
		expect(String(root.statements()[0])).toBe(EDITED.slice(0, EDITED.indexOf('\n')));
		root.$update((draft: any) => void draft.statements.pop());
		expect(String(root)).toBe(EDITED);
	});

	it('an edited file printed with other options prints under the default ones as before', async () => {
		const { engine, root } = await edited();
		const crlf = { layout: { newline: '\r\n' } };
		expect(String(engine.render(root, crlf))).toBe(EDITED.replaceAll('\n', '\r\n').replace('one\r\ntwo', 'one\ntwo'));
		expect(String(root)).toBe(EDITED);
		root.$update((draft: any) => void (draft.statements[1].name = 'e'));
		expect(String(root)).toBe(EDITED.replace('fn d(', 'fn e('));
	});
});
