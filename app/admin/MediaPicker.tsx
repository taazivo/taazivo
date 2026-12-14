"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { storefrontMedia } from "@/lib/storefrontMedia";

export type PickerImage = { value: string; src: string; title: string; collection: string };
export const bundledPickerImages: PickerImage[] = storefrontMedia.map(({ path, title, collection }) => ({
  value: path, src: path, title, collection,
}));

export function MediaPicker({ images = bundledPickerImages, label = "Media library", onSelect, disabled }: {
  images?: PickerImage[]; label?: string; onSelect: (image: PickerImage) => void; disabled?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [collection, setCollection] = useState("");
  const [selected, setSelected] = useState<PickerImage>();
  const uniqueImages = [...new Map(images.map((image) => [image.value, image])).values()];
  const collections = [...new Set(uniqueImages.map((image) => image.collection))].sort();
  const visible = uniqueImages.filter((image) => (!collection || image.collection === collection) &&
    `${image.title} ${image.collection}`.toLowerCase().includes(search.trim().toLowerCase()));

  useEffect(() => {
    if (open && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [open]);

  return <>
    <button type="button" className="admin-secondary" disabled={disabled} onClick={() => setOpen(true)}><ImagePlus size={16} />{label}</button>
    {open && <dialog ref={dialog} className="admin-media-dialog" aria-label="Select image" onClose={() => { setOpen(false); setSelected(undefined); }}>
      <div className="admin-media-heading"><h2>Select image</h2><button type="button" className="admin-icon-button" aria-label="Close media library" onClick={() => dialog.current?.close()}><X size={20} /></button></div>
      <div className="catalog-admin-toolbar">
        <input type="search" onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }} value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Search images" placeholder="Search images…" />
        <select value={collection} onChange={(event) => setCollection(event.target.value)} aria-label="Image collection">
          <option value="">All collections</option>{collections.map((entry) => <option key={entry}>{entry}</option>)}
        </select>
      </div>
      <div className="admin-media-options">{visible.map((image) => <button type="button" key={image.value} aria-pressed={selected?.value === image.value}
        onClick={() => setSelected(image)}><img src={image.src} alt="" loading="lazy" /><span>{image.title}</span></button>)}</div>
      {!visible.length && <p>No images match your search.</p>}
      <div className="admin-media-footer"><button className="admin-secondary" type="button" onClick={() => dialog.current?.close()}>Cancel</button>
        <button className="admin-primary" type="button" disabled={!selected} onClick={() => { if (selected) onSelect(selected); dialog.current?.close(); }}>Use selected image</button></div>
    </dialog>}
  </>;
}
