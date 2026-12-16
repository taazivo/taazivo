"use client";

import { useAdminConfirm } from "@/app/admin/AdminConfirm";

import { useActionState, useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { deleteArchivedProducts } from "./deleteActions";
import { BulkList, SelectRow, DeleteButton } from "./BulkDelete";
import Link from "next/link";
import { ArrowDown, ArrowUp, Download, ImagePlus, Plus, Trash2 } from "lucide-react";
import { catalogSlug, filterCatalogRows } from "@/lib/adminRedesign";
import { useRouter } from "next/navigation";
import { downloadCatalogCsv, parsePaise } from "@/lib/catalogCsv";
import { catalogImageBytes, catalogImageLimit, catalogImageTypes } from "@/lib/catalogImages";
import { bundledPickerImages, MediaPicker } from "./MediaPicker";

import { useAdminUnsavedChanges } from "./useAdminUnsavedChanges";
import { assignCategoryProducts, saveCategory, saveProducts } from "./catalogActions";
import type { AdminCategory, AdminPack, AdminProduct } from "@/lib/catalogAdmin";

type InputValue = string | number | null | undefined;
function Field({ name, label, initial, type = "text", maxLength = 160, required = false }: {
  name: string; label: string; initial?: InputValue; type?: string; maxLength?: number; required?: boolean;
}) {
  return <label>{label}<input name={name} type={type} defaultValue={initial ?? ""} maxLength={maxLength} required={required} /></label>;
}

function Check({ name, label, checked }: { name: string; label: string; checked?: boolean }) {
  return <label className="catalog-admin-check"><input name={name} type="checkbox" defaultChecked={checked} />{label}</label>;
}

function Notice({ state }: { state: { error?: string; success?: string } }) {
  return <>{state.error && <p className="admin-error" role="alert">{state.error}</p>}
    {state.success && <p className="admin-success" role="status">{state.success}</p>}</>;
}

const categoryMediaFields = [["image_url", "Category image"], ["desktop_banner", "Desktop banner"], ["mobile_banner", "Mobile banner"]] as const;

export function CategoryForm({ category, categories, products }: { category?: AdminCategory; categories: AdminCategory[]; products: AdminProduct[] }) {
  const [state, setState] = useState<Awaited<ReturnType<typeof saveCategory>>>({});
  const [pending, start] = useTransition();
  const [tab,setTab]=useState(0);
  const [slug, setSlug] = useState(category?.slug ?? "");
  const [name, setName] = useState(category?.name ?? "");
  const slugEdited = useRef(Boolean(category));
  const [assets, setAssets] = useState(() => categoryMediaFields.map(([field]) => ({ path: category?.[field] ?? "", file: undefined as File | undefined })));
  const [mediaError, setMediaError] = useState("");
  const router = useRouter();

  function updateAsset(index: number, asset: typeof assets[number]) {
    const next = assets.map((item, position) => index === position ? asset : item);
    const files = next.flatMap(({ file }) => file ? [file] : []);
    const failed = files.some((file) => !file.size || !catalogImageTypes.includes(file.type)) ||
      files.reduce((size, file) => size + file.size, 0) > catalogImageBytes;
    setMediaError(failed ? "Choose JPG, PNG or WebP images totalling up to 6 MB." : "");
    if (!failed) setAssets(next);
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    assets.forEach(({ file }, index) => {
      if (file) form.set(`${categoryMediaFields[index][0]}_upload`, file);
    });
    start(async () => {
      try {
        const response = await saveCategory({}, form);
        setState(response);
        if (response.success && !category) router.push("/admin/categories");
        else if (response.success && response.imageUrls) {
          setAssets(response.imageUrls.map((path) => ({ path, file: undefined })));
          router.refresh();
        }
      } catch { setState({ error: "The category could not be saved." }); }
    });
  }

  return <>
    <div className="admin-page-heading"><div><h1>{category?"Edit category — "+category.name:"Add category"}</h1><p>Manage category content, products and media.</p></div>
      <button form={tab===1?"category-assignment":"category-edit"} className="admin-primary" disabled={pending}>{tab===1?"Save assignments":"Save category"}</button></div>
    <div className="ops-tabs">{["Details & media","Assigned products","SEO & preview"].map((title,i)=>
      <button type="button" key={title} aria-pressed={tab===i} onClick={()=>setTab(i)} disabled={i===1&&!category}>{title}</button>)}</div>
    <form className="admin-form catalog-admin-form" hidden={tab===1} onInvalidCapture={()=>setTab(0)} onSubmit={save} id="category-edit">
      <input name="id" type="hidden" value={category?.id ?? ""} />
      <fieldset className="admin-product-panels" disabled={pending}>
        <div className="admin-product-editor-grid">
          <div className="catalog-admin-form">
            <section hidden={tab!==0} className="admin-card catalog-admin-fields admin-product-fields">
              <h2 className="catalog-admin-wide">Category details</h2>
              <label>Category name<input required maxLength={120} name="name" value={name} onChange={(event) => {
                setName(event.target.value);
                if (!slugEdited.current) setSlug(catalogSlug(event.target.value));
              }} /></label>
              <label>URL slug<input required maxLength={80} name="slug" pattern="[a-z0-9]+(-[a-z0-9]+)*" value={slug} onChange={(event) => {
                slugEdited.current = true; setSlug(event.target.value);
              }} /></label>
              <label>Parent category<select name="parent_id" defaultValue={category?.parent_id ?? ""}><option value="">Top-level category</option>
                {categories.filter((entry) => entry.id !== category?.id).map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
              </select></label>
              <Field name="sort_order" label="Display order" initial={category?.sort_order ?? 0} type="number" required />
              <label className="catalog-admin-wide">Description<textarea name="description" defaultValue={category?.description ?? ""} maxLength={1500} rows={3} /></label>
              <Check name="is_active" label="Active in storefront" checked={category?.is_active} />
            </section>
            <section hidden={tab!==2} className="admin-card catalog-admin-form"><h2>Search and SEO</h2>
              <Field name="seo_title" label="SEO title" initial={category?.seo_title} />
              <label>Meta description<textarea name="meta_description" defaultValue={category?.meta_description ?? ""} maxLength={500} rows={2} /></label>
              {category?.is_active && <Link className="admin-text-link" href={`/categories/${category.slug}`} target="_blank">Open storefront category</Link>}
            </section>
          </div>
          <section className="admin-card catalog-admin-form"><h2>Category media</h2>
            {categoryMediaFields.map(([key, label], index) => <div key={key} className="admin-category-media">
              <b>{label}</b>
              <input type="hidden" name={key} value={assets[index].path} />
              {assets[index].file ? <SelectedPhoto file={assets[index].file} /> : assets[index].path && <img src={assets[index].path} alt="" />}
              <div className="admin-media-drop" onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
                event.preventDefault();
                const file = event.dataTransfer.files[0];
                if (file) updateAsset(index, { path: assets[index].path, file });
              }}>
                <label>Choose file or drop image<input type="file" aria-label={`Upload ${label.toLowerCase()}`} accept={catalogImageTypes.join(",")} onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) updateAsset(index, { path: assets[index].path, file });
                  event.target.value = "";
                }} /></label>
              </div>
              <div className="cms-controls"><MediaPicker onSelect={(image) => updateAsset(index, { path: image.value, file: undefined })} />
                {(assets[index].file || assets[index].path) && <button type="button" className="admin-secondary" onClick={() => updateAsset(index, { path: "", file: undefined })}>Remove</button>}
              </div>
            </div>)}
            {mediaError && <p role="alert" className="admin-error">{mediaError}</p>}
          </section>
        </div>
      </fieldset>
      <Notice state={state} />
    </form>
    {category && tab===1 && <CategoryAssignments category={category} products={products} categories={categories} />}
  </>;
}

