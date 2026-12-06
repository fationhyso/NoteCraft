import { Loader2, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../lib/utils';

/** The Notecraft mark: a folded sheet with a pen stroke. */
export function Logo({ size = 22, withName = false, className = '' }: { size?: number; withName?: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        <rect x="3" y="2.5" width="18" height="19" rx="4" className="fill-ink-strong" />
        <path d="M8 8h8M8 12h5" stroke="rgb(var(--paper))" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M13.5 17.2l4.6-4.6 1.4 1.4-4.6 4.6-2 .6z" fill="rgb(var(--paper))" />
      </svg>
      {withName && <span className="text-[15px] font-semibold tracking-[-.01em] text-ink-strong">Notecraft</span>}
    </span>
  );
}

export function Spinner({ className = '', size = 16 }: { className?: string; size?: number }) {
  return <Loader2 size={size} className={cn('animate-spin text-ink-faint', className)} aria-label="Loading" />;
}

export function LoadingScreen() {
  return <div className="flex h-screen items-center justify-center bg-paper"><Spinner size={20} /></div>;
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'outline' | 'danger'; loading?: boolean };

export function Button({ variant = 'primary', loading, className, children, disabled, ...props }: ButtonProps) {
  return (
    <button className={cn('btn', `btn-${variant}`, className)} disabled={disabled || loading} {...props}>
      {loading && <Spinner className="text-current" size={14} />}{children}
    </button>
  );
}

/** Where a popover opens: under an element, or at a point (right-click). */
export type Anchor = DOMRect | { x: number; y: number };

const toRect = (anchor: Anchor) => ('width' in anchor ? anchor : { left: anchor.x, right: anchor.x, top: anchor.y, bottom: anchor.y, width: 0, height: 0 });

/**
 * A floating panel in a portal, kept inside the window, that closes on Escape
 * or a click outside it.
 */
export function Popover({ anchor, onClose, children, className, align = 'start', placement = 'bottom', style }: {
  anchor: Anchor;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  align?: 'start' | 'end';
  placement?: 'bottom' | 'right';
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const rect = toRect(anchor);
    const { width, height } = element.getBoundingClientRect();
    let left = placement === 'right' ? rect.right + 4 : align === 'end' ? rect.right - width : rect.left;
    let top = placement === 'right' ? rect.top : rect.bottom + 4;
    if (left + width > window.innerWidth - 8) left = Math.max(8, (placement === 'right' ? rect.left - width - 4 : window.innerWidth - width - 8));
    if (top + height > window.innerHeight - 8) top = Math.max(8, (placement === 'right' ? window.innerHeight - height - 8 : rect.top - height - 4));
    setPosition({ left: Math.max(8, left), top: Math.max(8, top) });
  }, [anchor, align, placement]);

  useEffect(() => {
    const onDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (ref.current?.contains(target)) return;
      // A click inside another popover opened from this one keeps both open.
      if ((target as HTMLElement).closest?.('[data-popover]') && ref.current && (target as HTMLElement).closest('[data-popover]') !== ref.current) {
        const all = Array.from(document.querySelectorAll('[data-popover]'));
        if (all.indexOf((target as HTMLElement).closest('[data-popover]')!) > all.indexOf(ref.current)) return;
      }
      closeRef.current();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      const all = Array.from(document.querySelectorAll('[data-popover]'));
      if (all[all.length - 1] === ref.current) { event.stopPropagation(); closeRef.current(); }
    };
    const timer = window.setTimeout(() => document.addEventListener('mousedown', onDown), 0);
    document.addEventListener('keydown', onKey, true);
    return () => { clearTimeout(timer); document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey, true); };
  }, []);

  return createPortal(
    <div
      ref={ref}
      data-popover
      className={cn('menu fixed', className)}
      style={{ left: position?.left ?? -9999, top: position?.top ?? -9999, ...style }}
      onMouseDown={(event) => event.stopPropagation()}
    >
      {children}
    </div>,
    document.body,
  );
}

