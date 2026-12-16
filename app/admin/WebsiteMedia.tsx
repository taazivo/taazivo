"use client";

import { useAdminConfirm } from "@/app/admin/AdminConfirm";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { cmsCollections, cmsMediaPath, type CmsMedia } from "@/lib/cmsModel";
import { storefrontMedia } from "@/lib/storefrontMedia";
import { archiveWebsiteMedia, saveWebsiteMedia, uploadWebsiteMedia } from "./websiteActions";

export function WebsiteMedia({ media, unavailable }: { media: CmsMedia[]; unavailable: boolean }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [collection, setCollection] = useState("");
  const [uploading, upload] = useTransition();
  const [feedback, setFeedback] = useState<string[]>([]);
  const query = search.trim().toLowerCase();
  const shown = media.filter((item) => (!collection || collection === item.collection) &&
    [item.file_name, item.alt_text, item.collection].some((value) => value.toLowerCase().includes(query)));

  const bundled = storefrontMedia.filter((item) => (!collection || collection === item.collection) &&
    [item.path, item.title, item.collection].some((value) => value.toLowerCase().includes(query)));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const files = values.getAll("file").filter((value): value is File => value instanceof File && value.size > 0);
    if (!files.length || files.length > 20) {
      setFeedback(["Select between 1 and 20 images."]);
      return;
    }
    upload(async () => {
      const messages: string[] = [];
      let uploaded = 0;
      for (const file of files) {
        const request = new FormData();
        request.set("collection", String(values.get("collection")));
        request.set("alt", files.length === 1 ? String(values.get("alt")) : "");
        request.set("file", file);
        try {
          if (file.size > 6 * 1024 * 1024) {
            messages.push(`${file.name} · Choose an image up to 6 MB.`);
            continue;
          }
          const response = await uploadWebsiteMedia(request);
          if (response.error) messages.push(`${file.name} · ${response.error}`);
          else uploaded += 1;
        } catch { messages.push(`${file.name} · Upload failed.`); }
      }
      if (uploaded) {
        messages.unshift(`Uploaded ${uploaded} of ${files.length} images.`);
        form.reset();
      }
      setFeedback(messages);
      router.refresh();
    });
  }

  return <>
    {unavailable ? <p role="alert">Uploaded images are currently unavailable.</p> : <form className="admin-card cms-fields cms-upload" onSubmit={submit}>
      <h2>Upload images</h2>
      <p>PNG, JPG, WebP or simple SVG. Up to 6 MB per image. For bulk uploads, set alternative text on each image after uploading.</p>
      <div className="cms-form-row">
        <label>Image files<input type="file" name="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" multiple required /></label>
        <Collection name="Upload collection" value="Banners" />
        <label>Alternative text (single image)<input name="alt" maxLength={240} /></label>
      </div>
      <p>To replace a published image, upload its replacement, choose it in the page editor, then publish the draft.</p>
      <button className="admin-primary" type="submit" disabled={uploading}>{uploading ? "Uploading…" : "Upload images"}</button>
      <div role="status">{feedback.map((message, index) => <p key={index}>{message}</p>)}</div>
    </form>}
    <div className="cms-form-row cms-media-filter">
      <label>Search images<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
      <label>Filter by collection<select value={collection} onChange={(event) => setCollection(event.target.value)}>
        <option value="">All collections</option>{cmsCollections.map((entry) => <option key={entry}>{entry}</option>)}
      </select></label>
    </div>
    {shown.length > 0 && <section className="cms-fields">
      <h2>Uploaded images ({shown.length})</h2>
      <div className="cms-media-grid">{shown.map((item) => <MediaCard item={item} key={item.id} />)}</div>
    </section>}
    {bundled.length > 0 && <section className="cms-fields">
      <h2>Storefront images ({bundled.length})</h2>
      <p>These images ship with Taazivo and are available in the page editor.</p>
      <div className="cms-media-grid">{bundled.map(({ path, title, collection }) =>
        <article className="admin-card cms-fields cms-media-card" key={path}>
          <a href={path} target="_blank" rel="noreferrer" aria-label={`Open full image ${title}`}>
            <img src={path} alt="" loading="lazy" />
          </a>
          <h3>{title}</h3><small>{collection}</small>
        </article>)}</div>
    </section>}
    {!shown.length && !bundled.length && <p>No images match your search.</p>}
  </>;
}

function Collection({ name, value }: { name: string; value: string }) {
  return <label>{name}<select name="collection" defaultValue={value}>
    {cmsCollections.map((entry) => <option key={entry}>{entry}</option>)}
  </select></label>;
}

function MediaCard({ item }: { item: CmsMedia }) {
  const [pending, start] = useTransition();
  const [feedback, setFeedback] = useState<{ message?: string; error?: string }>({});
  const router = useRouter();

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    start(async () => {
      try { setFeedback(await saveWebsiteMedia(item.id, values)); router.refresh(); }
      catch { setFeedback({ error: "Could not save image details." }); }
    });
  }

  const ask = useAdminConfirm();
  async function archive() {
    if (!await ask({ title: `Archive ${item.file_name}? Drafts using it will need a replacement before publishing.`, action: "Archive", destructive: true })) return;
    start(async () => {
      try { setFeedback(await archiveWebsiteMedia(item.id)); router.refresh(); }
      catch { setFeedback({ error: "Could not archive this image." }); }
    });
  }

  return <form className="admin-card cms-fields cms-media-card" onSubmit={save}>
    <a href={cmsMediaPath(item.id)} target="_blank" rel="noreferrer" aria-label={`Open full image ${item.file_name}`}>
      <img src={cmsMediaPath(item.id)} alt={item.alt_text} loading="lazy" width={item.width} height={item.height} />
    </a>
    <h2>{item.file_name}</h2>
    <p>{item.width} × {item.height} · {Math.ceil(item.bytes / 1024)} KB · WebP</p>
    <label>Alternative text<input name="alt" defaultValue={item.alt_text} maxLength={240} /></label>
    <Collection name="Collection" value={item.collection} />
    <div className="cms-controls"><button className="admin-primary" type="submit" disabled={pending}>Save details</button>
      <button className="admin-secondary" type="button" disabled={pending} onClick={archive}>Archive image</button></div>
    {feedback.error && <p role="alert" className="cms-error">{feedback.error}</p>}
    {feedback.message && <p role="status">{feedback.message}</p>}
  </form>;
}