function CategoryAssignments({category,products,categories}:{category:AdminCategory;products:AdminProduct[];categories:AdminCategory[]}){
  const [state,action,pending]=useActionState(assignCategoryProducts,{});
  const [search,setSearch]=useState("");
  const [page,setPage]=useState(1);
  const [membership,setMembership]=useState("");
  const [changes,setChanges]=useState<Record<string,boolean>>({});
  const assigned=(p:AdminProduct)=>p.category_id===category.id||p.taazivo_product_categories.some(a=>a.category_id===category.id);
  const checked=(p:AdminProduct)=>changes[p.id]??assigned(p);
  const shown=filterCatalogRows(products,{search,category:"",status:""}).filter(p=>!membership||checked(p)===(membership==="yes"));
  const last=Math.max(1,Math.ceil(shown.length/5));
  const current=Math.min(page,last);
  const modified=products.filter(p=>checked(p)!==assigned(p));
  function toggle(choices:AdminProduct[],value:boolean){
    setChanges(old=>({...old,...Object.fromEntries(choices.filter(p=>p.category_id!==category.id).map(p=>[p.id,value]))}));
  }
  return <form id="category-assignment" action={action}>
    <input type="hidden" name="category_id" value={category.id}/>
    {modified.map(p=><input key={p.id} type="hidden" name={checked(p)?"products":"remove"} value={p.id}/>)}
    <div className="ops-filter admin-card"><input type="search" aria-label="Find products" placeholder="Search product or SKU" value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}}/>
      <select aria-label="Membership" value={membership} onChange={e=>{setMembership(e.target.value);setPage(1)}}><option value="">All products</option><option value="yes">Assigned</option><option value="no">Unassigned</option></select>
      <button type="button" className="admin-secondary" onClick={()=>toggle(shown,true)}>Add matching products</button></div>
    <section className="admin-card ops-block"><h2>{products.filter(checked).length} products assigned</h2>
    <Notice state={state}/>{pending&&<p role="status">Saving assignments…</p>}
    <div className="catalog-admin-scroll"><table><thead><tr><th><input type="checkbox" aria-label="Assign all matching products" checked={!!shown.length&&shown.every(checked)} onChange={e=>toggle(shown,e.target.checked)}/></th><th>Product</th><th>Primary category</th><th>Status</th><th>Action</th></tr></thead>
    <tbody>{shown.slice((current-1)*5,current*5).map(p=><tr key={p.id}><td><input type="checkbox" checked={checked(p)} aria-label={p.name} disabled={pending||p.category_id===category.id} onChange={e=>toggle([p],e.target.checked)}/></td>
    <td><div className="admin-table-product">{p.product_images[0]&&<img src={p.product_images[0].image_url} width={42} height={42} loading="lazy" alt=""/>}{p.name}</div></td>
    <td>{categories.find(c=>c.id===p.category_id)?.name}</td><td>{p.is_active?"Active":"Inactive"}</td>
    <td>{p.category_id===category.id?<Link href={"/admin/products/"+p.id}>Edit primary</Link>:<button type="button" disabled={pending} onClick={()=>toggle([p],!checked(p))}>{checked(p)?"Remove":"Add"}</button>}</td></tr>)}</tbody></table></div>
    <div className="admin-table-footer"><button type="button" disabled={current<=1} onClick={()=>setPage(current-1)}>Previous</button>{current} / {last}<button type="button" disabled={current>=last} onClick={()=>setPage(current+1)}>Next</button></div>
    {!shown.length&&<p>No matching products.</p>}</section>
  </form>;
}

