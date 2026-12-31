import { can_lower } from './data-map.ts';

// A bounded witness for one projected plain-data property. Limit this to the selected
// literal. Its surrounding call has a separate open build-compatibility question.
export function asMap(node, { plain, ordered }) {
  const warn = (route, reason) => ({ warning: { route, reason } });
  if (node?.$path !== 'expression.collection.object' || node.properties?.length !== 1 ||
      Object.keys(node).some(k => !['$path', 'properties'].includes(k))) {
    return warn('properties', 'Expected one object property');
  }
  const [field] = node.properties;
  if (field?.$path !== 'element.pair' || typeof field.key !== 'string' ||
      !/^[a-zA-Z_][a-zA-Z_0-9]*$/.test(field.key) || typeof field.value !== 'string' ||
      Object.keys(field).some(k => !['$path', 'key', 'value'].includes(k))) {
    return warn('properties[0]', 'Requires a simple key and an identifier value');
  }
  const special = field.key === '__proto__';
  if (!can_lower(plain, ordered, special)) {
    return special ? warn('properties[0].key', 'Prototype key') : warn('properties', 'Plain data and ordered map required');
  }
  const key = { $path: 'literal.string', elements: [{ $path: 'literal.string.text', $value: field.key }] };
  return {
    value: { $path: 'expression.collection.map', elements: [{ ...field, key }] },
    routes: [['properties', 'elements'], ['properties[0].key', 'elements[0].key'], ['properties[0].value', 'elements[0].value']]
  };
}
