import { describe, expect, it } from 'vitest';
import typescript from '../src/index.ts';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';

const ts = await sharedEngine(() => createEngine(typescript));

describe("an exported declaration's route", () => {
	const content = { name: 'C', body: [] };

	it('builds through the form what the plain call builds', () => {
		const declaration = ts.build.classDeclaration(content);
		const routed = ts.build.exportedDeclaration.plain({ declaration });
		const plain = ts.build.exportedDeclaration({ declaration });
		expect([routed.$type, routed.$render()]).toEqual([plain.$type, plain.$render()]);
		expect(routed.$render()).toBe('export class C {}');
	});
});