export function CategoriesTable({categories,counts}:{categories:Pick<AdminCategory,"id"|"name"|"slug"|"parent_id"|"image_url"|"is_active">[];counts:Record<string,number>}){
  const [search,setSearch]=useState("");
  const [parent,setParent]=useState("");
  const [status,setStatus]=useState("");
  const names=new Map(categories.map(c=>[c.id,c.name]));
  const shown=categories.filter(c=>(!parent||c.parent_id===parent||c.id===parent)&&(!status||c.is_active===(status==="active"))&&
    [c.name,c.slug,names.get(c.parent_id??"")].some(s=>s?.toLowerCase().includes(search.trim().toLowerCase())));
  return <>
    <div className="admin-card ops-filter">
      <input type="search" aria-label="Search categories" placeholder="Search category or subcategory" value={search} onChange={e=>setSearch(e.target.value)}/>
      <select aria-label="Parent category" value={parent} onChange={e=>setParent(e.target.value)}><option value="">All categories</option>{categories.map(c=><option value={c.id} key={c.id}>{c.name}</option>)}</select>
      <select aria-label="Visibility" value={status} onChange={e=>setStatus(e.target.value)}><option value="">Active & inactive</option><option value="active">Active</option><option value="inactive">Inactive</option></select>
    </div>
    <BulkList kind="category" ids={shown.map(c=>c.id)} key={JSON.stringify([search,parent,status])}>
    <div className="ops-categories">{shown.map(c=>{
      const count=counts[c.id]??0;
      return <article className="ops-category-card" key={c.id}>
        <SelectRow id={c.id} name={c.name}/>
        <Link href={"/admin/categories/"+c.id} className="admin-card">
        {c.image_url&&<img src={c.image_url} alt="" loading="lazy"/>}
        <h2>{c.name}</h2><p>{count} {count===1?"product":"products"}</p><small>{names.get(c.parent_id??"")||categories.filter(a=>a.parent_id===c.id).map(a=>a.name).join(" • ")}</small>
        <div><span className="ops-pill">{c.is_active?"Active":"Inactive"}</span><b>Edit →</b></div>
      </Link></article>;
    })}</div></BulkList>
    {!shown.length&&<p>No categories match your filters.</p>}
  </>;
}

function sortedProductImages(product?: AdminProduct) {
  return [...(product?.product_images ?? [])]
    .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order);
}

function orderedImages(product?: AdminProduct) {
  return sortedProductImages(product).map((image) => image.image_url);
}

function SelectedPhoto({ file, alt = "" }: { file: File; alt?: string }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url ? <img src={url} alt={alt} /> : null;
}

type GalleryItem = { key: string; path?: string; file?: File; alt: string };
const productTabs = ["Details & media", "Selling packs", "SEO & preview"];

