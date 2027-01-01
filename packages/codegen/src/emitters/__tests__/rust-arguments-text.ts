import { rustStringLiteral } from '../../util/string-literal.ts';
import type { RustArgumentInput } from '../inputs/render-module.ts';

export const argumentsText = (args: readonly RustArgumentInput[]): string => args.map(argumentText).join(', ');

function argumentText(arg: RustArgumentInput): string {
	switch (arg.tag) {
		case 'path':
			return `${arg.absolute === true ? '::' : ''}${arg.segments.join('::')}`;
		case 'number':
			return String(arg.value);
		case 'text':
			return rustStringLiteral(arg.text);
		case 'kindIds':
			return `&[${arg.ids.map((id) => `::semmetree_core::types::KindId(${id})`).join(', ')}]`;
		case 'list':
			return `[${argumentsText(arg.items)}]`;
		case 'tuple':
			return `(${argumentsText(arg.items)})`;
		case 'either':
			return arg.items.map(argumentText).join(' | ');
		case 'call':
			return `${arg.name}(${argumentsText(arg.args)})`;
		case 'named':
			return `${arg.name} = ${argumentText(arg.value)}`;
	}
}
