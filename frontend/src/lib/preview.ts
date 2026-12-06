/**
 * A preview of Notecraft with no server behind it.
 *
 * A build made with NOTECRAFT_PREVIEW=1 writes a small marker into the page, and
 * only then does this apply: the API is answered by an example workspace kept in
 * this browser's localStorage, so the app can be opened and tried anywhere. A
 * normal build has no marker, and every request goes to the real server.
 */
import type { Block, DatabaseDef, Member, Page, PageSummary, SearchHit, Team } from '../types';
import { meetingsDatabase } from './database';
import { htmlToText, localDateString, uid } from './utils';

const MARKER = 'notecraft-preview';
const STORE = 'notecraft.preview.v2';

export function isPreview() {
  if (typeof document === 'undefined') return false;
  return document.querySelector(`meta[name="${MARKER}"]`) !== null;
}

export const previewUser = { id: 1, name: 'Preview', email: 'preview@localhost', created_at: new Date().toISOString() };

export function previewToken() {
  return isPreview() ? 'preview' : null;
}

interface Store { pages: Page[]; next: number; teams: Team[]; nextTeam: number }

/** Other accounts "on this server", so people can be added to teamspaces in the preview. */
const people: Member[] = [
  { id: 2, name: 'Sam Rivera', email: 'sam@example.com', role: 'member' },
  { id: 3, name: 'Alex Kim', email: 'alex@example.com', role: 'member' },
  { id: 4, name: 'Jordan Lee', email: 'jordan@example.com', role: 'member' },
];

const now = () => new Date().toISOString();
const day = (offset: number) => localDateString(new Date(Date.now() + offset * 86_400_000));
const b = (type: Block['type'], text = '', extra: Partial<Block> = {}): Block => ({ id: uid(), type, text, ...extra });

