"use client";

import { useAdminConfirm } from "@/app/admin/AdminConfirm";

import Link from "next/link";
import { useState, useTransition, type DragEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Copy, GripVertical, Plus, Trash2 } from "lucide-react";
import { changeWebsite } from "./websiteActions";
import {
  cmsDocuments, cmsEditorPath, cmsImageRef, cmsImageUrl, cmsMediaPath, cmsSectionKinds, cmsSpacings, cmsTones, footerFields, navFields, nativeBodyFields, nativeFieldsFor, nativeImagesFor, safeCmsLink,
  type CmsDocument, type CmsImageRef, type CmsLink, type CmsMedia, type CmsSection,
} from "@/lib/cmsModel";

import { storefrontDefaults, storefrontOverrides } from "@/lib/storefrontCms";
import { bundledPickerImages, MediaPicker } from "./MediaPicker";
import { uploadWebsiteMedia } from "./websiteActions";
import { useAdminUnsavedChanges } from "./useAdminUnsavedChanges";
import { StorefrontPreview, storefrontPreviewDevices, type StorefrontPreviewDevice } from "./StorefrontPreview";

export type CmsRevision = { id: string; version: number; event: string; created_at: string };
const fixedSlots = new Set(["dock-location", "dock-search", "dock-account", "delivery-area", "next-day", "cutoff"]);
const linkDefaults = { label: "", href: "" };
const formatDate = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

