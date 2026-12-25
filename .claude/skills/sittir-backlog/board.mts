/**
 * Reads and changes sittir's backlog board, a GitHub project.
 *
 * Usage: node .claude/skills/sittir-backlog/board.mts <command> …
 *
 *   list [column]            every entry in the board's order, or one column's
 *   mine <owner>             an owner's entries, column by column
 *   show <entry>             one entry with its text
 *   add (--issue N | --pr N | --title T --body B) --status C --owner O [--waits W] [--spec URL] [--top | --after <entry>]
 *   set <entry> [--status C] [--owner O] [--waits W] [--spec URL] [--title T] [--body B]
 *   move <entry> (--top | --after <entry>)
 *
 * An entry is named by its issue or PR number, or by a part of its title that
 * no other entry has. `--waits ''` and `--spec ''` empty the field.
 */
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';

const ORGANIZATION = 'refactory-lang';
const REPOSITORY = 'sittir';
const PROJECT = 2;
const FIELDS = { status: 'Status', owner: 'Owner', waits: 'Waits for', spec: 'Spec or plan' } as const;
const COLUMNS_OF_AN_OWNER = ['In progress', 'Next', 'Waiting', 'Needs you', 'Later'];

type FieldKey = keyof typeof FIELDS;
interface Field {
	readonly id: string;
	readonly name: string;
	readonly options?: readonly { readonly id: string; readonly name: string }[];
}
interface Entry {
	readonly id: string;
	readonly number?: number;
	readonly title: string;
	readonly state?: string;
	readonly url?: string;
	readonly body?: string;
	readonly draft?: string;
	readonly values: Partial<Record<FieldKey, string>>;
}

function fail(message: string): never {
	console.error(message);
	process.exit(1);
}

function graphql<T>(query: string, variables: Record<string, unknown> = {}): T {
	const { GITHUB_TOKEN: _token, ...env } = process.env;
	let answer: string;
	try {
		answer = execFileSync('gh', ['api', 'graphql', '--input', '-'], { input: JSON.stringify({ query, variables }), encoding: 'utf8', env, stdio: ['pipe', 'pipe', 'pipe'], maxBuffer: 1 << 26 });
	} catch (error) {
		const { stdout = '', stderr = '' } = error as { stdout?: string; stderr?: string };
		fail(`GitHub refused the request: ${stderr.trim() || stdout.slice(0, 600)}\nThe board needs a gh login with the \`project\` scope (gh auth status).`);
	}
	return (JSON.parse(answer) as { data: T }).data;
}

function project(): { id: string; fields: Field[] } {
	const { organization } = graphql<{ organization: { projectV2: { id: string; fields: { nodes: Field[] } } } }>(
		`query($org:String!,$number:Int!){ organization(login:$org){ projectV2(number:$number){ id
			fields(first:50){ nodes{ ... on ProjectV2Field{ id name } ... on ProjectV2SingleSelectField{ id name options{ id name } } } } } } }`,
		{ org: ORGANIZATION, number: PROJECT }
	);
	return { id: organization.projectV2.id, fields: organization.projectV2.fields.nodes };
}

interface RawItem {
	readonly id: string;
	readonly fieldValues: { readonly nodes: readonly { readonly name?: string; readonly text?: string; readonly field?: { readonly name?: string } }[] };
	readonly content: { readonly id?: string; readonly number?: number; readonly title: string; readonly state?: string; readonly url?: string; readonly body?: string } | null;
}

interface Page {
	readonly pageInfo: { readonly hasNextPage: boolean; readonly endCursor: string };
	readonly nodes: readonly RawItem[];
}

const pageAfter = (after: string | null): Page =>
	graphql<{ organization: { projectV2: { items: Page } } }>(
		`query($org:String!,$number:Int!,$after:String){ organization(login:$org){ projectV2(number:$number){ items(first:100,after:$after){ pageInfo{ hasNextPage endCursor }
			nodes{ id
				fieldValues(first:20){ nodes{ ... on ProjectV2ItemFieldSingleSelectValue{ name field{ ... on ProjectV2SingleSelectField{ name } } } ... on ProjectV2ItemFieldTextValue{ text field{ ... on ProjectV2Field{ name } } } } }
				content{ ... on Issue{ number title state url } ... on PullRequest{ number title state url } ... on DraftIssue{ id title body } } } } } } }`,
		{ org: ORGANIZATION, number: PROJECT, after }
	).organization.projectV2.items;