function seed(): Store {
  const pages: Page[] = [];
  let next = 1;
  const add = (page: Partial<Page>): Page => {
    const created: Page = {
      id: next++, parent_id: null, team_id: null, user_id: 1, edited_by_id: 1, kind: 'page', title: '', icon: '', cover: '', props: {}, database: null,
      is_favorite: false, full_width: false, position: pages.filter((p) => p.parent_id === (page.parent_id ?? null)).length,
      trashed_at: null, created_at: now(), updated_at: now(), content: [], ...page,
    };
    pages.push(created);
    return created;
  };

  add({ title: 'Getting started', icon: '👋', is_favorite: true, content: [
    b('p', 'Welcome to <b>Notecraft</b>, your private, self-hosted place for notes, docs and databases.'),
    b('callout', 'Type <code>/</code> anywhere to add headings, lists, to-dos, toggles, sub-pages and databases.', { icon: '💡' }),
    b('h2', 'Try these'),
    b('todo', 'Click anywhere on this line and start typing', { checked: true }),
    b('todo', 'Press <b>⌘K</b> to search every page'),
    b('todo', 'Right-click a page in the sidebar to rename, duplicate, move or favourite it'),
    b('todo', 'Drag the ⋮⋮ handle on the left of a block to move it'),
    b('h2', 'Markdown shortcuts'),
    b('bullet', '<code>#</code>, <code>##</code>, <code>###</code> and a space make headings'),
    b('bullet', '<code>-</code> or <code>*</code> starts a bulleted list, <code>1.</code> a numbered one'),
    b('bullet', '<code>[]</code> makes a to-do, <code>&gt;</code> a toggle, <code>"</code> a quote'),
    b('toggle', 'Toggles hide what is nested under them', { open: false }),
    b('p', 'Press Tab to nest a block under the one above.', { indent: 1 }),
  ] });

  // A schedule page holding two inline databases, like a time-blocking template.
  const schedule = add({ title: 'Weekly schedule', icon: '🗓️', full_width: true });
  const kinds = [
    ['Deep work', 'pink', 'Distraction-free time on high-priority projects.'],
    ['Break', 'gray', 'Midday meal and recharge time.'],
    ['Meeting', 'red', 'One-on-one or group discussions, in person or virtual.'],
    ['Gym', 'brown', 'Training, stretching or a class.'],
    ['Outdoor', 'yellow', 'A walk, leisure, or simply fresh air outside.'],
    ['Admin', 'blue', 'Emails, scheduling, budgeting and small chores.'],
  ] as const;
  const options = kinds.map(([name, color]) => ({ id: uid(), name, color }));
  const category = uid(); const description = uid();
  const activityDef: DatabaseDef = {
    properties: [
      { id: 'title', name: 'Name', type: 'title' },
      { id: category, name: 'Colour', type: 'select', options },
      { id: description, name: 'Description', type: 'text' },
    ],
    views: [{ id: uid(), name: 'Card', type: 'gallery', hidden: [category] }, { id: uid(), name: 'Table', type: 'table' }],
  };
  const activities = add({ parent_id: schedule.id, kind: 'database', title: 'Activity list', database: activityDef });
  kinds.forEach(([name], i) => add({ parent_id: activities.id, title: name, props: { [category]: options[i].id, [description]: kinds[i][2] } }));

  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((name) => ({ id: uid(), name, type: 'select' as const, options }));
  const blocksDef: DatabaseDef = {
    properties: [{ id: 'title', name: 'Time', type: 'title' }, ...days],
    views: [{ id: uid(), name: 'Week', type: 'table' }],
  };
  const timeBlocks = add({ parent_id: schedule.id, kind: 'database', title: 'Time block schedule', database: blocksDef });
  const plan: [string, string[]][] = [
    ['08:00 → 10:00', ['Admin', 'Admin', 'Admin', 'Admin', 'Admin', '']],
    ['10:00 → 11:00', ['Deep work', 'Meeting', 'Deep work', 'Meeting', 'Deep work', '']],
    ['11:00 → 12:00', ['Deep work', 'Break', 'Break', 'Break', 'Break', 'Break']],
    ['12:00 → 13:00', ['Break', 'Outdoor', 'Deep work', 'Gym', 'Outdoor', 'Deep work']],
    ['13:00 → 15:00', ['', 'Gym', 'Meeting', 'Admin', 'Gym', 'Meeting']],
    ['15:00 → 18:00', ['Deep work', '', '', 'Deep work', '', '']],
    ['18:00 → 20:00', ['', '', 'Gym', '', '', 'Gym']],
  ];
  plan.forEach(([time, cells]) => add({
    parent_id: timeBlocks.id, title: time,
    props: Object.fromEntries(cells.map((name, i) => [days[i].id, options.find((o) => o.name === name)?.id ?? null])),
  }));
  schedule.content = [
    b('callout', '<b>Create activity types</b> in the list, then paint them into the week below.', { icon: '🎯' }),
    b('database', '', { pageId: activities.id }),
    b('database', '', { pageId: timeBlocks.id }),
  ];

  // A board-first reading list.
  const status = uid(); const author = uid(); const due = uid();
  const readingDef: DatabaseDef = {
    properties: [
      { id: 'title', name: 'Title', type: 'title' },
      { id: status, name: 'Status', type: 'status', options: [
        { id: 'todo', name: 'To read', color: 'gray' }, { id: 'doing', name: 'Reading', color: 'blue' }, { id: 'done', name: 'Finished', color: 'green' },
      ] },
      { id: author, name: 'Author', type: 'text' },
      { id: due, name: 'Due', type: 'date' },
    ],
    views: [
      { id: uid(), name: 'Board', type: 'board', groupBy: status },
      { id: uid(), name: 'Table', type: 'table' },
      { id: uid(), name: 'Calendar', type: 'calendar', dateProp: due },
      { id: uid(), name: 'Timeline', type: 'timeline', dateProp: due },
    ],
  };
  const reading = add({ kind: 'database', title: 'Reading list', icon: '📚', database: readingDef });
  [
    ['The Design of Everyday Things', 'doing', 'Don Norman', { start: day(-3), end: day(4) }],
    ['Thinking in Systems', 'todo', 'Donella Meadows', { start: day(6), end: day(12) }],
    ['A Pattern Language', 'done', 'Christopher Alexander', { start: day(-14), end: day(-6) }],
    ['Shape Up', 'todo', 'Ryan Singer', { start: day(1) }],
  ].forEach(([title, s, a, d]) => add({ parent_id: reading.id, title: title as string, props: { [status]: s as string, [author]: a as string, [due]: d as { start: string } } }));

  const meetingsDef = meetingsDatabase();
  const meetings = add({ kind: 'database', title: 'My meetings', icon: '', database: meetingsDef });
  const dateProp = meetingsDef.properties[1].id;
  add({ parent_id: meetings.id, title: 'Weekly planning', props: { [dateProp]: { start: `${day(0)}T10:00` } }, content: [
    b('h3', 'Agenda'), b('bullet', 'Review last week'), b('bullet', 'Priorities for this week'),
    b('h3', 'Notes'), b('p', ''), b('h3', 'Action items'), b('todo', 'Share the plan'),
  ] });
  add({ parent_id: meetings.id, title: 'Design review', props: { [dateProp]: { start: `${day(2)}T14:30` } } });

  const notes = add({ title: 'Ideas', icon: '💭' });
  add({ parent_id: notes.id, title: 'Side project', content: [b('p', 'A tiny app that turns voice memos into to-dos.')] });

  // A teamspace shared with Sam.
  const team: Team = {
    id: 1, name: 'Product team', icon: '🚀', role: 'owner', created_at: now(),
    members: [{ ...previewUser, role: 'owner' }, { ...people[0], role: 'member' }],
  };
  const wiki = add({ team_id: 1, user_id: 2, edited_by_id: 2, title: 'Team wiki', icon: '📘', cover: 'ocean', content: [
    b('p', 'Everything in the <b>Product team</b> teamspace is shared with its members, who can all edit it.'),
    b('callout', 'Paste or drop an image anywhere on a page, or type <code>/image</code>.', { icon: '🖼️' }),
    b('h2', 'How we work'),
    b('bullet', 'Weekly planning on Mondays'),
    b('bullet', 'Decisions are written down here'),
  ] });
  add({ team_id: 1, user_id: 2, edited_by_id: 1, parent_id: wiki.id, title: 'Onboarding', icon: '🧭', content: [b('todo', 'Read the team wiki')] });
  add({ team_id: 1, user_id: 1, edited_by_id: 1, title: 'Roadmap', icon: '🗺️' });

  for (const page of pages) page.content = page.content ?? [];
  return { pages, next, teams: [team], nextTeam: 2 };
}

