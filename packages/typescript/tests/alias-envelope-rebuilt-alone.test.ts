// A flat alias display is one node with its storage's slots, and rebuilt
// around them it keeps its bytes.
import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import typescript from '../src/index.ts';

const ts = await createEngine(typescript);

describe('a flat alias display rebuilt around its read slots, rendered alone', () => {
	it('an interface body on its own line, given a member more, renders in the options\' layout where it stood', () => {
		const declaration = ts.parse('interface I\n{ x(): number }\n').statements()[0];
		if (declaration === undefined || !ts.is.interfaceDeclaration(declaration)) throw new Error('expected an interface');
		const members = declaration.body();
		expect(ts.render(declaration.$with.body(members)).toString()).toBe('interface I\n{ x(): number }');
		const laidAnew = declaration.$with.body(...members, ts.build.propertySignature({ name: 'y' }));
		expect(ts.render(laidAnew).toString()).toBe('interface I\n{\n  x(): number;\n  y\n}');
	});
});