export function MenuItem({ icon, children, onClick, shortcut, danger, active, className }: {
  icon?: ReactNode; children: ReactNode; onClick?: () => void; shortcut?: string; danger?: boolean; active?: boolean; className?: string;
}) {
  return (
    <button type="button" className={cn('menu-item', danger && 'text-danger [&_svg]:!text-danger', active && 'is-active', className)} onClick={onClick}>
      {icon}<span className="min-w-0 flex-1 truncate">{children}</span>{shortcut && <span className="kbd">{shortcut}</span>}
    </button>
  );
}

export function Modal({ onClose, children, className, label }: { onClose: () => void; children: ReactNode; className?: string; label: string }) {
  const panel = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (document.querySelector('[data-popover]')) return;
      closeRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); previous?.focus?.(); };
  }, []);
  return createPortal(
    <div className="fixed inset-0 z-40 flex items-start justify-center bg-black/30 px-4 pt-[12vh] animate-fade-in" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={panel} role="dialog" aria-modal="true" aria-label={label} className={cn('w-full max-w-md overflow-hidden rounded-xl bg-float shadow-dialog animate-pop-in', className)}>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function Confirm({ title, body, confirm, onConfirm, onClose }: { title: string; body: string; confirm: string; onConfirm: () => void; onClose: () => void }) {
  return (
    <Modal onClose={onClose} label={title} className="max-w-sm">
      <div className="p-5 text-center">
        <h2 className="text-[15px] font-semibold text-ink-strong">{title}</h2>
        <p className="mt-1.5 text-[14px] text-ink-muted">{body}</p>
        <div className="mt-5 flex flex-col gap-2">
          <Button variant="danger" autoFocus onClick={() => { onConfirm(); onClose(); }}>{confirm}</Button>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
        </div>
      </div>
    </Modal>
  );
}

export function CloseButton({ onClick, label = 'Close' }: { onClick: () => void; label?: string }) {
  return <button className="icon-btn" onClick={onClick} aria-label={label}><X size={16} /></button>;
}

const EMOJI = [
  '📄', '📝', '📌', '📎', '📚', '📖', '🗂️', '🗓️', '📅', '✅', '☑️', '🎯', '💡', '💭', '🧠', '⭐', '🔥', '🚀',
  '✨', '🎨', '🎵', '📷', '🎬', '🧩', '🛠️', '⚙️', '🔒', '🔑', '🏠', '🏢', '🌍', '🌱', '🌸', '🍀', '☀️', '🌙',
  '☕', '🍎', '🍕', '🏃', '🏋️', '🧘', '✈️', '🚗', '💼', '💰', '📈', '📊', '🧾', '🛒', '🎁', '❤️', '💬', '📣',
  '👋', '🙂', '😎', '🤔', '🎉', '🏆', '🐶', '🐱', '🦊', '🐢', '🐝', '🌈', '⚡', '❄️', '🔔', '🧪', '🔬', '💻',
];

export function EmojiPicker({ anchor, onPick, onClose, onRemove }: { anchor: Anchor; onPick: (emoji: string) => void; onClose: () => void; onRemove?: () => void }) {
  return (
    <Popover anchor={anchor} onClose={onClose} className="w-[312px] p-2">
      <div className="mb-1 flex items-center justify-between px-1">
        <span className="text-[12px] font-medium text-ink-faint">Icon</span>
        <div className="flex gap-1">
          <button className="rounded px-1.5 py-0.5 text-[12px] text-ink-muted hover:bg-hover" onClick={() => { onPick(EMOJI[Math.floor(Math.random() * EMOJI.length)]); onClose(); }}>Random</button>
          {onRemove && <button className="rounded px-1.5 py-0.5 text-[12px] text-ink-muted hover:bg-hover" onClick={() => { onRemove(); onClose(); }}>Remove</button>}
        </div>
      </div>
      <div className="grid grid-cols-9 gap-0.5">
        {EMOJI.map((emoji) => (
          <button key={emoji} className="flex h-8 w-8 items-center justify-center rounded text-[20px] hover:bg-hover" onClick={() => { onPick(emoji); onClose(); }}>{emoji}</button>
        ))}
      </div>
    </Popover>
  );
}
