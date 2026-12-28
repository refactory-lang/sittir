import { sideRead } from '../../src/sides.ts';
import { currentHandle, renderText } from '../../src/utils.ts';

/** A node written the way the emitters write one: the data and its members in one literal, bound to the engine in scope. */
export function withMembers<T extends object>(data: T): T & Record<string, any> {
	const handle = currentHandle();
	const node: Record<string, any> = {
		...data,
		$render: () => renderText(handle, node),
		$trivia: {
			leading: () => sideRead(node, handle, 'leading'),
			trailing: () => sideRead(node, handle, 'trailing'),
			inner: () => sideRead(node, handle, 'inner')
		},
		$engine: handle && (() => handle.current)
	};
	return node as T & Record<string, any>;
}
