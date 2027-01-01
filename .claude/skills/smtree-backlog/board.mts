/**
 * Reads and changes semmetree's backlog board, a GitHub project.
 *
 * Usage: node .claude/skills/smtree-backlog/board.mts <command> …
 *
 *   list [column]            every entry in the board's order, or one column's
 *   mine <owner>             an owner's entries, column by column
 *   show <entry>             one entry with its text
 *   query [--status C] [--owner O] [--text T] [--epic E] [--plan P] [--before YYYY-MM-DD] [--oldest] [--format text|markdown|json]
 *                            the open entries that match, each with its age, owner, and the links to its
 *                            issue or PR, its epic, its spec or plan, the PR that closes it, and what it names
 *                            a note counts from the date of its spec or plan
 *   overview [--format text|markdown]
 *                            how much is open, by the month it was opened in, by owner, and by epic
 *   add (--issue N | --pr N | --title T --body B) --status C --owner O [--waits W] [--spec URL] [--epic E | --as-epic] [--top | --after <entry>]
 *   set <entry> [--status C] [--owner O] [--waits W] [--spec URL] [--epic E | --as-epic] [--title T] [--body B]
 *   move <entry> (--top | --after <entry>)
 *
 * An entry is named by its issue or PR number, or by a part of its title that
 * no other entry has. `--waits ''` and `--spec ''` empty the field, and
 * `--epic ''` takes the entry out of its epic.
 *
 * An epic is an issue with the label `epic`, and its pieces are its sub-issues.
 * Only an issue can be one, so a note becomes an issue when it joins an epic or
 * is made one. A pull request belongs to the epic whose text links the spec or
 * plan the pull request carries.
 */
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';

const ORGANIZATION = 'refactory-lang';
const REPOSITORY = 'semmetree';
const PROJECT = 2;
const EPIC = 'epic';
const PULL_REQUEST_HAS_NO_EPIC = "A pull request can't be a sub-issue. It belongs to the epic whose text links its spec or plan: set its --spec.";
const FIELDS = { status: 'Status', owner: 'Owner', waits: 'Waits for', spec: 'Spec or plan' } as const;
const COLUMNS_OF_AN_OWNER = ['In progress', 'Next', 'Waiting', 'Needs you', 'Later', 'No plan'];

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
	readonly issue?: string;
	readonly epic: boolean;
	readonly documents: readonly string[];
	readonly parent?: number;
	readonly opened: string;
	readonly closedBy: readonly string[];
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
	readonly content: { readonly id?: string; readonly number?: number; readonly title: string; readonly state?: string; readonly url?: string; readonly body?: string; readonly createdAt: string; readonly parent?: { readonly number: number } | null; readonly closedByPullRequestsReferences?: { readonly nodes: readonly { readonly url: string }[] } } | null;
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
				content{ ... on Issue{ id number title state url createdAt parent{ number } closedByPullRequestsReferences(first:10){ nodes{ url } } } ... on PullRequest{ number title state url createdAt } ... on DraftIssue{ id title body createdAt } } } } } } }`,
		{ org: ORGANIZATION, number: PROJECT, after }
	).organization.projectV2.items;

const documentsIn = (text: string): string[] => [...text.matchAll(/\/docs\/([\w./-]+)\.md/g)].map(([, path]) => path!);

function textsOfEpics(): ReadonlyMap<number, string> {
	const { repository } = graphql<{ repository: { issues: { nodes: { number: number; body: string }[] } } }>(`query($org:String!,$repository:String!,$labels:[String!]){ repository(owner:$org,name:$repository){ issues(first:100,states:OPEN,labels:$labels){ nodes{ number body } } } }`, { org: ORGANIZATION, repository: REPOSITORY, labels: [EPIC] });
	return new Map(repository.issues.nodes.map(({ number, body }) => [number, body]));
}

function entries(): Entry[] {
	const found: Entry[] = [];
	const epics = textsOfEpics();
	for (let after: string | null = null; ; ) {
		const page: Page = pageAfter(after);
		for (const { id, content, fieldValues } of page.nodes) {
			if (content === null) continue;
			const values: Partial<Record<FieldKey, string>> = {};
			for (const key of Object.keys(FIELDS) as FieldKey[]) {
				const value = fieldValues.nodes.find((node) => node.field?.name === FIELDS[key]);
				if (value !== undefined) values[key] = value.name ?? value.text;
			}
			found.push({ id, number: content.number, title: content.title, state: content.state, url: content.url, body: content.body, ...(content.number === undefined ? { draft: content.id } : { issue: content.id }), epic: content.number !== undefined && epics.has(content.number), documents: documentsIn(`${values.spec ?? ''} ${epics.get(content.number ?? 0) ?? ''}`), parent: content.parent?.number, opened: (content.number === undefined ? /\/(\d{4}-\d{2}-\d{2})-[^/]*$/.exec(values.spec ?? '')?.[1] : undefined) ?? content.createdAt.slice(0, 10), closedBy: content.closedByPullRequestsReferences?.nodes.map((pull) => pull.url) ?? [], values });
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

const today = (): number => Date.parse(new Date().toISOString().slice(0, 10));
const ageInDays = (entry: Entry): number => (today() - Date.parse(entry.opened)) / 86_400_000;
const isOpen = (entry: Entry): boolean => entry.values.status !== 'Done';

function namedIn(entry: Entry): string[] {
	const text = `${entry.values.waits ?? ''}\n${entry.body ?? ''}`;
	const named = [...text.matchAll(/(?:\b(?:issues?|PRs?|pull)[\s/]+|#)(\d{2,})((?:(?:,| and|, and) \d{2,})*)/gi)].flatMap(([, first, rest]) => [first!, ...(rest!.match(/\d+/g) ?? [])]);
	return [...new Set(named.map(Number))].filter((number) => number !== entry.number).map((number) => `https://github.com/${ORGANIZATION}/${REPOSITORY}/issues/${number}`);
}

