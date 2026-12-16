"use client";

import { useAdminConfirm } from "@/app/admin/AdminConfirm";

import { useState, useTransition } from "react";
import { type CmsDocument, cmsImageRef, cmsImageUrl } from "@/lib/cmsModel";
import { defaultSiteDescription, defaultSiteTitle, normalizeSiteTheme, themeColors, themeFonts, themeRadii } from "@/lib/siteTheme";
import { MediaPicker, type PickerImage } from "./MediaPicker";
import { StorefrontPreview, type StorefrontPreviewDevice } from "./StorefrontPreview";
import { changeWebsite } from "./websiteActions";
import { useAdminUnsavedChanges } from "./useAdminUnsavedChanges";

const selectors = [
  ["color", "Primary color", themeColors],
  ["heading", "Heading typography", themeFonts],
  ["body", "Body typography", themeFonts],
  ["radius", "Button radius", themeRadii],
] as const;

export function SiteThemeEditor({ initial, initialVersion, published, images }: {
  initial: CmsDocument; initialVersion: number; published: boolean; images: PickerImage[];
}) {
  const [draft, setDraft] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [version, setVersion] = useState(initialVersion);
  const [device, setDevice] = useState<StorefrontPreviewDevice>("Desktop");
  const [compare, setCompare] = useState(false);
  const [hasPublished, setHasPublished] = useState(published);
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ error?: string; message?: string }>({});
  const theme = draft.theme ?? normalizeSiteTheme(null);
  const image = draft.assets["social-preview"];
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  useAdminUnsavedChanges(dirty);

  const ask = useAdminConfirm();
  async function change(action: "save" | "publish") {
    if (action === "publish" && !await ask({ title: "Publish these theme and SEO settings to the storefront?", action: "Publish" })) return;
    setMessage({});
    start(async () => {
      const result = await changeWebsite("theme", version, action, draft);
      if (result.version !== undefined) {
        setVersion(result.version);
        setSaved(draft);
        if (action === "publish") setHasPublished(true);
      }
      setMessage(result);
    });
  }

  return <>
    <div className="admin-page-heading"><div><h1>Theme &amp; SEO</h1><p>Manage storefront typography, color and default search metadata.</p></div>
      <div className="admin-theme-actions">
        <button className="admin-secondary" type="submit" form="theme-settings" disabled={pending || !dirty}>Save draft</button>
        <button className="admin-primary" type="button" disabled={pending || dirty || !version} onClick={() => change("publish")}>Publish theme</button>
      </div></div>
    {message.error && <p className="admin-error" role="alert">{message.error}</p>}
    {message.message && <p className="admin-success" role="status">{message.message}</p>}
    <div className="admin-theme-grid">
      <form className="admin-card catalog-admin-form admin-theme-settings" id="theme-settings" onSubmit={(event) => {
        event.preventDefault();
        if (!pending && dirty) change("save");
      }}>
        <h2>Editable settings</h2>
        {selectors.map(([key, label, options]) => <label key={key}>{label}
          <select value={theme[key]} disabled={pending} onChange={(event) => {
            setDraft({ ...draft, theme: normalizeSiteTheme({ ...theme, [key]: event.target.value }) });
          }}>
            {Object.entries(options).map(([value, title]) => <option value={value} key={value}>{title}</option>)}
          </select>
        </label>)}
        <label>Default meta title<input disabled={pending} value={theme.title} maxLength={120} placeholder={defaultSiteTitle}
          onChange={(event) => setDraft({ ...draft, theme: { ...theme, title: event.target.value } })} /></label>
        <label>Default meta description<textarea disabled={pending} value={theme.description} maxLength={240} placeholder={defaultSiteDescription}
          onChange={(event) => setDraft({ ...draft, theme: { ...theme, description: event.target.value } })} /></label>
        <div><h3>Social preview image</h3>
          {image && <img className="admin-theme-image" src={cmsImageUrl(image)} alt="Selected social preview" />}
          <div className="admin-theme-actions"><MediaPicker images={images} disabled={pending} onSelect={({ value }) => {
            const reference = cmsImageRef(value);
            if (reference) setDraft({ ...draft, assets: { ...draft.assets, "social-preview": reference } });
          }} />
            {image && <button type="button" className="admin-secondary" disabled={pending} onClick={() => {
              const assets = { ...draft.assets };
              delete assets["social-preview"];
              setDraft({ ...draft, assets });
            }}>Remove image</button>}
          </div>
        </div>
      </form>
      <section className="admin-card admin-theme-preview">
        <h2>Storefront preview</h2><p>Review the Shop page on desktop and mobile.</p>
        <StorefrontPreview src={compare ? "/shop" : "/shop?cms-preview=theme&studio=1"} device={device}
          title={compare ? (hasPublished ? "Published theme" : "Current storefront") : "Theme draft"}
          liveDraft={compare ? undefined : { key: "theme", document: draft, section: "" }} />
        <div className="admin-theme-actions">
          {(["Desktop", "Mobile"] as const).map((size) => <button type="button" key={size} className="admin-secondary"
            aria-pressed={device === size} onClick={() => setDevice(size)}>{size}</button>)}
        </div>
        <button type="button" className="admin-primary" onClick={() => setCompare(!compare)}>
          {compare ? "Back to draft preview" : "Compare with published version"}</button>
      </section>
    </div>
  </>;
}