export function ProductForm({ product, categories, costs, catalogImages, prices, marketRates }: {
  marketRates?: Record<string, number | null>;
  product?: AdminProduct; categories: AdminCategory[]; costs: Record<string, number>; prices: Record<string,number>; catalogImages: { value: string; src: string; title: string; collection: string }[];
}) {
  const [state, setState] = useState<Awaited<ReturnType<typeof saveProducts>>>({});
  const [pending, startSaving] = useTransition();
  const [tab, setTab] = useState(0);
  const [photo,setPhoto]=useState(0);
  const [packIndex,setPackIndex]=useState(0);
  const [dirty, setDirty] = useState(false);
  const router = useRouter();
  const [newPacks, setNewPacks] = useState<number[]>(product ? [] : [1]);
  const [name, setName] = useState(product?.name ?? "");
  const [displayName, setDisplayName] = useState(product?.display_name ?? "");
  const [slug, setSlug] = useState(product?.slug ?? "");
  const slugEdited = useRef(Boolean(product));
  const [gallery, setGallery] = useState<GalleryItem[]>(() => sortedProductImages(product).map((image) => ({
    key: image.image_url, path: image.image_url, alt: image.alt_text ?? "",
  })));
  const [photoError, setPhotoError] = useState("");
  const [additional, setAdditional] = useState(product?.taazivo_product_categories.map(({ category_id }) => category_id) ?? []);
  const [categorySearch, setCategorySearch] = useState("");
  const [seoTitle, setSeoTitle] = useState(product?.seo_title ?? "");
  const [seoDescription, setSeoDescription] = useState(product?.meta_description ?? "");
  const [uploadingFile, setUploadingFile] = useState<"new" | string>("new");
  const fileInput = useRef<HTMLInputElement>(null);
  const primary = gallery[0];
  const selectedPhoto=Math.min(photo,gallery.length-1);
  const pack=product?.product_variants[packIndex];

  useAdminUnsavedChanges(dirty);

  function updateGallery(next: GalleryItem[]) {
    const files = next.flatMap(({ file }) => file ? [file] : []);
    const error = next.length > catalogImageLimit ? "Use up to 12 photos per product." :
      files.some((file) => !catalogImageTypes.includes(file.type) || !file.size) ||
      files.reduce((size, file) => size + file.size, 0) > catalogImageBytes ? "Choose JPG, PNG or WebP photos totalling up to 6 MB." : "";
    setPhotoError(error);
    if (!error) { setGallery(next); setDirty(true); }
  }

  function addFiles(files: File[], replacing?: string) {
    if (!files.length) return;
    const next = files.map((file) => ({ key: crypto.randomUUID(), file, alt: "" }));
    updateGallery(replacing ? gallery.flatMap((image) => image.key === replacing ? next : [image]) : [...gallery, ...next]);
  }

  function movePhoto(key: string, position: number) {
    const from = gallery.findIndex((image) => image.key === key);
    if (from < 0 || from === position || position < 0 || position >= gallery.length) return;
    const next = [...gallery];
    next.splice(position, 0, next.splice(from, 1)[0]);
    updateGallery(next);
  }

  const ask = useAdminConfirm();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    const updates = [];
    for (const slot of form.getAll("pack")) {
      const get = (field: string) => String(form.get(`pack.${slot}.${field}`) ?? "").trim();
      if (!get("id") && !get("label") && !get("sku")) continue;
      for (const field of ["selling", "market"]) {
        if (!form.has(`pack.${slot}.${field}`)) continue;
        const input = get(field);
        const old = get("previous_" + field);
        if ((input && !parsePaise(input)) || (!input && old && field === "selling")) {
          setTab(1);
          setState({error: "Enter a positive " + field + " price for " + get("label") + "."});
          return;
        }
        if ((input ? parsePaise(input) : null) !== (old ? Number(old) : null)) {
          updates.push({
            sku: get("sku") || get("label"),
            label: field === "selling" ? "Selling price" : "Market price",
            from: old ? "₹" + Number(old) / 100 : "Unset",
            to: input ? "₹" + input : "Cleared",
          });
        }
      }
    }
    if (updates.length && !await ask({
      title: "Publish price changes?",
      description: "Saving this product updates the store. Only the selling price affects checkout.",
      changes: updates,
      action: "Save & publish",
    })) return;
    let photoIndex = 0;
    form.set("gallery", JSON.stringify(gallery.map(({ path, file, alt }) => {
      if (file) {
        form.append("photos", file);
        return { photoIndex: photoIndex++, alt };
      }
      return { path, alt };
    })));
    startSaving(async () => {
      try {
        const result = await saveProducts({}, form);
        setState(result);
        if (!result.success) return;
        if (result.imageUrls) {
          const links = result.imageUrls;
          setGallery((list) => list.map((image, index) => ({ ...image, file: undefined, path: links[index] })));
        }
        setDirty(false);
        setNewPacks([]);
        if (!product) router.push("/admin/products");
        else router.refresh();
      } catch {
        setState({ error: "Could not save the product. Check your connection and try again." });
      }
    });
  }

  return <form id="catalog-product-form" className="admin-form catalog-admin-form" onSubmit={submit} onChange={() => setDirty(true)}
    onInvalidCapture={(event) => {
      const panel = (event.target as HTMLElement).closest<HTMLElement>("[data-product-panel]");
      if (!panel?.hidden) return;
      const target = event.target as HTMLInputElement;
      setTab(Number(panel.dataset.productPanel));
      requestAnimationFrame(() => target.reportValidity());
    }}>
    <input name="id" type="hidden" value={product?.id ?? ""} />
    <div className="admin-page-heading admin-product-title"><div><h1>{product?"Edit product — "+(tab?productTabs[tab]:product.display_name||product.name):"Add product"}</h1><p>Set up the listing, media, categories and selling packs.</p></div>
      <button className="admin-primary" disabled={pending}>{pending ? "Saving…" : "Save product"}</button>
    </div>
    <div className="admin-tabbar" role="group" aria-label="Product editor sections">
      {productTabs.map((label, index) => <button key={label} type="button" aria-pressed={tab === index} onClick={() => setTab(index)}>{label}</button>)}
    </div>
    <fieldset className="admin-product-panels" disabled={pending}>
      <div className="admin-product-editor-grid" data-product-panel="0" hidden={tab !== 0}>
        <div className="catalog-admin-form">
          <section className="admin-card catalog-admin-fields admin-product-fields admin-product-info">
            <h2 className="catalog-admin-wide">Product information</h2>
            <label>English name<input name="name" required maxLength={120} value={name} onChange={(event) => {
              setName(event.target.value);
              if (!slugEdited.current) setSlug(catalogSlug(event.target.value));
            }} /></label>
            <Field name="hindi_name" label="Hindi / common name" initial={product?.hindi_name} />
            <label>Storefront display name<input name="display_name" value={displayName} maxLength={160} onChange={(event) => setDisplayName(event.target.value)} /></label>
            <label>URL slug<input name="slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={80} value={slug} onChange={(event) => {
              slugEdited.current = true; setSlug(event.target.value);
            }} /></label>
            <label>Primary category<select name="category_id" required defaultValue={product?.category_id ?? ""}>
              <option value="" disabled>Select category</option>{categories.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
            </select></label>
            <Field name="subcategory" label="Subcategory label" initial={product?.subcategory} />
            <div className="catalog-admin-wide">
              <b>Additional categories</b>
              {additional.map((id) => <input key={id} type="hidden" name="additional_categories" value={id} />)}
              <div className="admin-chip-list">{categories.filter(({ id }) => additional.includes(id)).map(({ id, name }) =>
                <button type="button" key={id} className="admin-secondary" aria-label={`Remove ${name}`} onClick={() => { setAdditional(additional.filter((current) => current !== id)); setDirty(true); }}>{name} ×</button>)}</div>
              <details className="cms-link-settings"><summary>Select categories</summary>
                <input type="search" aria-label="Search categories" placeholder="Search categories…" value={categorySearch} onChange={(event) => setCategorySearch(event.target.value)} />
                <div className="admin-category-options">{categories.filter(({ name }) => name.toLowerCase().includes(categorySearch.trim().toLowerCase())).map(({ id, name }) =>
                  <label className="catalog-admin-check" key={id}><input type="checkbox" checked={additional.includes(id)} onChange={({ target }) => setAdditional(target.checked ? [...additional, id] : additional.filter((current) => current !== id))} />{name}</label>)}</div>
              </details>
            </div>
            <Field name="aliases" label="Search aliases" initial={product?.aliases} />
            <Field name="popular_rank" label="Popularity order" type="number" required initial={product?.popular_rank ?? 99} />
            <label className="catalog-admin-wide">Description<textarea name="description" defaultValue={product?.description ?? ""} maxLength={3000} rows={4} /></label>
          </section>
        </div>
        <div className="catalog-admin-form">
          <section className="admin-card catalog-photo-controls admin-product-media">
            <h2>Product media</h2>
            {primary && <div className="admin-product-cover">
              {primary?.file ? <SelectedPhoto file={primary.file} alt={primary.alt} /> : primary?.path
                ? <img src={primary.path} alt={primary.alt} /> : <div><ImagePlus size={24} /><p>No product image yet</p></div>}
            </div>}
            <div className="ops-thumbnails">{gallery.map((image,i)=><button key={image.key} type="button" aria-label={"Edit photo "+(i+1)} aria-pressed={selectedPhoto===i} onClick={()=>setPhoto(i)}>
              {image.file?<SelectedPhoto file={image.file}/>:<img alt="" src={image.path}/>}</button>)}</div>
            <div className="admin-media-drop" onDragOver={(event) => { if (event.dataTransfer.types.includes("Files")) event.preventDefault(); }}
              onDrop={(event) => { event.preventDefault(); addFiles(Array.from(event.dataTransfer.files)); }}>
              <input ref={fileInput} className="admin-visually-hidden" type="file" accept={catalogImageTypes.join(",")} multiple={uploadingFile === "new"}
                aria-label="Upload product photos" onChange={(event) => {
                  addFiles(Array.from(event.target.files ?? []), uploadingFile === "new" ? undefined : uploadingFile);
                  event.target.value = "";
                }} />
              <p>Drop product images here</p>
              <div className="cms-controls">
                <button type="button" className="admin-secondary" onClick={() => { setUploadingFile("new"); if (fileInput.current) { fileInput.current.multiple = true; fileInput.current.click(); } }}><ImagePlus size={16} /> Upload images</button>
                <MediaPicker label="Choose existing" images={[...catalogImages, ...bundledPickerImages]} onSelect={(image) => {
                  if (!gallery.some(({ path }) => image.value === path)) updateGallery([...gallery, { key: image.value, path: image.value, alt: "" }]);
                }} />
              </div>
              <small>JPG, PNG or WebP. Up to 12 images and 6 MB of new files per save.</small>
            </div>
            {photoError && <p className="admin-error" role="alert">{photoError}</p>}
            {gallery.length > 0 && <ol className="admin-product-gallery">{gallery.map((image, index) => <li hidden={index!==selectedPhoto} key={image.key}
              onDragOver={(event) => { if (event.dataTransfer.types.includes("application/taazivo-image")) event.preventDefault(); }}
              onDrop={(event) => { event.preventDefault(); movePhoto(event.dataTransfer.getData("application/taazivo-image"), index); }}>
              <div draggable title="Drag to reorder" className="admin-gallery-thumbnail" onDragStart={(event) => event.dataTransfer.setData("application/taazivo-image", image.key)}>
                {image.file ? <SelectedPhoto file={image.file} /> : <img src={image.path} alt="" />}
              </div>
              <div className="admin-gallery-content">
                <b>{index === 0 ? "Primary image" : `Image ${index + 1}`}</b>
                <label>Alternative text<input value={image.alt} maxLength={240} onChange={(event) => {
                  const alt = event.target.value;
                  setGallery((list) => list.map((item) => item.key === image.key ? { ...item, alt } : item));
                }} /></label>
                <div className="cms-controls">
                  {index > 0 && <button type="button" className="admin-secondary" onClick={() => movePhoto(image.key, 0)}>Set primary</button>}
                  <button type="button" className="admin-icon-button" disabled={index === 0} aria-label={`Move image ${index + 1} up`} onClick={() => movePhoto(image.key, index - 1)}><ArrowUp size={16} /></button>
                  <button type="button" className="admin-icon-button" disabled={index === gallery.length - 1} aria-label={`Move image ${index + 1} down`} onClick={() => movePhoto(image.key, index + 1)}><ArrowDown size={16} /></button>
                  <button type="button" className="admin-secondary" onClick={() => { setUploadingFile(image.key); if (fileInput.current) { fileInput.current.multiple = false; fileInput.current.click(); } }}>Replace</button>
                  <button type="button" className="admin-icon-button" aria-label={`Remove image ${index + 1}`} onClick={() => updateGallery(gallery.filter(({ key }) => key !== image.key))}><Trash2 size={16} /></button>
                </div>
              </div>
            </li>)}</ol>}
          </section>
          <section className="admin-card catalog-admin-form admin-product-visibility">
            <h2>Visibility</h2>
            {product?.archived_at ? <p>Archived. Restore from <Link href="/admin/products">Products</Link> to publish.</p> :
              <Check name="is_active" label="Active in storefront" checked={product?.is_active} />}
            <Check name="is_seasonal" label="Seasonal" checked={product?.is_seasonal} />
            <Check name="featured" label="Featured on homepage" checked={product?.featured} />
          </section>
        </div>
      </div>
      <div data-product-panel="1" hidden={tab !== 1}>
       <section className="admin-card ops-block"><h2>Selling packs</h2>
        <div className="catalog-admin-scroll"><table><thead><tr>{["SKU","Pack size","Unit","Selling price","Market price","Cost (private)","Max / order","Available",""].map(h=><th key={h}>{h}</th>)}</tr></thead>
        <tbody>{product?.product_variants.map((p,i)=><tr key={p.id}><td>{p.sku}</td><td>{p.label}</td><td>{p.unit}</td><td>{prices[p.id]?"₹"+prices[p.id]/100:"Unpriced"}</td><td>{marketRates?.[p.id] ? "₹" + marketRates[p.id]! / 100 : "—"}</td><td>{costs[p.id]!=null?"₹"+costs[p.id]/100:"—"}</td><td>{p.maximum_order}</td><td>{p.is_active?"Active":"Inactive"}</td><td><button type="button" onClick={()=>setPackIndex(i)}>Edit</button></td></tr>)}</tbody></table></div></section>
       <div className="ops-split ops-block"><section className="admin-card catalog-admin-form">
        <h2>Add or edit selling pack</h2>
        <p>{marketRates ? "Customers see the selling and market prices. Cost is private to catalog staff. Clear a market price to hide the comparison." : "The rate editor could not load. Refresh to retry. Existing prices are preserved."} Leave available packs blank when stock is untracked.</p>
        {product?.product_variants.map((pack,i) => <div key={pack.id} hidden={packIndex!==i}><PackFields key={[pack.id,prices[pack.id],marketRates?.[pack.id],costs[pack.id]].join(":")}
          slot={pack.id} pack={pack} cost={costs[pack.id]} rates={{selling:prices[pack.id],market:marketRates?.[pack.id]}} unavailable={!marketRates} /></div>)}
        {newPacks.map((slot) => <PackFields key={slot} slot={String(slot)} rates={{}} unavailable={!marketRates} />)}
        <button className="admin-secondary" type="button" disabled={newPacks.length + (product?.product_variants.length ?? 0) >= 40}
          onClick={() => { setNewPacks((list) => [...list, (list.at(-1) ?? 0) + 1]); setDirty(true); }}><Plus size={16} /> Add selling pack</button>
      </section><section className="admin-card ops-pack-preview"><h2>Storefront preview</h2>
        {primary?.file?<SelectedPhoto file={primary.file}/>:primary?.path&&<img alt={primary.alt} src={primary.path}/>}
        <h2>{displayName||name}</h2><p>{pack&&prices[pack.id]?"₹"+prices[pack.id]/100+" / "+pack.label:"No published price"}</p>
        {pack && marketRates?.[pack.id] && <p>Market price ₹{marketRates[pack.id]! / 100} / {pack.label}</p>}
        {product?.is_active&&<Link className="admin-primary" href={"/products/"+product.slug} target="_blank">View on storefront</Link>}
      </section></div></div>
      <div className="admin-product-editor-grid" data-product-panel="2" hidden={tab !== 2}>
        <section className="admin-card catalog-admin-form"><h2>Search and SEO</h2>

          <label>SEO title<input name="seo_title" value={seoTitle} maxLength={160} onChange={(event) => setSeoTitle(event.target.value)} /></label>
          <label>Meta description<textarea name="meta_description" value={seoDescription} maxLength={500} onChange={(event) => setSeoDescription(event.target.value)} /></label>
          <h2>Search result preview</h2>
          <small>taazivo.vercel.app/products/{slug || "product-slug"}</small><strong>{seoTitle || displayName || name || "Product name"}</strong>
          <p>{seoDescription || "Add a meta description to preview your search result."}</p>
        </section>
      {tab === 2 && <section className="admin-card catalog-admin-form"><h2>Storefront product preview</h2>
        <div className="ops-pack-preview">
          {primary?.file ? <SelectedPhoto file={primary.file} alt={primary.alt} /> : primary?.path && <img src={primary.path} alt={primary.alt} />}
          <h2>{displayName || name}</h2>
          <p>{pack&&prices[pack.id]?"₹"+prices[pack.id]/100+" / "+pack.label:"No published price"}</p>
        {pack && marketRates?.[pack.id] && <p>Market price ₹{marketRates[pack.id]! / 100} / {pack.label}</p>}
          <div className="ops-tabs">{product?.product_variants.map((p,i)=><button key={p.id} type="button" aria-pressed={i===packIndex} onClick={()=>setPackIndex(i)}>{p.label}</button>)}</div>
          {product?.is_active&&pack?.is_active&&prices[pack.id]>0&&<Link className="admin-primary" href={"/products/"+product.slug} target="_blank">Open storefront product</Link>}
        </div>
      </section>}
      </div>
    </fieldset>
    {pending && <p role="status">Saving product{gallery.some(({ file }) => file) ? " and uploading photos" : ""}…</p>}
    <Notice state={state} />
  </form>;
}

