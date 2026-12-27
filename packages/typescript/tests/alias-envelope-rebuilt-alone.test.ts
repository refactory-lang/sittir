// A flat alias display is one node with its storage's slots, and rebuilt
// around them it keeps its bytes.
import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import typescript from '../src/index.ts';

const ts = await createEngine(typescript);

describe('a flat alias display rebuilt around its read slots, rendered alone', () => {
	it('an interface body on its own line, given a member more, renders in the options\' layout where it stood', () => {
		const declaration = ts.parse('interface I\n{ x(): number }\n').statements()[0];
		if (declaration === undefined || !ts.is.interfaceDeclaration(declaration)) throw new Error('expected an interface');
		const body = declaration.body();
		const members = body.members();
		if (members === undefined) throw new Error('expected members');
		expect(ts.render(body.$with.members(members)).toString()).toBe('{ x(): number }');
		const laidAnew = body.$with.members(...members, ts.build.propertySignature({ name: 'y' }));
		expect(ts.render(laidAnew).toString()).toBe('{\n  x(): number;\n  y\n}');
		expect(ts.render(declaration.$with.body(laidAnew)).toString()).toBe('interface I\n{\n  x(): number;\n  y\n}');
	});
});
