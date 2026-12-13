import { describe, expect, it } from 'vitest';
import { runPinned } from '../read.ts';

describe('the pinned child rebuilds the items of a file through the pinned builders', () => {
	it('answers each top-level item with its source and its rebuilt render', async () => {
		const items = await runPinned('rebuildFile', { language: 'typescript', source: 'type T = Foo<Bar>;\ntype U = string;\n' });
		expect(items.map((item) => item.source)).toEqual(['type T = Foo<Bar>;', 'type U = string;']);
		expect(items.map((item) => item.result)).toEqual([{ rendered: 'type T = Foo<Bar>;' }, { rendered: 'type U = string;' }]);
	}, 120_000);

	it('rebuilds a kind the builders have no entry for as the tagged bag its parent builder resolves', async () => {
		const [item] = await runPinned('rebuildFile', { language: 'typescript', source: 'import a from "b";\n' });
		expect(item?.result).toEqual({ rendered: 'import a from "b";' });
		const [pub] = await runPinned('rebuildFile', { language: 'rust', source: 'pub fn f(a: i32) {}\n' });
		expect(pub?.result).toEqual({ rendered: 'pub fn f(a: i32) {}' });
	}, 120_000);

	it('rebuilds a node whose only slot holds an arm as that arm', async () => {
		const [item] = await runPinned('rebuildFile', { language: 'rust', source: 'use a::{b::*, c};\n' });
		expect(item?.result).toEqual({ rendered: 'use a::{b::*, c};' });
	}, 120_000);

	it('builds a node whose only slot is absent without an argument', async () => {
		const [item] = await runPinned('rebuildFile', { language: 'rust', source: 'use a::{*};\n' });
		expect(item?.result).toEqual({ rendered: 'use a::{*};' });
	}, 120_000);

	it('passes a slot the parent builder takes under the slot keys of its child', async () => {
		const source = 'const A: &str = r"a";\nconst B: &[u8] = br#"say "b""#;\n';
		const items = await runPinned('rebuildFile', { language: 'rust', source });
		expect(items.map((item) => item.result)).toEqual([{ rendered: 'const A: &str = r"a";' }, { rendered: 'const B: &[u8] = br#"say "b""#;' }]);
	}, 120_000);

	it('rebuilds a kind whose only slot is text from that text', async () => {
		const [item] = await runPinned('rebuildFile', { language: 'typescript', source: 'const a = "x\\n";\n' });
		expect(item?.result).toEqual({ rendered: 'const a = "x\\n";' });
	}, 120_000);

	it('answers a refusal for an item whose text the pinned builder refuses', async () => {
		const [item] = await runPinned('rebuildFile', { language: 'typescript', source: 'const a = `the $type tag`;\n' });
		expect(item?.result).toEqual({ refused: expect.stringMatching(/^_template_chars: text does not match pattern/) });
	}, 120_000);
});