export function WebsiteEditor({ page, initial, version, liveVersion, media, revisions }: {
  page: { key: string; title: string; path: string }; initial: CmsDocument;
  version: number; liveVersion: number; media: CmsMedia[]; revisions: CmsRevision[];
}) {
  const [history, setHistory] = useState({ past: [] as CmsDocument[], draft: initial, future: [] as CmsDocument[] });
  const { draft, past, future } = history;
  const setDraft = (change: (value: CmsDocument) => CmsDocument) => setHistory((value) => ({
    past: [...value.past.slice(-79), value.draft], draft: change(value.draft), future: [],
  }));
  const undo = () => setHistory((value) => value.past.length ? ({
    past: value.past.slice(0, -1), draft: value.past.at(-1)!, future: [value.draft, ...value.future],
  }) : value);
  const redo = () => setHistory((value) => value.future.length ? ({
    past: [...value.past, value.draft], draft: value.future[0], future: value.future.slice(1),
  }) : value);
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ error?: string; message?: string }>({});
  const [preview, setPreview] = useState<"draft" | "published" | "compare">("draft");
  const [device, setDevice] = useState<StorefrontPreviewDevice>("Desktop");
  const router = useRouter();
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  const shared = page.key === "navigation" || page.key === "footer";
  const footer = page.key === "footer";
  const [selected, setSelected] = useState(shared ? "shared" : "hero");
  const policy = ["faqs", "delivery", "returns", "privacy", "terms"].includes(page.key);
  const fields = page.key === "navigation" ? navFields : footerFields;
  const nativeFields = nativeFieldsFor(page.key);
  const hero = draft.hero;
  const updateHero = (next: Partial<CmsDocument["hero"]>) => setDraft((state) => ({ ...state, hero: { ...state.hero, ...next } }));
  const update = (next: Partial<CmsDocument>) => setDraft((state) => ({ ...state, ...next }));
  const updateSlot = (key: string, value: CmsLink) => setDraft((state) => ({ ...state, slots: { ...state.slots, [key]: value } }));
  const sections = draft.sections;
  const nativeImages = nativeImagesFor(page.key);

  useAdminUnsavedChanges(dirty);

  const ask = useAdminConfirm();
  async function change(action: "save" | "publish" | "restore", revision?: string) {
    if (action === "publish" && !await ask({ title: "Publish this saved draft to the Taazivo storefront?", action: "Publish" })) return;
    if (action === "restore" && !await ask({ title: "Restore this revision as a new draft? This replaces any unsaved edits.", action: "Restore draft", destructive: true })) return;
    const links = [hero.primary, hero.secondary, ...Object.values(draft.slots), ...sections.map((section) => section.button)];
    if (action === "save" && links.some(({ href }) => href && !safeCmsLink(href.trim()))) {
      setResult({ error: "Enter a page path, anchor, HTTPS URL, email link or phone link for each destination." });
      return;
    }
    start(async () => {
      try {
        const response = await changeWebsite(page.key, version, action, action === "save" ? draft : undefined, revision);
        setResult(response);
        if (!response.error) router.refresh();
      } catch {
        setResult({ error: "The request failed. Try again." });
      }
    });
  }

  function changeSection(id: string, fields: Partial<CmsSection>) {
    update({ sections: sections.map((section) => section.id === id ? { ...section, ...fields } : section) });
  }
  function moveSection(from: number, to: number) {
    if (from < 0 || from === to || to < 0 || to >= sections.length) return;
    const next = [...sections];
    next.splice(to, 0, next.splice(from, 1)[0]);
    update({ sections: next });
  }
  function dropSection(event: DragEvent, target: number) {
    event.preventDefault();
    moveSection(sections.findIndex(({ id }) => id === event.dataTransfer.getData("application/taazivo-section")), target);
  }
  function addSection(section?: CmsSection, index = sections.length) {
    if (sections.length >= 16) return;
    const next = [...sections];
    next.splice(index, 0, {
      kind: "text", enabled: true, heading: "", body: "", button: { ...linkDefaults }, tone: "default", spacing: "normal",
      ...section, id: crypto.randomUUID(),
    });
    update({ sections: next });
  }

  return <>
    <section className="admin-card cms-studio-toolbar">
      <div className="cms-controls" role="group" aria-label="Preview mode">
        {([["draft", "Draft"], ["published", "Published"], ["compare", "Compare"]] as const).map(([mode, label]) =>
          <button className="admin-secondary" type="button" key={mode} aria-pressed={mode === preview} onClick={() => setPreview(mode)}>{label}</button>)}
      </div>
      <div className="cms-controls" role="group" aria-label="Preview device">{storefrontPreviewDevices.map((name) =>
        <button className="admin-secondary" type="button" key={name} aria-pressed={name === device} onClick={() => setDevice(name)}>{name}</button>)}</div>
      <div className="cms-controls">
        <button className="admin-secondary" type="button" disabled={pending || !past.length} onClick={undo}>Undo</button>
        <button className="admin-secondary" type="button" disabled={pending || !future.length} onClick={redo}>Redo</button>
        <button className="admin-secondary" type="button" disabled={pending || !dirty} onClick={() => change("save")}>Save draft</button>
        <button className="admin-primary" type="button" disabled={pending || !version || dirty || version === liveVersion} onClick={() => change("publish")}>Publish</button>
      </div>
      <span className="admin-status-pill" data-active={!dirty} role="status">{dirty ? "Unsaved edits" : !version ? "Storefront default" : version === liveVersion ? "Published" : "Draft saved"}</span>
      {result.error && <p role="alert" className="cms-error">{result.error}</p>}
      {result.message && <p role="status">{result.message}</p>}
    </section>
    <div className="cms-studio-grid">
      <aside className="admin-card cms-fields cms-studio-sections" aria-label="Page sections">
        <label className="cms-input">Page<select value={page.key} onChange={async (event) => {
          const next = cmsEditorPath(event.target.value);
          if (!dirty || await ask({ title: "Discard unsaved edits?", action: "Discard", destructive: true })) router.push(next);
        }}>{cmsDocuments.map(({ key, title }) => <option key={key} value={key}>{title}</option>)}</select></label>
        <h2>Sections</h2>
        {[
          [shared ? "shared" : "hero", shared ? footer ? "Footer content" : "Navigation content" : policy ? "Introduction" : "Hero banner"],
          ...(nativeFields.length || nativeImages.length ? [["native", "Existing sections"]] : []),
          ...(page.key === "home" ? [["highlights", "Homepage highlights"]] : []),
          ...(!shared ? [["sections", "Additional sections"]] : []),
          ...sections.map((section) => [section.id, (section.heading || "Untitled section") + (section.enabled ? "" : " · Hidden")]),
          ["history", "Revision history"],
        ].map(([id, label]) => <button key={id} className="admin-secondary" type="button" aria-pressed={selected === id} onClick={() => setSelected(id)}>{label}</button>)}
        {!shared && <button className="admin-secondary" type="button" disabled={sections.length >= 16} onClick={() => { addSection(); setSelected("sections"); }}><Plus size={16} /> Add section</button>}
      </aside>
      <section className="admin-card cms-studio-preview" aria-label="Storefront preview">
        <div className={preview === "compare" ? "cms-compare-grid" : undefined}>
          {preview !== "draft" && <StorefrontPreview title="Published storefront" src={page.path} device={device} />}
          {preview !== "published" && <StorefrontPreview title="Live draft preview" device={device}
            src={`${page.path}?cms-preview=${encodeURIComponent(page.key)}&studio=1`}
            liveDraft={{ key: page.key, document: storefrontOverrides(page.key, draft), section: selected }} />}
        </div>
      </section>
      <div className="cms-editor-fields">
        {shared ? <section className="admin-card cms-fields" hidden={selected !== "shared"}>
          <h2>{footer ? "Footer content" : "Navigation content"}</h2>
          <ImageField name="Logo" value={draft.logo} media={media} onChange={(logo) => update({ logo })} />
          {footer && <div className="cms-form-row">
            <Field label="Footer description" value={draft.description} limit={400} onChange={(description) => update({ description })} />
            <Field label="Copyright text" value={draft.copyright} limit={160} onChange={(copyright) => update({ copyright })} />
          </div>}
          {fields.map(([key, label]) => <details key={key} className="cms-link-settings">
            <summary>{label}</summary>
            <LinkFields name={label} value={draft.slots[key] ?? linkDefaults} fixed={fixedSlots.has(key)} onChange={(value) => updateSlot(key, value)} />
          </details>)}
        </section> : <>
          <section className="admin-card cms-fields" hidden={selected !== "hero"}>
            <div className="cms-publish-bar"><h2>{policy ? "Page introduction" : "Hero banner"}</h2><button type="button" className="admin-secondary" onClick={() => update({ hero: storefrontDefaults(page.key).hero })}>Reset</button></div>
            {page.key === "product" && <p>Use {"{product}"} for each item’s name and {"{description}"} for its catalog description. Preview opens the tomato page as an example.</p>}
            <Field label="Heading" value={hero.heading} limit={150} onChange={(heading) => updateHero({ heading })} />
            <Field label="Description" value={hero.description} limit={700} multiline onChange={(description) => updateHero({ description })} />
            <Field label="Eyebrow label" value={hero.label} limit={80} onChange={(label) => updateHero({ label })} />
            <div className="cms-form-row">
              <ImageField name="Desktop banner" value={hero.desktop} media={media} onChange={(desktop) => updateHero({ desktop })} />
              <ImageField name="Mobile banner" value={hero.mobile} media={media} onChange={(mobile) => updateHero({ mobile })} />
            </div>
            <LinkFields name="Primary button" value={hero.primary} onChange={(primary) => updateHero({ primary })} />
            <LinkFields name="Secondary button" value={hero.secondary} onChange={(secondary) => updateHero({ secondary })} />
            <Link href="/admin/website/media" target="_blank" rel="noopener">Open media library</Link>
          </section>
          {(nativeFields.length > 0 || nativeImages.length > 0) && <section className="admin-card cms-fields" hidden={selected !== "native"}>
            <h2>Existing section content</h2>
            {nativeFields.map(([key, label]) => <Field key={key} label={label} value={draft.slots[key]?.label ?? ""}
              multiline={nativeBodyFields.has(key)} limit={nativeBodyFields.has(key) ? 700 : 90}
              onChange={(value) => updateSlot(key, { label: value, href: "" })} />)}
            <div className="cms-form-row">
              {nativeImages.map(([id, label]) => <ImageField name={label} key={id}
                value={draft.assets[id]} media={media} onChange={(ref) => {
                  const assets = { ...draft.assets };
                  if (ref) assets[id] = ref;
                  else delete assets[id];
                  update({ assets });
                }} />)}
            </div>
          </section>}
          {page.key === "home" && <section className="admin-card cms-fields" hidden={selected !== "highlights"}>
            <h2>Homepage highlights</h2>
            <SlugField label="Featured product slugs" value={draft.featuredProducts} onChange={(featuredProducts) => update({ featuredProducts })} />
            <SlugField label="Featured category slugs" value={draft.featuredCategories} onChange={(featuredCategories) => update({ featuredCategories })} />
          </section>}
          <section className="admin-card cms-fields" hidden={selected !== "sections" && !sections.some(({ id }) => id === selected)}>
            <div className="cms-publish-bar"><h2>Additional page sections</h2><button className="admin-secondary" type="button"
              disabled={sections.length >= 16} onClick={() => addSection()}><Plus size={16} />Add section</button></div>
            {!sections.length && <p>Add a text, promotional or information section below the page’s existing sections.</p>}
            {sections.map((section, index) => <details className="cms-section-editor" key={section.id} open={selected === section.id || undefined} hidden={selected !== "sections" && selected !== section.id} onDragOver={(event) => event.preventDefault()} onDrop={(event) => dropSection(event, index)}>
              <summary>{index + 1}. {section.heading || "Untitled section"}{section.enabled ? "" : " · Hidden"}</summary>
              <div className="cms-fields">
                <div className="cms-controls cms-section-tools">
                  <button className="admin-secondary" type="button" draggable title="Drag to reorder" aria-label="Drag to reorder section"
                    onDragStart={(event) => event.dataTransfer.setData("application/taazivo-section", section.id)}><GripVertical size={18} /></button>
                  <button className="admin-secondary" type="button" disabled={!index} aria-label="Move section up" onClick={() => moveSection(index, index - 1)}><ArrowUp size={16} /></button>
                  <button className="admin-secondary" type="button" disabled={index === sections.length - 1} aria-label="Move section down" onClick={() => moveSection(index, index + 1)}><ArrowDown size={16} /></button>
                  <button className="admin-secondary" type="button" disabled={sections.length >= 16} onClick={() => addSection(section, index + 1)}><Copy size={16} />Duplicate</button>
                  <button className="admin-secondary" type="button" onClick={() => { update({ sections: sections.filter(({ id }) => id !== section.id) }); setSelected("sections"); }}><Trash2 size={16} />Remove</button>
                </div>
                <label className="cms-checkbox"><input type="checkbox" checked={section.enabled} onChange={(event) => changeSection(section.id, { enabled: event.target.checked })} /> Show section</label>
                <div className="cms-form-row">
                  <Select label="Section layout" options={cmsSectionKinds} value={section.kind} onChange={(kind) => changeSection(section.id, { kind })} />
                  <Select label="Background and text colors" options={cmsTones} value={section.tone} onChange={(tone) => changeSection(section.id, { tone })} />
                  <Select label="Spacing" options={cmsSpacings} value={section.spacing} onChange={(spacing) => changeSection(section.id, { spacing })} />
                </div>
                <Field label="Section heading" value={section.heading} limit={150} onChange={(heading) => changeSection(section.id, { heading })} />
                <Field label="Section text" value={section.body} limit={5500} multiline onChange={(body) => changeSection(section.id, { body })} />
                <LinkFields name="Section button" value={section.button} onChange={(button) => changeSection(section.id, { button })} />
                <div className="cms-form-row">
                  <ImageField name="Desktop image" value={section.desktop} media={media} onChange={(desktop) => changeSection(section.id, { desktop })} />
                  <ImageField name="Mobile image" value={section.mobile} media={media} onChange={(mobile) => changeSection(section.id, { mobile })} />
                </div>
              </div>
            </details>)}
          </section>
        </>}
      <section className="admin-card cms-revisions" hidden={selected !== "history"}>
        <h2>Revision history</h2>
        {revisions.length ? <ol className="admin-history">{revisions.map((revision) => <li key={revision.id}>
          <b>Version {revision.version} · {revision.event}</b>
          <time dateTime={revision.created_at}>{formatDate.format(new Date(revision.created_at))} IST</time>
          <button className="admin-secondary" type="button" disabled={pending} onClick={() => change("restore", revision.id)}>Restore as draft</button>
        </li>)}</ol> : <p>No saved revisions yet.</p>}
      </section>
      </div>
    </div>
  </>;
}

