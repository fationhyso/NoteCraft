import { ImageUp } from 'lucide-react';
import { useRef, useState, type DragEvent, type ReactNode } from 'react';
import { useToast } from '../context/ToastContext';
import { uploadImage } from '../lib/api';
import { cn, safeImage } from '../lib/utils';
import { Popover, Spinner, type Anchor } from './ui';

type Tab = 'gallery' | 'upload' | 'link';

/** Choose an image: upload one from this device, or paste a link. Covers also get a gallery of colours. */
export default function ImagePicker({ anchor, onClose, onPick, gallery, align = 'start' }: {
  anchor: Anchor;
  onClose: () => void;
  onPick: (src: string) => void;
  gallery?: ReactNode;
  align?: 'start' | 'end';
}) {
  const { toast } = useToast();
  const [tab, setTab] = useState<Tab>(gallery ? 'gallery' : 'upload');
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [link, setLink] = useState('');
  const input = useRef<HTMLInputElement>(null);

  const upload = async (file?: File | null) => {
    if (!file) return;
    setBusy(true);
    try { onPick(await uploadImage(file)); onClose(); }
    catch (error) { toast(error instanceof Error ? error.message : 'Upload failed', 'error'); }
    finally { setBusy(false); }
  };
  const drop = (event: DragEvent) => { event.preventDefault(); setOver(false); void upload(event.dataTransfer.files[0]); };
  const useLink = () => {
    const src = safeImage(link.trim());
    if (!src) { toast('Paste a link that starts with https://', 'error'); return; }
    onPick(src);
    onClose();
  };

  const tabs: [Tab, string][] = [...(gallery ? [['gallery', 'Gallery'] as [Tab, string]] : []), ['upload', 'Upload'], ['link', 'Link']];
  return (
    <Popover anchor={anchor} onClose={onClose} align={align} className="w-[360px] p-0">
      <div className="flex gap-1 border-b border-line px-2 pt-1.5">
        {tabs.map(([key, label]) => (
          <button key={key} className={cn('-mb-px border-b-2 px-2 pb-1.5 pt-1 text-[14px]', tab === key ? 'border-ink text-ink' : 'border-transparent text-ink-muted hover:text-ink')} onClick={() => setTab(key)}>{label}</button>
        ))}
      </div>
      <div className="p-2">
        {tab === 'gallery' && gallery}
        {tab === 'upload' && (
          <>
            <button
              className={cn('flex h-[120px] w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line text-[14px] text-ink-muted hover:bg-hover', over && 'border-accent bg-accent/10')}
              onClick={() => input.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setOver(true); }}
              onDragLeave={() => setOver(false)}
              onDrop={drop}
              disabled={busy}
            >
              {busy ? <Spinner /> : <ImageUp size={22} className="text-ink-faint" />}
              {busy ? 'Uploading…' : 'Choose an image, or drop one here'}
            </button>
            <p className="mt-2 px-1 text-[12px] text-ink-faint">PNG, JPEG, GIF, WebP or AVIF. You can also paste an image straight into a page.</p>
            <input ref={input} type="file" accept="image/png,image/jpeg,image/gif,image/webp,image/avif" className="hidden" onChange={(e) => void upload(e.target.files?.[0])} />
          </>
        )}
        {tab === 'link' && (
          <form className="flex flex-col gap-2 p-1" onSubmit={(e) => { e.preventDefault(); useLink(); }}>
            <input className="field" autoFocus value={link} onChange={(e) => setLink(e.target.value)} placeholder="Paste an image link…" aria-label="Image link" />
            <button type="submit" className="btn btn-primary self-center px-6" disabled={!link.trim()}>Use this image</button>
            <p className="text-center text-[12px] text-ink-faint">Works with any image on the web.</p>
          </form>
        )}
      </div>
    </Popover>
  );
}
