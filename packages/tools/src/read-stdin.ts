import { text } from 'node:stream/consumers';

export function readStdin(input: NodeJS.ReadableStream = process.stdin): Promise<string> {
	return text(input);
}