const epicOf = (entry: Entry, all: readonly Entry[]): Entry | undefined => all.find((other) => other.epic && other !== entry && (entry.parent === undefined ? entry.documents.some((document) => other.documents.includes(document)) : other.number === entry.parent));

function linksOf(entry: Entry, all: readonly Entry[]): [string, string][] {
	const own: [string, string][] = entry.url === undefined ? [] : [[entry.url.includes('/pull/') ? 'PR' : 'issue', entry.url]];
	const parent = epicOf(entry, all);
	const epic: [string, string][] = entry.epic || parent === undefined ? [] : [['epic', parent.url!]];
	const document: [string, string][] = entry.values.spec === undefined ? [] : [[/\/specs\//.test(entry.values.spec) ? 'spec' : /\/plans\//.test(entry.values.spec) ? 'plan' : 'document', entry.values.spec]];
	const closing = entry.closedBy.map((url): [string, string] => ['PR', url]);
	return [...own, ...epic, ...document, ...closing, ...namedIn(entry).filter((url) => !entry.closedBy.some((pull) => pull.endsWith(`/${url.split('/').at(-1)}`))).map((url): [string, string] => ['names', url])];
}

const cell = (text: string): string => text.replaceAll('|', '\\|').replaceAll('\n', ' ');
const linkText = ([kind, url]: [string, string]): string => (kind === 'spec' || kind === 'plan' || kind === 'document' ? kind : `${kind === 'names' ? '' : `${kind} `}${url.split('/').at(-1)}`);

function printTable(head: readonly string[], rows: readonly (readonly (string | number)[])[], markdown: boolean): void {
	const texts = [head, ...rows].map((row) => row.map(String));
	if (markdown) {
		console.log(texts.map((row) => `| ${row.map(cell).join(' | ')} |`).toSpliced(1, 0, `|${'---|'.repeat(head.length)}`).join('\n') + '\n');
		return;
	}
	const widths = head.map((_, column) => Math.max(...texts.map((row) => row[column]!.length)));
	console.log(texts.map((row) => row.map((text, column) => text.padEnd(widths[column]!)).join('  ').trimEnd()).join('\n') + '\n');
}

function printQuery(found: readonly Entry[], all: readonly Entry[], format: string): void {
	if (format === 'json') {
		console.log(JSON.stringify(found.map((entry) => ({ title: entry.title, status: entry.values.status, owner: entry.values.owner, opened: entry.opened, days: ageInDays(entry), waitsFor: entry.values.waits, links: linksOf(entry, all).map(([kind, url]) => ({ kind, url })) })), null, 2));
		return;
	}
	if (format === 'markdown')
		printTable(['Opened', 'Column', 'Owner', 'What', 'Links', 'Waits for'], found.map((entry) => [entry.opened, entry.values.status ?? '', entry.values.owner ?? '', entry.title, linksOf(entry, all).map((link) => `[${linkText(link)}](${link[1]})`).join(', '), entry.values.waits ?? '']), true);
	else for (const entry of found) console.log([`${entry.opened} (${ageInDays(entry)} days)  ${entry.values.status}  ${entry.values.owner}  ${entry.title}`, ...linksOf(entry, all).map(([kind, url]) => `    ${kind.padEnd(9)} ${url}`), ...(entry.values.waits ? [`    waits for ${entry.values.waits}`] : [])].join('\n'));
	if (format === 'text') console.log(`\n${found.length} entries`);
}

function printOverview(all: readonly Entry[], columns: readonly string[], markdown: boolean): void {
	const open = all.filter((entry) => !entry.epic);
	const numbers = (held: readonly Entry[]): (string | number)[] => [...columns.map((column) => held.filter((entry) => entry.values.status === column).length || ''), held.length];
	const count = (first: string, groupOf: (entry: Entry) => string, order: (a: [string, Entry[]], b: [string, Entry[]]) => number): void => {
		const groups = [...Map.groupBy(open, groupOf)].toSorted(order);
		printTable([first, ...columns, 'Open'], [...groups.map(([name, held]) => [name, ...numbers(held)]), ['all', ...numbers(open)]], markdown);
	};
	count('Opened', (entry) => entry.opened.slice(0, 7), ([a], [b]) => a.localeCompare(b));
	count('Owner', (entry) => entry.values.owner ?? 'no owner', ([, a], [, b]) => b.length - a.length);
	const epics = all.filter((entry) => entry.epic).map((epic) => ({ epic, held: open.filter((entry) => epicOf(entry, all) === epic) }));
	const alone = open.filter((entry) => epicOf(entry, all) === undefined);
	printTable(['Epic', 'Owner', 'Stands in', ...columns, 'Open'], [...epics.map(({ epic, held }) => [label(epic), epic.values.owner ?? '', epic.values.status ?? '', ...numbers(held)]), ['no epic', '', '', ...numbers(alone)], ['all', '', '', ...numbers(open)]], markdown);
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

function asIssue(entry: Entry): string {
	if (entry.issue !== undefined && !entry.url!.includes('/pull/')) return entry.issue;
	if (entry.number !== undefined) fail(PULL_REQUEST_HAS_NO_EPIC);
	const { repository } = graphql<{ repository: { id: string } }>(`query($org:String!,$repository:String!){ repository(owner:$org,name:$repository){ id } }`, { org: ORGANIZATION, repository: REPOSITORY });
	const { convertProjectV2DraftIssueItemToIssue: converted } = graphql<{ convertProjectV2DraftIssueItemToIssue: { item: { content: { id: string; number: number } } } }>(
		`mutation($input:ConvertProjectV2DraftIssueItemToIssueInput!){ convertProjectV2DraftIssueItemToIssue(input:$input){ item{ content{ ... on Issue{ id number } } } } }`,
		{ input: { itemId: entry.id, repositoryId: repository.id } }
	);
	console.log(`The note is issue ${converted.item.content.number} now.`);
	return converted.item.content.id;
}

function join(entry: Entry, epic: string | undefined, asEpic: boolean, all: readonly Entry[]): void {
	if (asEpic) {
		const { repository } = graphql<{ repository: { label: { id: string } | null } }>(`query($org:String!,$repository:String!,$name:String!){ repository(owner:$org,name:$repository){ label(name:$name){ id } } }`, { org: ORGANIZATION, repository: REPOSITORY, name: EPIC });
		if (repository.label === null) fail(`The repository has no label '${EPIC}'.`);
		graphql(`mutation($input:AddLabelsToLabelableInput!){ addLabelsToLabelable(input:$input){ clientMutationId } }`, { input: { labelableId: asIssue(entry), labelIds: [repository.label.id] } });
	} else if (epic === '') {
		const parent = all.find((other) => other.number === entry.parent);
		if (parent === undefined) fail('That entry stands in no epic.');
		graphql(`mutation($input:RemoveSubIssueInput!){ removeSubIssue(input:$input){ clientMutationId } }`, { input: { issueId: parent.issue, subIssueId: entry.issue } });
	} else if (epic !== undefined) graphql(`mutation($input:AddSubIssueInput!){ addSubIssue(input:$input){ clientMutationId } }`, { input: { issueId: epicNamed(epic, all).issue, subIssueId: asIssue(entry), replaceParent: true } });
}

function epicNamed(name: string, all: readonly Entry[]): Entry {
	const epics = all.filter((entry) => entry.epic);
	if (/^#?\d+$/.test(name) && !epics.some((entry) => entry.number === Number(name.replace('#', '')))) fail(`${name} is no epic. The epics are:\n${epics.map((entry) => `  ${label(entry)}`).join('\n')}`);
	return entryNamed(name, epics);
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
		after: { type: 'string' },
		text: { type: 'string' },
		plan: { type: 'string' },
		epic: { type: 'string' },
		'as-epic': { type: 'boolean' },
		before: { type: 'string' },
		oldest: { type: 'boolean' },
		format: { type: 'string', default: 'text' },
		help: { type: 'boolean', short: 'h' }
	}
});
const [command, name] = positionals;
const COMMANDS = 'Commands: list [column], mine <owner>, show <entry>, query …, overview, add …, set <entry> …, move <entry> …. The head of this file says what each takes.';
if (options.help === true) {
	console.log(COMMANDS);
	process.exit(0);
}
if (options.epic !== undefined && options['as-epic'] === true) fail('--epic puts an entry into an epic, --as-epic makes it one. Give one of them.');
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
	case 'query': {
		const { status, owner, text, plan, before, format } = options;
		if (!['text', 'markdown', 'json'].includes(format)) fail(`--format is text, markdown or json. Got '${format}'.`);
		if (before !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(before)) fail(`--before takes a day such as 2026-11-01. Got '${before}'.`);
		if (status !== undefined) oneOf(project().fields.find((field) => field.name === FIELDS.status)!, status);
		const holds = (whole: string | undefined, part: string | undefined): boolean => part === undefined || (whole ?? '').toLowerCase().includes(part.toLowerCase());
		const all = entries();
		const epic = options.epic === undefined ? undefined : epicNamed(options.epic, all);
		const found = all.filter(
			(entry) =>
				(epic === undefined || entry === epic || epicOf(entry, all) === epic) &&
				(status === undefined ? isOpen(entry) : entry.values.status?.toLowerCase() === status.toLowerCase()) &&
				(owner === undefined || entry.values.owner === owner) &&
				holds(`${entry.number ?? ''} ${entry.title}\n${entry.body ?? ''}\n${entry.values.waits ?? ''}`, text) &&
				holds(entry.values.spec, plan) &&
				(before === undefined || entry.opened < before)
		);
		printQuery(options.oldest === true ? found.toSorted((a, b) => a.opened.localeCompare(b.opened)) : found, all, format);
		break;
	}
	case 'overview': {
		if (!['text', 'markdown'].includes(options.format)) fail(`--format is text or markdown. Got '${options.format}'.`);
		const all = entries().filter(isOpen);
		printOverview(all, ['Needs you', 'In progress', 'Next', 'Waiting', 'Later'], options.format === 'markdown');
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
		if (options.epic) epicNamed(options.epic, all);
		if (options.pr !== undefined && (options.epic || options['as-epic'])) fail(PULL_REQUEST_HAS_NO_EPIC);
		const after = options.after === undefined ? undefined : entryNamed(options.after, all).id;
		let item: string;
		if (number === undefined)
			item = graphql<{ addProjectV2DraftIssue: { projectItem: { id: string } } }>(`mutation($input:AddProjectV2DraftIssueInput!){ addProjectV2DraftIssue(input:$input){ projectItem{ id } } }`, { input: { projectId: board.id, title: options.title, body: options.body } }).addProjectV2DraftIssue.projectItem.id;
		else {
			const found = graphql<{ repository: { issueOrPullRequest: { id: string } | null } }>(`query($org:String!,$repository:String!,$number:Int!){ repository(owner:$org,name:$repository){ issueOrPullRequest(number:$number){ ... on Issue{ id } ... on PullRequest{ id } } } }`, { org: ORGANIZATION, repository: REPOSITORY, number: Number(number) }).repository.issueOrPullRequest;
			item = graphql<{ addProjectV2ItemById: { item: { id: string } } }>(`mutation($input:AddProjectV2ItemByIdInput!){ addProjectV2ItemById(input:$input){ item{ id } } }`, { input: { projectId: board.id, contentId: found!.id } }).addProjectV2ItemById.item.id;
		}
		write(board, item, fieldValues);
		if (options.epic || options['as-epic']) join(entries().find((entry) => entry.id === item)!, options.epic, options['as-epic'] === true, all);
		if (options.top === true || after !== undefined) place(board, item, after);
		console.log(`Added ${number === undefined ? options.title : `#${number}`}.`);
		break;
	}
	case 'set': {
		const all = entries();
		const entry = entryNamed(name, all);
		if (options.epic) epicNamed(options.epic, all);
		if ((options.title ?? options.body) !== undefined && entry.number !== undefined) fail('That entry is an issue or a pull request: change its text on GitHub.');
		write(project(), entry.id, fieldValues);
		if ((options.title ?? options.body) !== undefined)
			graphql(`mutation($input:UpdateProjectV2DraftIssueInput!){ updateProjectV2DraftIssue(input:$input){ clientMutationId } }`, { input: { draftIssueId: entry.draft, ...(options.title === undefined ? {} : { title: options.title }), ...(options.body === undefined ? {} : { body: options.body }) } });
		join(entry, options.epic, options['as-epic'] === true, all);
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
		fail(COMMANDS);
}
