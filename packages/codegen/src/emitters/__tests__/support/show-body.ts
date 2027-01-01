import type { Body } from '@semmetree/model/render-body';

export function showBody(body: Body): string {
	let out = '';
	for (const node of body) {
		switch (node.kind) {
			case 'text':
				out += node.text;
				break;
			case 'indent':
				out += '⟨indent⟩';
				break;
			case 'dedent':
				out += '⟨dedent⟩';
				break;
			case 'tokenSeam':
				out += `⟨tokenSeam ${JSON.stringify(node.text)}${node.lexeme === true ? ' lexeme' : ''}⟩`;
				break;
			case 'wordSeam':
				out += '⟨wordSeam⟩';
				break;
			case 'slot':
				out += `⟨${node.name}⟩`;
				break;
			case 'space':
				out += ' ';
				break;
			case 'adjacent':
				out += '⟨adjacent⟩';
				break;
			case 'seam':
				out += `⟨seam ${node.field}⟩`;
				break;
			case 'repeat':
				out += `⟨repeat ${node.test}⟩${showBody(node.body)}⟨end⟩`;
				break;
			case 'if':
				node.arms.forEach((arm, i) => {
					const test = arm.kinds === undefined ? [arm.test, ...(arm.or ?? [])].join('||') : `${arm.test}:${arm.kinds.join('|')}`;
					out += `⟨${i === 0 ? 'if' : 'elif'} ${test}⟩${showBody(arm.body)}`;
				});
				if (node.fallback !== undefined) out += `⟨else⟩${showBody(node.fallback)}`;
				out += '⟨end⟩';
				break;
		}
	}
	return out;
}
