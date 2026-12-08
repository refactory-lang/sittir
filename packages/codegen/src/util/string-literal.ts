import { asciiJson } from './generated-source.ts';

export const stringLiteral = (text: string): string => asciiJson(text);

export const singleQuotedLiteral = (text: string): string => `'${asciiJson(text).slice(1, -1).replace(/\\"/g, '"').replace(/'/g, "\\'")}'`;

const RUST_ESCAPES: Readonly<Record<string, string>> = { '\\': '\\\\', '"': '\\"', "'": "\\'", '\n': '\\n', '\r': '\\r', '\t': '\\t' };

const rustEscaped = (text: string, quote: string): string =>
	text.replace(/[\\"'\p{Cc}\u{80}-\u{10FFFF}]/gu, (c) => ((c === '"' || c === "'") && c !== quote ? c : (RUST_ESCAPES[c] ?? `\\u{${c.codePointAt(0)!.toString(16)}}`)));

export const rustStringLiteral = (text: string): string => `"${rustEscaped(text, '"')}"`;

export const rustCharLiteral = (char: string): string => `'${rustEscaped(char, "'")}'`;