function PackFields({ slot, pack, cost, rates, unavailable }: {
  unavailable: boolean;
  slot: string; pack?: AdminPack; cost?: number; rates?: { selling?: number; market?: number | null };
}) {
  const name = (field: string) => `pack.${slot}.${field}`;
  return <fieldset className="catalog-admin-fields catalog-admin-pack">
    <legend>{pack?.label ?? "New pack"}</legend>
    <input name="pack" type="hidden" value={slot} /><input name={name("id")} type="hidden" value={pack?.id ?? ""} />
    <Field name={name("sku")} label="SKU" initial={pack?.sku} maxLength={80} />
    <Field name={name("label")} label="Pack label" initial={pack?.label} maxLength={60} />
    <label>Unit<select name={name("unit")} defaultValue={pack?.unit ?? "kg"}>
      <option value="kg">Kilogram</option><option value="g">Gram</option><option value="piece">Piece</option><option value="bunch">Bunch</option>
    </select></label>
    <Field type="number" name={name("quantity")} label="Pack size in selected unit" initial={pack?.quantity ?? 1} />
    <Field type="number" name={name("stock")} label="Available packs" initial={pack?.stock} />
    {rates && <>
      <input type="hidden" name={name("previous_selling")} value={rates.selling ?? ""} />
      <input type="hidden" name={name("previous_market")} value={rates.market ?? ""} />
      <label>Selling price (₹)<input disabled={unavailable} name={name("selling")} inputMode="decimal" required={rates.selling != null}
        defaultValue={rates.selling == null ? "" : rates.selling / 100} /></label>
      <label>Market price (₹)<input disabled={unavailable} name={name("market")} inputMode="decimal"
        defaultValue={rates.market == null ? "" : rates.market / 100} /></label>
    </>}
    <input type="hidden" name={name("previous_cost")} value={cost ?? ""} />
    <Field name={name("cost")} label="Cost per pack (₹) · Private" initial={cost == null ? "" : (cost / 100).toFixed(2)} />
    <Field type="number" name={name("minimum_order")} label="Minimum packs per order" initial={pack?.minimum_order ?? 1} />
    <Field type="number" name={name("maximum_order")} label="Maximum packs per order" initial={pack?.maximum_order ?? 99} />
    <Check name={name("is_active")} label="Available for sale" checked={pack?.is_active ?? true} />
  </fieldset>;
}

