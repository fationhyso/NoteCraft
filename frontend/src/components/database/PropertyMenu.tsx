import {
  AlignLeft, ArrowDownWideNarrow, ArrowUpNarrowWide, Calendar, CheckSquare, ChevronRight, CircleDot, Clock, Copy, EyeOff, Hash, Link2, List, Tag, Trash2, Type,
  type LucideIcon,
} from 'lucide-react';
import { useState } from 'react';
import { propertyTypes, statusOptions } from '../../lib/database';
import { colorClasses, colorNames, cn, uid } from '../../lib/utils';
import type { DatabaseDef, Property, PropertyType, View } from '../../types';
import { MenuItem, Popover, type Anchor } from '../ui';

export const propertyIcons: Record<PropertyType, LucideIcon> = {
  title: Type, text: AlignLeft, number: Hash, select: CircleDot, multi_select: List, status: Tag, date: Calendar,
  checkbox: CheckSquare, url: Link2, created_time: Clock, edited_time: Clock,
};

export function PropertyIcon({ type, size = 14, className }: { type: PropertyType; size?: number; className?: string }) {
  const Icon = propertyIcons[type];
  return <Icon size={size} className={cn('shrink-0 text-ink-faint', className)} />;
}

/** The menu on a property: rename, change type, edit options, sort, hide, delete. */
export default function PropertyMenu({ anchor, def, prop, view, onChange, onClose }: {
  anchor: Anchor;
  def: DatabaseDef;
  prop: Property;
  view?: View;
  onChange: (def: DatabaseDef) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(prop.name);
  const [typeAnchor, setTypeAnchor] = useState<Anchor | null>(null);
  const [colorFor, setColorFor] = useState<{ id: string; anchor: Anchor } | null>(null);
  const isTitle = prop.type === 'title';

  const save = (changes: Partial<Property>) => onChange({ ...def, properties: def.properties.map((p) => (p.id === prop.id ? { ...p, ...changes } : p)) });
  const saveView = (changes: Partial<View>) => view && onChange({ ...def, views: def.views.map((v) => (v.id === view.id ? { ...v, ...changes } : v)) });
  const commitName = () => { if (name.trim() && name !== prop.name) save({ name: name.trim() }); };

  const changeType = (type: PropertyType) => {
    const changes: Partial<Property> = { type };
    if ((type === 'select' || type === 'multi_select') && !prop.options) changes.options = [];
    if (type === 'status' && !prop.options?.length) changes.options = statusOptions();
    save(changes);
    setTypeAnchor(null);
  };

  return (
    <Popover anchor={anchor} onClose={() => { commitName(); onClose(); }} className="w-[260px]">
      <div className="px-1 pb-1 pt-0.5">
        <input
          className="field h-7"
          value={name}
          autoFocus
          onChange={(e) => setName(e.target.value)}
          onBlur={commitName}
          onKeyDown={(e) => { if (e.key === 'Enter') { commitName(); onClose(); } }}
          aria-label="Property name"
        />
      </div>
      {!isTitle && (
        <button className="menu-item" onClick={(e) => setTypeAnchor(e.currentTarget.getBoundingClientRect())}>
          <PropertyIcon type={prop.type} size={16} /><span className="flex-1">Type</span>
          <span className="text-ink-faint">{propertyTypes.find((t) => t.type === prop.type)?.label}</span><ChevronRight size={14} />
        </button>
      )}
      {(prop.type === 'select' || prop.type === 'multi_select' || prop.type === 'status') && (
        <>
          <div className="menu-label">Options</div>
          <div className="max-h-[200px] overflow-y-auto scroll-thin">
            {(prop.options ?? []).map((option) => (
              <div key={option.id} className="menu-item group/opt">
                <button className={cn('h-3.5 w-3.5 shrink-0 rounded-sm', colorClasses[option.color])} aria-label="Change colour"
                  onClick={(e) => setColorFor({ id: option.id, anchor: e.currentTarget.getBoundingClientRect() })} />
                <input
                  defaultValue={option.name}
                  className="min-w-0 flex-1 bg-transparent outline-none"
                  onBlur={(e) => {
                    const value = e.target.value.trim();
                    if (value && value !== option.name) save({ options: (prop.options ?? []).map((o) => (o.id === option.id ? { ...o, name: value } : o)) });
                  }}
                  onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                />
                <button className="icon-btn-sm opacity-0 group-hover/opt:opacity-100" aria-label="Delete option"
                  onClick={() => save({ options: (prop.options ?? []).filter((o) => o.id !== option.id) })}><Trash2 size={12} /></button>
              </div>
            ))}
          </div>
          <button className="menu-item text-ink-muted" onClick={() => save({ options: [...(prop.options ?? []), { id: uid(), name: `Option ${(prop.options?.length ?? 0) + 1}`, color: 'gray' }] })}>+ Add an option</button>
        </>
      )}
      <div className="menu-sep" />
      {view && <>
        <MenuItem icon={<ArrowUpNarrowWide size={16} />} onClick={() => { saveView({ sorts: [{ prop: prop.id, dir: 'asc' }] }); onClose(); }}>Sort ascending</MenuItem>
        <MenuItem icon={<ArrowDownWideNarrow size={16} />} onClick={() => { saveView({ sorts: [{ prop: prop.id, dir: 'desc' }] }); onClose(); }}>Sort descending</MenuItem>
        {!isTitle && <MenuItem icon={<EyeOff size={16} />} onClick={() => { saveView({ hidden: [...(view.hidden ?? []), prop.id] }); onClose(); }}>Hide in view</MenuItem>}
      </>}
      {!isTitle && <>
        <MenuItem icon={<Copy size={16} />} onClick={() => {
          const copy = { ...prop, id: uid(), name: `${prop.name} (copy)` };
          const index = def.properties.findIndex((p) => p.id === prop.id);
          onChange({ ...def, properties: [...def.properties.slice(0, index + 1), copy, ...def.properties.slice(index + 1)] });
          onClose();
        }}>Duplicate property</MenuItem>
        <MenuItem icon={<Trash2 size={16} />} danger onClick={() => { onChange({ ...def, properties: def.properties.filter((p) => p.id !== prop.id) }); onClose(); }}>Delete property</MenuItem>
      </>}

      {typeAnchor && (
        <Popover anchor={typeAnchor} placement="right" onClose={() => setTypeAnchor(null)} className="w-[220px]">
          <div className="menu-label">Type</div>
          {propertyTypes.map(({ type, label }) => (
            <MenuItem key={type} icon={<PropertyIcon type={type} size={16} />} active={type === prop.type} onClick={() => changeType(type)}>{label}</MenuItem>
          ))}
        </Popover>
      )}
      {colorFor && (
        <Popover anchor={colorFor.anchor} placement="right" onClose={() => setColorFor(null)} className="w-[180px]">
          <div className="menu-label">Colour</div>
          {colorNames.map((color) => (
            <MenuItem key={color} icon={<span className={cn('h-4 w-4 rounded-sm', colorClasses[color])} />}
              onClick={() => { save({ options: (prop.options ?? []).map((o) => (o.id === colorFor.id ? { ...o, color } : o)) }); setColorFor(null); }}>
              <span className="capitalize">{color}</span>
            </MenuItem>
          ))}
        </Popover>
      )}
    </Popover>
  );
}
