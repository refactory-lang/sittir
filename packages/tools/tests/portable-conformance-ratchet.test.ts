import { describe, expect, it } from 'vitest';
import { formatConformance, portableConformance } from '../src/portable/conformance.ts';

const CEILING = { rust: 3, python: 4, typescript: 10 } as const;

describe('portable conformance ratchet', () => {
	for (const [grammar, ceiling] of Object.entries(CEILING)) {
		it(`${grammar}: ${ceiling} conformance errors under tsrs, none unclassified, none outside the module and none in its type tests`, async () => {
			const report = await portableConformance(grammar);
			if (report === undefined) throw new Error(`${grammar} emitted no typed module`);
			const shown = formatConformance(report);
			const count = (name: string): number | undefined => report.causes.find((cause) => cause.name === name)?.count;
			expect(count('unclassified'), shown).toBe(0);
			expect(count('outside'), shown).toBe(0);
			expect(report.typeTests.filter((test) => test.errors > 0), shown).toEqual([]);
			expect(report.total, report.total < ceiling ? `${grammar} fell to ${report.total}: lower its ceiling\n${shown}` : `${grammar} rose above its ceiling\n${shown}`).toBe(ceiling);
		}, 150_000);
	}
});