function entries(): Entry[] {
	const found: Entry[] = [];
	for (let after: string | null = null; ; ) {
		const page: Page = pageAfter(after);
		for (const { id, content, fieldValues } of page.nodes) {
			if (content === null) continue;
			const values: Partial<Record<FieldKey, string>> = {};
			for (const key of Object.keys(FIELDS) as FieldKey[]) {
				const value = fieldValues.nodes.find((node) => node.field?.name === FIELDS[key]);
				if (value !== undefined) values[key] = value.name ?? value.text;
			}
			found.push({ id, number: content.number, title: content.title, state: content.state, url: content.url, body: content.body, draft: content.id, values });
		}
		if (!page.pageInfo.hasNextPage) return found;
		after = page.pageInfo.endCursor;
	}
}

function entryNamed(name: string | undefined, all: readonly Entry[]): Entry {
	if (name === undefined || name === '') fail('Which entry? Give its issue or PR number, or a part of its title.');
	const number = /^#?(\d+)$/.exec(name)?.[1];
	const hits = number === undefined ? all.filter((entry) => entry.title.toLowerCase().includes(name.toLowerCase())) : all.filter((entry) => entry.number === Number(number));
	if (hits.length === 1) return hits[0]!;
	fail(hits.length === 0 ? `No entry is named '${name}'.` : `'${name}' names ${hits.length} entries:\n${hits.map((entry) => `  ${label(entry)}`).join('\n')}`);
}

const label = (entry: Entry): string => `${entry.number === undefined ? 'note' : `#${entry.number}`}  ${entry.title}`;

function line(entry: Entry, withOwner: boolean): string {
	const { owner = 'no owner', waits } = entry.values;
	const closed = entry.state !== undefined && entry.state !== 'OPEN' ? ` [${entry.state.toLowerCase()}]` : '';
	return `${withOwner ? `${owner.padEnd(11)} ` : ''}${label(entry)}${closed}${waits ? `\n${' '.repeat(withOwner ? 20 : 8)}waits for ${waits}` : ''}`;
}

function print(all: readonly Entry[], columns: readonly string[], withOwner: boolean): void {
	for (const column of columns) {
		const held = all.filter((entry) => (entry.values.status ?? 'No column') === column);
		if (held.length > 0) console.log(`${column} (${held.length})\n${held.map((entry) => `  ${line(entry, withOwner)}`).join('\n')}\n`);
	}
}

function oneOf(field: Field, value: string): string {
	const option = field.options!.find(({ name }) => name.toLowerCase() === value.toLowerCase());
	return option?.id ?? fail(`${field.name} is one of: ${field.options!.map(({ name }) => name).join(', ')}. Got '${value}'.`);
}

function write(board: { id: string; fields: Field[] }, item: string, values: Partial<Record<FieldKey, string>>): void {
	const given = (Object.keys(FIELDS) as FieldKey[]).filter((key) => values[key] !== undefined);
	const planned = given.map((key) => {
		const field = board.fields.find(({ name }) => name === FIELDS[key]) ?? fail(`The board has no field '${FIELDS[key]}'.`);
		const value = values[key]!;
		return { key, fieldId: field.id, value: value === '' ? undefined : field.options === undefined ? { text: value } : { singleSelectOptionId: oneOf(field, value) } };
	});
	for (const { fieldId, value } of planned) {
		const input = { projectId: board.id, itemId: item, fieldId };
		if (value === undefined) graphql(`mutation($input:ClearProjectV2ItemFieldValueInput!){ clearProjectV2ItemFieldValue(input:$input){ clientMutationId } }`, { input });
		else graphql(`mutation($input:UpdateProjectV2ItemFieldValueInput!){ updateProjectV2ItemFieldValue(input:$input){ clientMutationId } }`, { input: { ...input, value } });
	}
}

function place(board: { id: string }, item: string, after: string | undefined): void {
	graphql(`mutation($input:UpdateProjectV2ItemPositionInput!){ updateProjectV2ItemPosition(input:$input){ clientMutationId } }`, { input: { projectId: board.id, itemId: item, ...(after === undefined ? {} : { afterId: after }) } });
}

const { positionals, values: options } = parseArgs({
	allowPositionals: true,
	options: {
		issue: { type: 'string' },
		pr: { type: 'string' },
		title: { type: 'string' },
		body: { type: 'string' },
		status: { type: 'string' },
		owner: { type: 'string' },
		waits: { type: 'string' },
		spec: { type: 'string' },
		top: { type: 'boolean' },
		after: { type: 'string' }
	}
});
const [command, name] = positionals;
const fieldValues = { status: options.status, owner: options.owner, waits: options.waits, spec: options.spec };