function Field({ label, value, limit, onChange, multiline }: { label: string; value: string; limit: number; onChange: (value: string) => void; multiline?: boolean }) {
  return <label className="cms-input">{label}{multiline
    ? <textarea rows={4} maxLength={limit} value={value} onChange={(event) => onChange(event.target.value)} />
    : <input maxLength={limit} value={value} onChange={(event) => onChange(event.target.value)} />}</label>;
}

function SlugField({ label, value, onChange }: { label: string; value: string[]; onChange: (values: string[]) => void }) {
  const [text, setText] = useState(value.join(", "));
  return <Field label={`${label} (comma-separated)`} value={text} limit={900} onChange={(next) => {
    setText(next);
    onChange(next.split(",").map((slug) => slug.trim()).filter(Boolean));
  }} />;
}

function LinkFields({ name, value, onChange, fixed }: { name: string; value: CmsLink; onChange: (value: CmsLink) => void; fixed?: boolean }) {
  return <div className="cms-form-row">
    <Field label={fixed ? name : `${name} label`} limit={90} value={value.label} onChange={(label) => onChange({ ...value, label })} />
    {!fixed && <Field label={`${name} destination`} limit={700} value={value.href} onChange={(href) => onChange({ ...value, href })} />}
  </div>;
}

function Select<T extends string>({ label, options, value, onChange }: { label: string; options: readonly T[]; value: T; onChange: (value: T) => void }) {
  return <label className="cms-input">{label}<select value={value} onChange={(event) => onChange(event.target.value as T)}>
    {options.map((entry) => <option key={entry} value={entry}>{entry}</option>)}
  </select></label>;
}

