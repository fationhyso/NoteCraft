import { compareAsc, isValid, parseISO } from 'date-fns';
import type { DatabaseDef, DateValue, Filter, PageSummary, Property, PropertyType, PropValue, SelectOption, View, ViewType } from '../types';
import { uid } from './utils';

export const propertyTypes: { type: PropertyType; label: string }[] = [
  { type: 'text', label: 'Text' },
  { type: 'number', label: 'Number' },
  { type: 'select', label: 'Select' },
  { type: 'multi_select', label: 'Multi-select' },
  { type: 'status', label: 'Status' },
  { type: 'date', label: 'Date' },
  { type: 'checkbox', label: 'Checkbox' },
  { type: 'url', label: 'URL' },
  { type: 'created_time', label: 'Created time' },
  { type: 'edited_time', label: 'Last edited time' },
];

export const viewTypes: { type: ViewType; label: string }[] = [
  { type: 'table', label: 'Table' },
  { type: 'board', label: 'Board' },
  { type: 'calendar', label: 'Calendar' },
  { type: 'timeline', label: 'Timeline' },
  { type: 'gallery', label: 'Gallery' },
  { type: 'list', label: 'List' },
];

export const statusOptions = (): SelectOption[] => [
  { id: 'not-started', name: 'Not started', color: 'gray' },
  { id: 'in-progress', name: 'In progress', color: 'blue' },
  { id: 'done', name: 'Done', color: 'green' },
];

export function newView(type: ViewType, def?: DatabaseDef): View {
  const label = viewTypes.find((v) => v.type === type)?.label ?? 'View';
  const view: View = { id: uid(), name: label, type };
  if (def) {
    if (type === 'board') view.groupBy = def.properties.find((p) => p.type === 'status' || p.type === 'select')?.id;
    if (type === 'calendar' || type === 'timeline') view.dateProp = def.properties.find((p) => p.type === 'date')?.id;
  }
  return view;
}

/** A new database: a title column, a few useful properties and one view of the asked type. */
export function newDatabase(type: ViewType = 'table'): DatabaseDef {
  const properties: Property[] = [
    { id: 'title', name: 'Name', type: 'title' },
    { id: uid(), name: 'Status', type: 'status', options: statusOptions() },
    { id: uid(), name: 'Date', type: 'date' },
    { id: uid(), name: 'Tags', type: 'multi_select', options: [] },
  ];
  const def: DatabaseDef = { properties, views: [] };
  def.views = [newView(type, def)];
  return def;
}

export function meetingsDatabase(): DatabaseDef {
  const date = uid();
  const def: DatabaseDef = {
    meetings: true,
    properties: [
      { id: 'title', name: 'Name', type: 'title' },
      { id: date, name: 'Date', type: 'date' },
      { id: uid(), name: 'Type', type: 'select', options: [
        { id: uid(), name: 'Standup', color: 'blue' },
        { id: uid(), name: '1:1', color: 'purple' },
        { id: uid(), name: 'Planning', color: 'orange' },
        { id: uid(), name: 'Review', color: 'green' },
      ] },
      { id: uid(), name: 'Attendees', type: 'text' },
    ],
    views: [],
  };
  def.views = [{ id: uid(), name: 'All meetings', type: 'table' }, { id: uid(), name: 'Calendar', type: 'calendar', dateProp: date }];
  return def;
}

const readable = (text: unknown): text is string => typeof text === 'string' && isValid(parseISO(text));

/** A date property's value, or null when there is none or it cannot be read as a date. */
export const dateOf = (value: PropValue): DateValue | null => {
  if (!value) return null;
  if (typeof value === 'string') return readable(value) ? { start: value } : null;
  if (typeof value === 'object' && !Array.isArray(value) && 'start' in value && readable(value.start)) {
    return readable(value.end) ? value : { start: value.start };
  }
  return null;
};

/** The day (yyyy-mm-dd) a date value starts on. */
export const dayOf = (value: PropValue) => dateOf(value)?.start.slice(0, 10) ?? null;