const archiveDate = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit",
});

export function ProductsTable({ products, categories, prices, archive, canDeletePermanently }: {
  archive: { product_id: string; delete_after: string; protected: boolean }[] | null;
  canDeletePermanently: boolean;
  products: AdminProduct[]; categories: AdminCategory[]; prices: Record<string, number>;
}) {
  const [state, action, pending] = useActionState(saveProducts, {});
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [available,setAvailable]=useState("");
  const [sort, setSort] = useState("name");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  useEffect(() => { if (state.success) setSelected([]); }, [state]);
  const [deleting, startDelete] = useTransition();
  const [notice, setNotice] = useState<{ error?: string; success?: string }>({});
  const archived = status === "archived";
  const retention = new Map(archive?.map(item => [item.product_id, item]));
  const targets = archived ? products.filter(p => selected.includes(p.id)) : [];
  const blocked = targets.length !== selected.length || targets.some(p =>
    !p.archived_at || retention.get(p.id)?.protected !== false);
  const ask = useAdminConfirm();
  async function permanentlyDelete() {
    if (!canDeletePermanently || blocked || !targets.length || pending || deleting) return;
    const count = targets.length + (targets.length === 1 ? " product" : " products");
    const names = targets.slice(0, 10).map(p => p.display_name || p.name).join(", ");
    if (!await ask({ title: `Permanently delete ${count}?`, description: `${names}${targets.length > 10 ? " and " + (targets.length - 10) + " more" : ""}\n\nTheir packs, prices and product listings will be removed. You cannot undo this.`, action: "Delete permanently", destructive: true })) return;
    setNotice({});
    startDelete(async () => {
      try {
        const result = await deleteArchivedProducts(targets.map(p => ({ id: p.id, archived_at: p.archived_at! })));
        if (result.error) return setNotice(result);
        setSelected([]);
        setNotice({ success: count + " permanently deleted." });
      } catch {
        setNotice({ error: "Connection interrupted. Refresh to check the selection." });
      }
    });
  }
  const pageSize = 10;
  const categoryMap = new Map(categories.map(({ id, name, slug }) => [id, { name, slug }]));
  const price = (product: AdminProduct) => {
    const values = product.product_variants.flatMap(({ id, is_active }) => is_active && prices[id] != null ? [prices[id]] : []);
    return values.length ? Math.min(...values) : null;
  };
  const sellable=(p:AdminProduct)=>p.is_active&&categories.some(c=>c.id===p.category_id&&c.is_active)&&p.product_variants.some(v=>v.is_active&&prices[v.id]>0&&(v.stock===null||v.stock>=v.minimum_order));
  const visible = filterCatalogRows(products, { search, category, status }).filter(p=>(status==="archived"||!p.archived_at)&&(!available||sellable(p)===(available==="yes"))).sort((left, right) =>
    sort === "price" ? (price(left) ?? Infinity) - (price(right) ?? Infinity) || left.name.localeCompare(right.name)
      : sort === "updated" ? (right.updated_at ?? "").localeCompare(left.updated_at ?? "") : left.name.localeCompare(right.name));
  const totalPages = Math.max(1, Math.ceil(visible.length / pageSize));
  const pageNumber = Math.min(page, totalPages);
  const shown = visible.slice((pageNumber - 1) * pageSize, pageNumber * pageSize);
  const allSelected = shown.length > 0 && shown.every(({ id }) => selected.includes(id));
  const formatter = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
  const headers = ["slug","name","category","active","subcategory","description","display_name","hindi_name","aliases","seasonal","featured","popular_rank","seo_title","meta_description","images"];
  const exportRows = () => downloadCatalogCsv("taazivo-products.csv", [headers, ...visible.map((product) => [
    product.slug, product.name, categoryMap.get(product.category_id)?.slug, String(product.is_active),
    product.subcategory, product.description, product.display_name, product.hindi_name, product.aliases,
    String(Boolean(product.is_seasonal)), String(product.featured), product.popular_rank ?? 99, product.seo_title, product.meta_description, orderedImages(product).join("\n"),
  ])]);
  function toggle(ids: string[], checked: boolean) {
    setNotice({});
    setSelected((previous) => checked ? [...new Set([...previous, ...ids])] : previous.filter((id) => !ids.includes(id)));
  }
  return <>
    <div className="admin-tabbar" role="group" aria-label="Product availability">
      {[["", "Current products"], ["active", "Active"], ["draft", "Draft"], ["archived", "Archived"]].map(([value, label]) =>
        <button key={label} type="button" aria-pressed={status === value}
          onClick={() => { setNotice({}); setStatus(value); setPage(1); setSelected([]); }}>{label}</button>)}
    </div>
    <form className="admin-card catalog-admin-form admin-table-panel" action={action}>
      <div className="catalog-admin-toolbar admin-table-toolbar">
        <label><span className="admin-visually-hidden">Search products</span>
          <input placeholder="Search name, SKU or Hindi name…" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); setSelected([]); }} type="search" /></label>
        <label><span className="admin-visually-hidden">Filter category</span>
          <select value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); setSelected([]); }}>
            <option value="">All categories</option>{categories.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select></label>
        <select aria-label="Availability" value={available} onChange={e=>{setAvailable(e.target.value);setPage(1);setSelected([])}}><option value="">Availability</option><option value="yes">Available</option><option value="no">Unavailable</option></select>
        <label><span className="admin-visually-hidden">Sort products</span>
          <select value={sort} onChange={(event) => { setSort(event.target.value); setPage(1); }}>
            <option value="name">Sort by name</option><option value="updated">Recently updated</option><option value="price">Lowest price</option>
          </select></label>
        <button className="admin-secondary" type="button" onClick={exportRows}><Download size={16} aria-hidden="true" /> Export CSV</button>
      </div>
      {archived && <>
        <p>{archive
          ? "Products are permanently deleted after 30 days. Cleanup runs hourly. Products linked to orders, inventory or open payments stay protected. Restore by setting the status to Active or Draft."
          : "Permanent deletion is unavailable. You can still restore products by setting the status to Active or Draft."}</p>
        <Notice state={notice} />
      </>}
      {selected.length>0 && <div className="ops-bulk">
        <b>{selected.length} selected</b>
        {visible.length>shown.length && visible.length<=250 && <button type="button" className="admin-secondary" onClick={()=>setSelected(visible.map(p=>p.id))}>Select all {visible.length} results</button>}
        {!archived ? <DeleteButton kind="product" ids={selected} disabled={pending} retentionEnabled={!!archive} onDone={()=>setSelected([])}/>
          : canDeletePermanently && <>
            <button type="button" className="admin-secondary ops-delete" onClick={permanentlyDelete}
              disabled={blocked || pending || deleting || selected.length > 250}>
              <Trash2 aria-hidden size={15} />{deleting ? "Deleting…" : "Delete permanently"}
            </button>
            {archive && blocked && <span role="alert">Deselect protected products or refresh the list.</span>}
            {selected.length > 250 && <span role="alert">Choose up to 250 at a time.</span>}
          </>}
        <button type="button" className="admin-secondary" onClick={()=>setSelected([])}>Clear selection</button>
      </div>}
      <input type="hidden" name="kind" value="availability" />
      {selected.map((id) => <input key={id} type="hidden" name="products" value={id} />)}
      <div className="catalog-admin-scroll"><table className="catalog-admin-table">
        <thead><tr><th><input type="checkbox" aria-label="Select products on this page" checked={allSelected} onChange={(event) => toggle(shown.map(({ id }) => id), event.target.checked)} /></th>
          <th>Product / SKU</th><th>Category</th><th>Packs</th><th>Price / pack</th><th>{archived ? "Delete after (IST)" : "Availability"}</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>{shown.map((product) => {
          const image = orderedImages(product)[0];
          const currentPrice = price(product);
          const expiry = retention.get(product.id);
          return <tr key={product.id}>
            <td><input type="checkbox" checked={selected.includes(product.id)} onChange={(event) => toggle([product.id], event.target.checked)} aria-label={`Select ${product.name}`} /></td>
            <td><div className="admin-table-product">{image && <img src={image} alt="" width={42} height={42} loading="lazy" />}
              <div><Link className="admin-text-link" href={`/admin/products/${product.id}`}>{product.display_name || product.name}</Link><small>{product.product_variants[0]?.sku ?? product.slug}</small></div></div></td>
            <td>{categoryMap.get(product.category_id)?.name ?? "—"}</td><td>{product.product_variants.length}</td>
            <td>{currentPrice === null ? "—" : formatter.format(currentPrice / 100)}</td>
            <td>{archived
              ? !expiry ? "—" : expiry.protected ? "Protected" : archiveDate.format(new Date(expiry.delete_after))
              : sellable(product) ? "Available" : "Unavailable"}</td>
            <td><span className="admin-status-pill" data-active={product.is_active}>{product.archived_at ? "Archived" : product.is_active ? "Active" : "Draft"}</span></td>
            <td><Link href={`/admin/products/${product.id}`} aria-label={`Edit ${product.name}`}>Edit</Link></td>
          </tr>;
        })}</tbody>
      </table></div>
      {!shown.length && <p className="admin-table-empty">No products match your filters.</p>}
      <div className="admin-table-footer">
        <span role="status">{visible.length ? (pageNumber - 1) * pageSize + 1 : 0}–{Math.min(pageNumber * pageSize, visible.length)} of {visible.length} products</span>
        <div className="cms-controls">
          <button type="button" className="admin-secondary" disabled={pageNumber <= 1} onClick={() => setPage(pageNumber - 1)}>Previous</button>
          <span>{pageNumber} / {totalPages}</span>
          <button type="button" className="admin-secondary" disabled={pageNumber >= totalPages} onClick={() => setPage(pageNumber + 1)}>Next</button>
        </div>
      </div>
      {selected.length > 0 && <div className="catalog-admin-toolbar admin-table-toolbar">
        <label>Product status<select name="availability" required defaultValue=""><option value="" disabled>Choose status</option><option value="active">Active</option><option value="draft">Draft</option>{!archived && <option value="archived">Archived</option>}</select></label>
        <button className="admin-primary" disabled={pending || deleting}>Apply status</button>
      </div>}
      <Notice state={state} />
    </form>
    <details><summary>Import or bulk edit products</summary><ProductCsv /></details>
  </>;
}

function ProductCsv() {
  const [state, action, pending] = useActionState(saveProducts, {});
  return <form className="admin-card catalog-admin-form" action={action}>
    <input type="hidden" name="kind" value="csv" />
    <h2>Import or bulk edit products</h2>
    <p>Export the current catalog to use as a template. Use product and category slugs. The optional images column accepts one path or HTTPS URL per line. Leave it blank to keep existing photos.</p>
    <div className="catalog-admin-toolbar">
      <label>Product CSV<input name="csv" type="file" accept=".csv,text/csv" required /></label>
      <button className="admin-primary" disabled={pending}>Import products</button>
    </div>
    <Notice state={state} />
  </form>;
}