function load(): Store {
  try {
    const raw = localStorage.getItem(STORE);
    if (raw) return JSON.parse(raw) as Store;
  } catch { /* fall through to a fresh example */ }
  const store = seed();
  save(store);
  return store;
}

const save = (store: Store) => localStorage.setItem(STORE, JSON.stringify(store));

const summary = ({ content: _content, ...rest }: Page): PageSummary => rest;

/** Shrinks an image and turns it into a data address, so it fits in this browser's storage. */
async function inlineImage(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|gif|webp|avif)$/.test(file.type)) throw new PreviewError('Upload a PNG, JPEG, GIF, WebP or AVIF image', 415);
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.82);
}

function teamRoutes(store: Store, method: string, parts: string[], body: Record<string, unknown>) {
  const team = parts[1] ? store.teams.find((t) => t.id === Number(parts[1])) : undefined;
  if (parts[1] && !team) throw new PreviewError('Teamspace not found', 404);
  if (!team && method === 'GET') return store.teams;
  if (!team && method === 'POST') {
    const created: Team = { id: store.nextTeam++, name: String(body.name ?? '').trim(), icon: String(body.icon ?? ''), role: 'owner', created_at: now(), members: [{ ...previewUser, role: 'owner' }] };
    store.teams.push(created);
    return created;
  }
  if (!team) throw new PreviewError('Not available in the preview', 404);
  if (parts.length === 2 && method === 'PATCH') { Object.assign(team, body); return team; }
  if (parts.length === 2 && method === 'DELETE') {
    store.teams = store.teams.filter((t) => t.id !== team.id);
    store.pages = store.pages.filter((p) => p.team_id !== team.id);
    return undefined;
  }
  if (parts[2] === 'members' && method === 'POST') {
    const email = String(body.email ?? '').toLowerCase();
    const person = people.find((p) => p.email === email);
    if (!person) throw new PreviewError('No account uses that email. In the preview, try sam@, alex@ or jordan@example.com.', 404);
    if (team.members.some((m) => m.id === person.id)) throw new PreviewError(`${person.name} is already in this teamspace`, 409);
    team.members.push({ ...person, role: (body.role as Member['role']) ?? 'member' });
    return team;
  }
  const member = team.members.find((m) => m.id === Number(parts[3]));
  if (!member) throw new PreviewError('Member not found', 404);
  const owners = team.members.filter((m) => m.role === 'owner').length;
  if (method === 'PATCH') {
    if (member.role === 'owner' && body.role !== 'owner' && owners <= 1) throw new PreviewError('A teamspace needs at least one owner', 400);
    member.role = body.role as Member['role'];
    if (member.id === previewUser.id) team.role = member.role;
    return team;
  }
  if (method === 'DELETE') {
    if (member.role === 'owner' && owners <= 1) throw new PreviewError('Make someone else an owner first, or delete the teamspace', 400);
    team.members = team.members.filter((m) => m.id !== member.id);
    if (member.id === previewUser.id) store.teams = store.teams.filter((t) => t.id !== team.id);
    return undefined;
  }
  throw new PreviewError('Not available in the preview', 404);
}

