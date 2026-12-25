import { format } from 'oxfmt';
import { OXFMT_EFFECTIVE_CONFIG } from './oxfmt-config.ts';

export async function formatSource(path: string, content: string): Promise<string> {
	if (!path.endsWith('.ts')) return content;
	const { code, errors } = await format(path, content, OXFMT_EFFECTIVE_CONFIG);
	if (errors.length > 0) throw new Error(`oxfmt can't format ${path}: ${errors.map(({ message }) => message).join('; ')}`);
	return code;
}
