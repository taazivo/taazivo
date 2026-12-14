"use client";

import Link from "next/link";
import { useState, useTransition, type DragEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Copy, GripVertical, Plus, Trash2 } from "lucide-react";
import { changeWebsite } from "./websiteActions";
import {
  cmsImageRef, cmsImageUrl, cmsSectionKinds, cmsSpacings, cmsTones, footerFields, navFields, nativeBodyFields, nativeFieldsFor, nativeImagesFor, safeCmsLink,
  type CmsDocument, type CmsImageRef, type CmsLink, type CmsMedia, type CmsSection,
} from "@/lib/cmsModel";

import { storefrontMedia } from "@/lib/storefrontMedia";

export type CmsRevision = { id: string; version: number; event: string; created_at: string };
const screens = [["Desktop", 1440], ["Tablet", 768], ["Mobile", 390]] as const;
const fixedSlots = new Set(["dock-location", "dock-search", "dock-account", "delivery-area", "next-day", "cutoff"]);
const linkDefaults = { label: "", href: "" };
const formatDate = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

export function WebsiteEditor({ page, initial, version, liveVersion, media, revisions }: {
  page: { key: string; title: string; path: string }; initial: CmsDocument;
  version: number; liveVersion: number; media: CmsMedia[]; revisions: CmsRevision[];
}) {
  const [draft, setDraft] = useState(initial);
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ error?: string; message?: string }>({});
  const [preview, setPreview] = useState(false);
  const [screen, setScreen] = useState(1440);
  const router = useRouter();
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  const hasSavedDraft = version > 0 && version !== liveVersion;
  const shared = page.key === "navigation" || page.key === "footer";
  const footer = page.key === "footer";
  const policy = ["faqs", "delivery", "returns", "privacy", "terms"].includes(page.key);
  const fields = page.key === "navigation" ? navFields : footerFields;
  const nativeFields = nativeFieldsFor(page.key);
  const hero = draft.hero;
  const updateHero = (next: Partial<CmsDocument["hero"]>) => setDraft((state) => ({ ...state, hero: { ...state.hero, ...next } }));
  const update = (next: Partial<CmsDocument>) => setDraft((state) => ({ ...state, ...next }));
  const updateSlot = (key: string, value: CmsLink) => setDraft((state) => ({ ...state, slots: { ...state.slots, [key]: value } }));
  const sections = draft.sections;

  function change(action: "save" | "publish" | "restore", revision?: string) {
    if (action === "publish" && !window.confirm("Publish this saved draft to the Taazivo storefront?")) return;
    if (action === "restore" && !window.confirm("Restore this revision as a new draft? This replaces any unsaved edits.")) return;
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
    <section className="admin-card cms-publish-bar">
      <b>{dirty ? "Unsaved edits" : !version ? "Storefront default" : version === liveVersion ? "Published" : "Draft saved"}</b>
      <div className="cms-controls">
        <button className="admin-secondary" type="button" disabled={pending || !dirty} onClick={() => change("save")}>Save draft</button>
        <button className="admin-secondary" type="button" disabled={pending || dirty} onClick={() => setPreview(!preview)}>{preview ? "Close preview" : hasSavedDraft ? "Compare draft" : "Preview storefront"}</button>
        <button className="admin-primary" type="button" disabled={pending || !version || dirty || version === liveVersion} onClick={() => change("publish")}>Publish</button>
      </div>
      {result.error && <p role="alert" className="cms-error">{result.error}</p>}
      {result.message && <p role="status">{result.message}</p>}
    </section>
    {preview && !dirty && <section className="admin-card cms-preview">
      <h2>{hasSavedDraft ? "Compare before publishing" : "Current storefront"}</h2>
      <div className="cms-controls">{screens.map(([name, width]) => <button className="admin-secondary" type="button" key={width} aria-pressed={width === screen} onClick={() => setScreen(width)}>{name}</button>)}</div>
      <div className={hasSavedDraft ? "cms-compare-grid" : undefined}>
        <div>
          {hasSavedDraft && <h3>Current published version</h3>}
          <div className="cms-viewport"><iframe width={screen} height={600} title={`${page.title} current storefront`} src={page.path} /></div>
        </div>
        {hasSavedDraft && <div>
          <h3>Saved draft</h3>
          <div className="cms-viewport"><iframe width={screen} height={600} title={`${page.title} draft preview`}
            src={`${page.path}?cms-preview=${encodeURIComponent(page.key)}&v=${version}`} /></div>
        </div>}
      </div>
    </section>}
    <div className="cms-editor-grid">
      <div className="cms-editor-fields">
        {shared ? <section className="admin-card cms-fields">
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
          <section className="admin-card cms-fields">
            <h2>{policy ? "Page introduction" : "Hero banner"}</h2>
            {page.key === "product" && <p>Use {"{product}"} for each item’s name and {"{description}"} for its catalog description. Preview opens the tomato page as an example.</p>}
            <Field label="Heading" value={hero.heading} limit={150} onChange={(heading) => updateHero({ heading })} />
            <Field label="Description" value={hero.description} limit={700} multiline onChange={(description) => updateHero({ description })} />
            <Field label="Eyebrow label" value={hero.label} limit={80} onChange={(label) => updateHero({ label })} />
            <LinkFields name="Primary button" value={hero.primary} onChange={(primary) => updateHero({ primary })} />
            <LinkFields name="Secondary button" value={hero.secondary} onChange={(secondary) => updateHero({ secondary })} />
            <div className="cms-form-row">
              <ImageField name="Desktop banner" value={hero.desktop} media={media} onChange={(desktop) => updateHero({ desktop })} />
              <ImageField name="Mobile banner" value={hero.mobile} media={media} onChange={(mobile) => updateHero({ mobile })} />
            </div>
            <Link href="/admin/website/media" target="_blank">Open media library</Link>
          </section>
          {nativeFields.length > 0 && <section className="admin-card cms-fields">
            <h2>Existing section content</h2>
            {nativeFields.map(([key, label]) => <Field key={key} label={label} value={draft.slots[key]?.label ?? ""}
              multiline={nativeBodyFields.has(key)} limit={nativeBodyFields.has(key) ? 700 : 90}
              onChange={(value) => updateSlot(key, { label: value, href: "" })} />)}
            <div className="cms-form-row">
              {nativeImagesFor(page.key).map(([id, label]) => <ImageField name={label} key={id}
                value={draft.assets[id]} media={media} onChange={(ref) => {
                  const assets = { ...draft.assets };
                  if (ref) assets[id] = ref;
                  else delete assets[id];
                  update({ assets });
                }} />)}
            </div>
          </section>}
          {page.key === "home" && <section className="admin-card cms-fields">
            <h2>Homepage highlights</h2>
            <SlugField label="Featured product slugs" value={draft.featuredProducts} onChange={(featuredProducts) => update({ featuredProducts })} />
            <SlugField label="Featured category slugs" value={draft.featuredCategories} onChange={(featuredCategories) => update({ featuredCategories })} />
          </section>}
          <section className="admin-card cms-fields">
            <div className="cms-publish-bar"><h2>Additional page sections</h2><button className="admin-secondary" type="button"
              disabled={sections.length >= 16} onClick={() => addSection()}><Plus size={16} />Add section</button></div>
            {!sections.length && <p>Add a text, promotional or information section below the page’s existing sections.</p>}
            {sections.map((section, index) => <details className="cms-section-editor" key={section.id} onDragOver={(event) => event.preventDefault()} onDrop={(event) => dropSection(event, index)}>
              <summary>{index + 1}. {section.heading || "Untitled section"}{section.enabled ? "" : " · Hidden"}</summary>
              <div className="cms-fields">
                <div className="cms-controls cms-section-tools">
                  <button className="admin-secondary" type="button" draggable title="Drag to reorder" aria-label="Drag to reorder section"
                    onDragStart={(event) => event.dataTransfer.setData("application/taazivo-section", section.id)}><GripVertical size={18} /></button>
                  <button className="admin-secondary" type="button" disabled={!index} aria-label="Move section up" onClick={() => moveSection(index, index - 1)}><ArrowUp size={16} /></button>
                  <button className="admin-secondary" type="button" disabled={index === sections.length - 1} aria-label="Move section down" onClick={() => moveSection(index, index + 1)}><ArrowDown size={16} /></button>
                  <button className="admin-secondary" type="button" disabled={sections.length >= 16} onClick={() => addSection(section, index + 1)}><Copy size={16} />Duplicate</button>
                  <button className="admin-secondary" type="button" onClick={() => update({ sections: sections.filter(({ id }) => id !== section.id) })}><Trash2 size={16} />Remove</button>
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
      </div>
      <section className="admin-card cms-revisions">
        <h2>Revision history</h2>
        {revisions.length ? <ol className="admin-history">{revisions.map((revision) => <li key={revision.id}>
          <b>Version {revision.version} · {revision.event}</b>
          <time dateTime={revision.created_at}>{formatDate.format(new Date(revision.created_at))} IST</time>
          <button className="admin-secondary" type="button" disabled={pending} onClick={() => change("restore", revision.id)}>Restore as draft</button>
        </li>)}</ol> : <p>No saved revisions yet.</p>}
      </section>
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
  const selected = value?.assetPath ?? value?.mediaId ?? "";
  return <label className="cms-input">{name}<select value={selected} onChange={(event) => onChange(cmsImageRef(event.target.value))}>
    <option value="">Use default</option>
    {value?.mediaId && !media.some(({ id }) => id === value.mediaId) && <option value={value.mediaId}>Image unavailable</option>}
    {media.map(({ id, file_name, collection }) => <option key={id} value={id}>{collection} · {file_name}</option>)}
    <optgroup label="Storefront images">
      {storefrontMedia.map(({ path, title }) => <option key={path} value={path}>{title}</option>)}
    </optgroup>
  </select>{value && <img className="cms-thumb" alt="" src={cmsImageUrl(value)} />}</label>;
}