function subtree(store: Store, root: Page) {
  const out: Page[] = [];
  const queue = [root];
  while (queue.length) {
    const page = queue.shift()!;
    out.push(page);
    queue.push(...store.pages.filter((p) => p.parent_id === page.id).sort((a, c) => a.position - c.position));
  }
  return out;
}

class PreviewError extends Error {
  status: number;
  constructor(message: string, status: number) { super(message); this.status = status; }
}

/** Answers the same requests as the real API, from the example workspace. */
export async function previewFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const [route, query = ''] = path.split('?');
  const params = new URLSearchParams(query);
  const body = typeof options.body === 'string' ? JSON.parse(options.body) : {};
  const store = load();
  const find = (id: number) => {
    const page = store.pages.find((p) => p.id === id);
    if (!page) throw new PreviewError('Page not found', 404);
    return page;
  };
  const done = <R>(value: R) => { save(store); return Promise.resolve(value as unknown as T); };
  const parts = route.split('/').filter(Boolean);

  if (route === '/auth/me') return previewUser as T;
  if (parts[0] === 'uploads' && method === 'POST' && options.body instanceof FormData) {
    const file = options.body.get('file');
    if (!(file instanceof File)) throw new PreviewError('No file', 400);
    return { url: await inlineImage(file), name: file.name, size: file.size, content_type: 'image/jpeg' } as T;
  }
  if (parts[0] === 'teams') return done(teamRoutes(store, method, parts, body));
  if (parts[0] !== 'pages') throw new PreviewError('Not available in the preview', 404);

  if (parts.length === 1 && method === 'GET') return store.pages.map(summary) as T;
  if (parts.length === 1 && method === 'POST') {
    const teamId = body.parent_id ? find(body.parent_id).team_id : body.team_id ?? null;
    const siblings = store.pages.filter((p) => p.parent_id === (body.parent_id ?? null) && (body.parent_id || p.team_id === teamId));
    const page: Page = {
      id: store.next++, parent_id: body.parent_id ?? null, team_id: teamId, user_id: previewUser.id, edited_by_id: previewUser.id, kind: body.kind ?? 'page', title: (body.title ?? '').trim(),
      icon: body.icon ?? '', cover: body.cover ?? '', content: body.content ?? [], props: body.props ?? {},
      database: body.kind === 'database' ? body.database : null, is_favorite: false, full_width: false,
      position: body.position ?? (siblings.length ? Math.max(...siblings.map((p) => p.position)) + 1 : 0),
      trashed_at: null, created_at: now(), updated_at: now(),
    };
    store.pages.push(page);
    return done(page);
  }
  if (parts[1] === 'search') {
    const term = (params.get('q') ?? '').trim().toLowerCase();
    const titleOnly = params.get('title_only') === 'true';
    if (!term) return [] as T;
    const hits: SearchHit[] = [];
    for (const page of store.pages) {
      if (page.trashed_at) continue;
      const text = page.content.map((block) => htmlToText(block.text)).join(' ');
      const at = text.toLowerCase().indexOf(term);
      if (page.title.toLowerCase().includes(term) || (!titleOnly && at >= 0)) {
        hits.push({ id: page.id, snippet: at >= 0 ? text.slice(Math.max(0, at - 40), at + term.length + 80) : '' });
      }
    }
    return hits as T;
  }
  if (parts[1] === 'trash' && method === 'DELETE') {
    const byId = new Map(store.pages.map((p) => [p.id, p]));
    const roots = store.pages.filter((p) => p.trashed_at && (!p.parent_id || !byId.get(p.parent_id)?.trashed_at));
    const doomed = new Set(roots.flatMap((root) => subtree(store, root)).map((p) => p.id));
    store.pages = store.pages.filter((p) => !doomed.has(p.id));
    return done(undefined);
  }

  const page = find(Number(parts[1]));
  const action = parts[2];
  if (!action && method === 'GET') return page as T;
  if (!action && method === 'PATCH') {
    const requestedTeam = 'team_id' in body ? body.team_id : page.team_id;
    delete body.team_id;
    if ('parent_id' in body && (body.parent_id !== page.parent_id || requestedTeam !== page.team_id)) {
      const target = body.parent_id ? find(body.parent_id).team_id : requestedTeam;
      if (target !== page.team_id) subtree(store, page).forEach((p) => { p.team_id = target; });
      for (let ancestor: Page | undefined = body.parent_id ? find(body.parent_id) : undefined; ancestor; ancestor = ancestor.parent_id ? find(ancestor.parent_id) : undefined) {
        if (ancestor.id === page.id) throw new PreviewError('A page cannot be moved inside itself', 400);
      }
      if (!('position' in body)) {
        const siblings = store.pages.filter((p) => p.parent_id === body.parent_id);
        body.position = siblings.length ? Math.max(...siblings.map((p) => p.position)) + 1 : 0;
      }
    }
    if (page.kind !== 'database') delete body.database;
    Object.assign(page, body, { updated_at: now(), edited_by_id: previewUser.id });
    return done(page);
  }
  if (!action && method === 'DELETE') {
    const doomed = new Set(subtree(store, page).map((p) => p.id));
    store.pages = store.pages.filter((p) => !doomed.has(p.id));
    return done(undefined);
  }
  if (action === 'trash') {
    const stamp = now();
    const changed = subtree(store, page).filter((p) => !p.trashed_at);
    changed.forEach((p) => { p.trashed_at = stamp; });
    return done(changed.map(summary));
  }
  if (action === 'restore') {
    const stamp = page.trashed_at;
    const changed = subtree(store, page).filter((p) => p.trashed_at === stamp);
    changed.forEach((p) => { p.trashed_at = null; });
    if (page.parent_id && store.pages.find((p) => p.id === page.parent_id)?.trashed_at !== null) page.parent_id = null;
    return done(changed.map(summary));
  }
  if (action === 'duplicate') {
    const originals = subtree(store, page).filter((p) => !p.trashed_at || p === page);
    const map = new Map<number, Page>();
    for (const original of originals) {
      const copy: Page = {
        ...structuredClone(original), id: store.next++,
        parent_id: original.parent_id && map.has(original.parent_id) ? map.get(original.parent_id)!.id : original.parent_id,
        title: original === page ? `${original.title || 'Untitled'} (copy)` : original.title,
        position: original === page ? original.position + 1 : original.position,
        is_favorite: false, trashed_at: null, created_at: now(), updated_at: now(), user_id: previewUser.id, edited_by_id: previewUser.id,
      };
      map.set(original.id, copy);
      store.pages.push(copy);
    }
    for (const copy of map.values()) copy.content = copy.content.map((block) => block.pageId && map.has(block.pageId) ? { ...block, pageId: map.get(block.pageId)!.id } : block);
    return done(originals.map((o) => summary(map.get(o.id)!)));
  }
  throw new PreviewError('Not available in the preview', 404);
}