function ImageField({ name, value, media, onChange }: { name: string; value?: CmsImageRef; media: CmsMedia[]; onChange: (value?: CmsImageRef) => void }) {
  const [uploading, upload] = useTransition();
  const [error, setError] = useState("");
  const [added, setAdded] = useState<CmsMedia[]>([]);
  const images = [...new Map([...media, ...added].map((entry) => [entry.id, entry])).values()].map((entry) => ({
    value: entry.id, src: cmsMediaPath(entry.id), title: entry.file_name, collection: entry.collection,
  }));
  return <div className="cms-input">
    <b>{name}</b>{value && <img className="cms-thumb" alt="" src={cmsImageUrl(value)} />}
    <div className="cms-controls">
      <MediaPicker images={[...images, ...bundledPickerImages]} onSelect={(image) => onChange(cmsImageRef(image.value))} />
      {value && <button type="button" className="admin-secondary" onClick={() => onChange(undefined)}>Use default</button>}
    </div>
    <label className="cms-input">Upload replacement<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" disabled={uploading}
      onChange={(event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        setError("");
        upload(async () => {
          const form = new FormData();
          form.set("file", file); form.set("collection", "Banners"); form.set("alt", "");
          try {
            const response = await uploadWebsiteMedia(form);
            if (response.media) {
              const uploaded = response.media;
              setAdded((list) => [...list, uploaded]);
              onChange(cmsImageRef(uploaded.id));
            } else setError(response.error ?? "The image could not be uploaded.");
          } catch { setError("The image could not be uploaded."); }
        });
      }} /></label>
    {uploading && <small role="status">Uploading…</small>}
    {error && <small role="alert" className="cms-error">{error}</small>}
  </div>;
}