switch (command) {
	case 'list': {
		const columns = project().fields.find((field) => field.name === FIELDS.status)!.options!.map((option) => option.name);
		if (name !== undefined && !columns.some((column) => column.toLowerCase() === name.toLowerCase())) fail(`The columns are: ${columns.join(', ')}.`);
		print(entries(), name === undefined ? [...columns, 'No column'] : columns.filter((column) => column.toLowerCase() === name.toLowerCase()), true);
		break;
	}
	case 'mine': {
		if (name === undefined) fail('Whose? For example: mine design');
		print(entries().filter((entry) => entry.values.owner === name), COLUMNS_OF_AN_OWNER, false);
		break;
	}
	case 'show': {
		const entry = entryNamed(name, entries());
		console.log([label(entry), ...(Object.keys(FIELDS) as FieldKey[]).flatMap((key) => (entry.values[key] ? [`${FIELDS[key]}: ${entry.values[key]}`] : [])), ...(entry.url ? [entry.url] : []), ...(entry.body ? ['', entry.body] : [])].join('\n'));
		break;
	}
	case 'add': {
		const number = options.issue ?? options.pr;
		if ((number === undefined) === (options.title === undefined)) fail('Add an issue (--issue N), a pull request (--pr N) or a note (--title T --body B).');
		if (options.status === undefined || options.owner === undefined) fail('A new entry needs --status and --owner.');
		if (number === undefined && !options.body) fail('A note needs --body: one or two sentences, and a link to its spec or plan.');
		const board = project();
		const all = entries();
		if (all.some((entry) => (number === undefined ? entry.title === options.title : entry.number === Number(number)))) fail('The board has this entry already; change it with `set`.');
		const after = options.after === undefined ? undefined : entryNamed(options.after, all).id;
		let item: string;
		if (number === undefined)
			item = graphql<{ addProjectV2DraftIssue: { projectItem: { id: string } } }>(`mutation($input:AddProjectV2DraftIssueInput!){ addProjectV2DraftIssue(input:$input){ projectItem{ id } } }`, { input: { projectId: board.id, title: options.title, body: options.body } }).addProjectV2DraftIssue.projectItem.id;
		else {
			const found = graphql<{ repository: { issueOrPullRequest: { id: string } | null } }>(`query($org:String!,$repository:String!,$number:Int!){ repository(owner:$org,name:$repository){ issueOrPullRequest(number:$number){ ... on Issue{ id } ... on PullRequest{ id } } } }`, { org: ORGANIZATION, repository: REPOSITORY, number: Number(number) }).repository.issueOrPullRequest;
			item = graphql<{ addProjectV2ItemById: { item: { id: string } } }>(`mutation($input:AddProjectV2ItemByIdInput!){ addProjectV2ItemById(input:$input){ item{ id } } }`, { input: { projectId: board.id, contentId: found!.id } }).addProjectV2ItemById.item.id;
		}
		write(board, item, fieldValues);
		if (options.top === true || after !== undefined) place(board, item, after);
		console.log(`Added ${number === undefined ? options.title : `#${number}`}.`);
		break;
	}
	case 'set': {
		const entry = entryNamed(name, entries());
		if ((options.title ?? options.body) !== undefined && entry.number !== undefined) fail('That entry is an issue or a pull request: change its text on GitHub.');
		write(project(), entry.id, fieldValues);
		if ((options.title ?? options.body) !== undefined)
			graphql(`mutation($input:UpdateProjectV2DraftIssueInput!){ updateProjectV2DraftIssue(input:$input){ clientMutationId } }`, { input: { draftIssueId: entry.draft, ...(options.title === undefined ? {} : { title: options.title }), ...(options.body === undefined ? {} : { body: options.body }) } });
		console.log(`Changed ${label(entry)}.`);
		break;
	}
	case 'move': {
		const all = entries();
		const entry = entryNamed(name, all);
		if ((options.top === true) === (options.after !== undefined)) fail('Where to? --top, or --after <entry>.');
		place(project(), entry.id, options.after === undefined ? undefined : entryNamed(options.after, all).id);
		console.log(`Moved ${label(entry)}.`);
		break;
	}
	default:
		fail('Commands: list [column], mine <owner>, show <entry>, add …, set <entry> …, move <entry> …. The head of this file says what each takes.');
}
