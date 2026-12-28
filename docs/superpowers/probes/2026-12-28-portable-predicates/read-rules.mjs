// Executable examples for the audit, not a runtime API.
// Each rule expands to a portable predicate. These helpers only construct data.
import assert from 'node:assert/strict';

const exact = path => ({ op: 'exact', path });
const under = path => ({ op: 'under', path });
const all = (...of) => ({ op: 'all', of });
const any = (...of) => ({ op: 'any', of });
const some = (slot, of) => ({ op: 'some', slot, of });
const count = (slot, value) => ({ op: 'count', slot, value });
const scalar = value => ({ op: 'scalar', value });

// Inputs are role-checked by the caller. A string in an arbitrary slot
// does not establish that it stands for an identifier.
const identifier = value => all(exact('identifier'), scalar(value));
const terminal = (value, extensions = []) => any(
  identifier(value),
  all(under('identifier.qualified'), some('name', identifier(value))),
  all(under('expression.member'), some('property', identifier(value))),
  ...extensions.map(rule => rule(value))
);
const namedCall = (value, { forms = [], extensions = [] } = {}) => all(
  any(exact('expression.call'), exact('expression.call.member'), ...forms.map(exact)),
  some('callee', terminal(value, extensions))
);
const parameterName = value => any(
  identifier(value),
  all(under('declaration.parameter'), some('name', identifier(value)))
);

// Feature contributions compose by explicit roles. Grouped names are a proposal.
const genericMember = value => all(
  under('expression.member'),
  some('property', all(exact('type.expression.instantiation'), some('type', identifier(value))))
);
const groupedName = value => all(under('declaration.parameter'), some('names', identifier(value)));
const namedParameterOfType = (name, type, grouped = false) => some('parameters', all(
  grouped ? any(parameterName(name), groupedName(name)) : parameterName(name),
  some('type', identifier(type))
));
const genericUse = (name, arity) => all(
  exact('type.expression.instantiation'),
  some('type', terminal(name)),
  count('typeArguments', arity)
);

// Tiny test interpreter for the illustrative predicate trees above.
// Fixtures retain explicit tags where a compact scalar would need role evidence.
function holds(p, node) {
  const path = node?.$path;
  const slot = node?.[p.slot];
  switch (p.op) {
    case 'exact': return path === p.path;
    case 'under': return path === p.path || Boolean(path?.startsWith(p.path + '.'));
    case 'all': return p.of.every(q => holds(q, node));
    case 'any': return p.of.some(q => holds(q, node));
    case 'scalar': return node?.$value === p.value;
    case 'some': return slot != null && (Array.isArray(slot) ? slot : [slot]).some(v => holds(p.of, v));
    case 'count': return Array.isArray(slot) && slot.length === p.value;
    default: throw new Error(p.op);
  }
}

const id = $value => ({ $path: 'identifier', $value });
const qualified = (name, qualifier) => ({ $path: 'identifier.qualified', name: id(name), qualifier });
const call = (callee, $path = 'expression.call') => ({ $path, callee });
const member = property => ({ $path: 'expression.member', object: id('obj'), property });
const parameter = fields => ({ $path: 'declaration.parameter', ...fields });
const instance = { $path: 'type.expression.instantiation', type: id('Box') };
const f = namedCall('f');
const pair = namedParameterOfType('x', 'T', true);
const group = { parameters: [parameter({ names: [id('x'), id('y')], type: id('T') })] };
const generic = call(member({ ...instance, type: id('f'), typeArguments: [id('T')] }), 'expression.call.member');
const cases = [
  ['generic member enabled', namedCall('f', { extensions: [genericMember] }), generic, true],
  ['generic member disabled', f, generic, false],
  ['no arbitrary string fallback', f, call('f'), false],
  ['an unrelated string literal', f, call({ $path: 'literal.string', $value: 'f' }), false],
  ['preserve full name distinction', identifier('f'), qualified('f', id('p')), false],
  ['direct', f, call(id('f')), true],
  ['qualified base callee', f, call(qualified('f', id('a'))), true],
  ['refined call disabled', f, call(qualified('f', id('a')), 'expression.call.qualified'), false],
  ['refined call enabled', namedCall('f', { forms: ['expression.call.qualified'] }),
    call(qualified('f', id('a')), 'expression.call.qualified'), true],
  ['member', f, call(member(id('f')), 'expression.call.member'), true],
  ['selector only', namedCall('obj'), call(member(id('g')), 'expression.call.member'), false],
  ['no qualifier required for final name', terminal('f'), qualified('f'), true],
  ['qualifier is not final', terminal('f'), qualified('g', id('f')), false],
  ['numeric property', namedCall('0'), call(member({ $path: 'literal.number.integer', $value: 0 })), false],
  ['computed', f, call({ $path: 'expression.subscript', index: id('f') }), false],
  ['chained call', f, call(call(id('f'))), false],
  ['constructor', f, call(id('f'), 'expression.call.construct'), false],
  ['macro', f, call(id('f'), 'expression.call.macro'), false],
  ['bare parameter', some('parameters', parameterName('x')), { parameters: [id('x')] }, true],
  ['bare parameter has no type', pair, { parameters: [id('x')] }, false],
  ['single', pair, { parameters: [parameter({ name: id('x'), type: id('T') })] }, true],
  ['group enabled', pair, group, true],
  ['group disabled', namedParameterOfType('x', 'T'), group, false],
  ['crossed', pair, { parameters: [parameter({ name: id('x'), type: id('U') }), parameter({ name: id('y'), type: id('T') })] }, false],
  ['unnamed', pair, { parameters: [parameter({ type: id('T') })] }, false],
  ['generic', genericUse('Box', 1), { ...instance, typeArguments: [id('T')] }, true],
  ['empty', genericUse('Box', 0), { ...instance, typeArguments: [] }, true],
  ['absent', genericUse('Box', 0), instance, false],
  ['nullable', genericUse('Box', 0), { ...instance, $path: 'type.expression.instantiation.nullable' }, false]
];
for (const [label, plan, input, expected] of cases) assert.equal(holds(plan, input), expected, label);
console.log(cases.length, 'portable predicate examples passed');