export function valueOf(row: PageSummary, prop: Property): PropValue {
  if (prop.type === 'title') return row.title;
  if (prop.type === 'created_time') return row.created_at;
  if (prop.type === 'edited_time') return row.updated_at;
  return row.props[prop.id];
}

export const optionById = (prop: Property, id: unknown) => prop.options?.find((o) => o.id === id);

/** A plain-text reading of a value, for filtering, sorting and search. */
export function textOf(row: PageSummary, prop: Property): string {
  const value = valueOf(row, prop);
  if (value === null || value === undefined) return '';
  switch (prop.type) {
    case 'select': case 'status': return optionById(prop, value)?.name ?? '';
    case 'multi_select': return (Array.isArray(value) ? value : []).map((id) => optionById(prop, id)?.name ?? '').join(', ');
    case 'checkbox': return value ? 'true' : '';
    case 'date': return dateOf(value)?.start ?? '';
    default: return String(value);
  }
}

function matches(row: PageSummary, prop: Property, filter: Filter) {
  const text = textOf(row, prop).toLowerCase();
  const wanted = (filter.value ?? '').toLowerCase();
  switch (filter.op) {
    case 'contains': return text.includes(wanted);
    case 'not_contains': return !text.includes(wanted);
    case 'is': return prop.type === 'multi_select' ? text.split(', ').includes(wanted) : text === wanted;
    case 'is_not': return prop.type === 'multi_select' ? !text.split(', ').includes(wanted) : text !== wanted;
    case 'empty': return !text;
    case 'not_empty': return !!text;
    case 'checked': return !!valueOf(row, prop);
    case 'unchecked': return !valueOf(row, prop);
  }
}

export function applyView(rows: PageSummary[], def: DatabaseDef, view: View, search: string) {
  const props = new Map(def.properties.map((p) => [p.id, p]));
  let result = rows;
  if (search.trim()) {
    const term = search.trim().toLowerCase();
    result = result.filter((row) => def.properties.some((p) => textOf(row, p).toLowerCase().includes(term)));
  }
  for (const filter of view.filters ?? []) {
    const prop = props.get(filter.prop);
    if (prop) result = result.filter((row) => matches(row, prop, filter));
  }
  const sorts = (view.sorts ?? []).filter((s) => props.has(s.prop));
  result = [...result].sort((a, b) => {
    for (const sort of sorts) {
      const prop = props.get(sort.prop)!;
      let order: number;
      if (prop.type === 'number') order = (Number(valueOf(a, prop)) || 0) - (Number(valueOf(b, prop)) || 0);
      else if (prop.type === 'date' || prop.type === 'created_time' || prop.type === 'edited_time') {
        const x = textOf(a, prop); const y = textOf(b, prop);
        order = !x ? 1 : !y ? -1 : compareAsc(parseISO(x), parseISO(y));
      } else if (prop.type === 'select' || prop.type === 'status') {
        const index = (row: PageSummary) => { const i = prop.options?.findIndex((o) => o.id === valueOf(row, prop)) ?? -1; return i < 0 ? 999 : i; };
        order = index(a) - index(b);
      } else order = textOf(a, prop).localeCompare(textOf(b, prop));
      if (order) return sort.dir === 'asc' ? order : -order;
    }
    return a.position - b.position || a.id - b.id;
  });
  return result;
}

export const filterOps: Record<string, { op: Filter['op']; label: string }[]> = {
  checkbox: [{ op: 'checked', label: 'Is checked' }, { op: 'unchecked', label: 'Is not checked' }],
  select: [{ op: 'is', label: 'Is' }, { op: 'is_not', label: 'Is not' }, { op: 'empty', label: 'Is empty' }, { op: 'not_empty', label: 'Is not empty' }],
  text: [{ op: 'contains', label: 'Contains' }, { op: 'not_contains', label: 'Does not contain' }, { op: 'is', label: 'Is' }, { op: 'empty', label: 'Is empty' }, { op: 'not_empty', label: 'Is not empty' }],
};

export const opsFor = (type: PropertyType) =>
  type === 'checkbox' ? filterOps.checkbox : type === 'select' || type === 'status' || type === 'multi_select' ? filterOps.select : filterOps.text;
