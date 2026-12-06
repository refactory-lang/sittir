// A leaf's read data as another thread or process gets it: its storage
// members, which carry its coordinate, and its text. Its members are copied
// by hand because a node has no JSON form (its `toJSON` refuses), and its
// hold on its tree (the handle fields, a chunk's words among them) is left
// out: a copy holds no tree.
import { HANDLE_FIELDS } from '../../src/handle.ts';

export function leafReadData(leaf: object): Record<string, unknown> {
	const members = Object.entries(leaf).filter(([key, member]) => typeof member !== 'function' && key !== '$trivia' && !HANDLE_FIELDS.has(key));
	return { ...Object.fromEntries(members), $text: (leaf as { $text(): string }).$text() };
}
