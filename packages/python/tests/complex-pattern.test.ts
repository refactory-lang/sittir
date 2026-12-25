import { describe, expect, it } from 'vitest';
import python from '../src/index.ts';
import { createEngine } from '@sittir/common';

const py = await createEngine(python);

type Leaf = { $text(): string };
type ComplexPattern = {
	$type: number;
	negative(): true | undefined;
	real(): Leaf;
	operator(): number;
	imaginary(): { content(): string; marker(): string };
	$render(): string;
};

function readComplexPattern(pattern: string): ComplexPattern {
	const module = py.parse(`match x:\n    case ${pattern}:\n        pass\n`) as unknown as {
		statements(): readonly {
			body(): readonly {
				pattern(): { content(): { content(): ComplexPattern } };
			}[];
		}[];
	};
	return module.statements()[0]!.body()[0]!.pattern().content().content();
}

describe('complex_pattern names its parts', () => {
	it('reads 1+2j as real 1, imaginary 2j, not negative', () => {
		const node = readComplexPattern('1+2j');
		expect(node.$type).toBe(py.kinds.ComplexPattern);
		expect(node.negative()).toBe(false);
		expect(node.real().$text()).toBe('1');
		expect(node.operator()).toBe(py.kinds.Plus);
		expect(node.imaginary().content()).toBe('2');
		expect(node.imaginary().marker()).toBe('j');
		expect(node.$render()).toBe('1+2j');
	});

	it('reads -1-2j as negative, real 1, imaginary 2j', () => {
		const node = readComplexPattern('-1-2j');
		expect(node.negative()).toBe(true);
		expect(node.real().$text()).toBe('1');
		expect(node.operator()).toBe(py.kinds.Dash);
		expect(node.imaginary().content()).toBe('2');
		expect(node.imaginary().marker()).toBe('j');
		expect(node.$render()).toBe('-1-2j');
	});
});
