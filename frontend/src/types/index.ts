export interface User {
  id: number;
  email: string;
  name: string;
  created_at: string;
}

export type BlockType =
  | 'p' | 'h1' | 'h2' | 'h3' | 'bullet' | 'number' | 'todo' | 'toggle'
  | 'quote' | 'callout' | 'code' | 'divider' | 'page' | 'database' | 'image';

export interface Block {
  id: string;
  type: BlockType;
  /** Inline HTML (bold, italic, links…), sanitised before it is shown. For an image, its caption. */
  text?: string;
  checked?: boolean;
  indent?: number;
  /** For `page` and `database` blocks: the page they show. */
  pageId?: number;
  /** For `callout` blocks. */
  icon?: string;
  /** For `toggle` blocks: whether the nested blocks are hidden. */
  open?: boolean;
  /** For `image` blocks: the image's address, and its width as a percentage of the page. */
  src?: string;
  width?: number;
}

export type PropertyType = 'title' | 'text' | 'number' | 'select' | 'multi_select' | 'status' | 'date' | 'checkbox' | 'url' | 'created_time' | 'edited_time';

export type Color = 'default' | 'gray' | 'brown' | 'orange' | 'yellow' | 'green' | 'blue' | 'purple' | 'pink' | 'red';

export interface SelectOption {
  id: string;
  name: string;
  color: Color;
}

export interface Property {
  id: string;
  name: string;
  type: PropertyType;
  options?: SelectOption[];
}

export type ViewType = 'table' | 'board' | 'calendar' | 'gallery' | 'list' | 'timeline';

export type FilterOp = 'contains' | 'not_contains' | 'is' | 'is_not' | 'empty' | 'not_empty' | 'checked' | 'unchecked';

export interface Filter {
  id: string;
  prop: string;
  op: FilterOp;
  value?: string;
}

export interface Sort {
  prop: string;
  dir: 'asc' | 'desc';
}

export interface View {
  id: string;
  name: string;
  type: ViewType;
  /** Board: the select/status property that makes the columns. */
  groupBy?: string;
  /** Calendar and timeline: the date property that places each row. */
  dateProp?: string;
  filters?: Filter[];
  sorts?: Sort[];
  /** Property ids hidden in this view. */
  hidden?: string[];
  /** Table column widths, by property id. */
  widths?: Record<string, number>;
}

export interface DatabaseDef {
  properties: Property[];
  views: View[];
  /** Set on the "My meetings" database, which the Library's Meeting notes tab lists. */
  meetings?: boolean;
}

export interface DateValue {
  start: string;
  end?: string;
}

export type PropValue = string | number | boolean | string[] | DateValue | null | undefined;

export interface PageSummary {
  id: number;
  parent_id: number | null;
  /** The teamspace the page is in, or null for a private page. */
  team_id: number | null;
  /** Who made the page, and who changed it last. */
  user_id: number;
  edited_by_id: number | null;
  kind: 'page' | 'database';
  title: string;
  icon: string;
  cover: string;
  props: Record<string, PropValue>;
  database: DatabaseDef | null;
  is_favorite: boolean;
  full_width: boolean;
  position: number;
  trashed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Page extends PageSummary {
  content: Block[];
}

export interface SearchHit {
  id: number;
  snippet: string;
}

export type TeamRole = 'owner' | 'member';

export interface Member {
  id: number;
  name: string;
  email: string;
  role: TeamRole;
}

export interface Team {
  id: number;
  name: string;
  icon: string;
  /** Your own role in this teamspace. */
  role: TeamRole;
  created_at: string;
  members: Member[];
}
