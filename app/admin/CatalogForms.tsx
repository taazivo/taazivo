"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { downloadCatalogCsv } from "@/lib/catalogCsv";
import { storefrontMedia } from "@/lib/storefrontMedia";
import { saveCategory, saveProducts } from "./catalogActions";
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

function AssetChoices() {
  return <datalist id="catalog-image-paths">{storefrontMedia.map(({ path }) => <option key={path} value={path} />)}</datalist>;
}

export function CategoryForm({ category, categories }: { category?: AdminCategory; categories: AdminCategory[] }) {
  const [state, action, pending] = useActionState(saveCategory, {});
  const router = useRouter();
  useEffect(() => { if (state.success && !category) router.push("/admin/categories"); }, [state.success, category, router]);
  return <form className="admin-card admin-form catalog-admin-form" action={action}>
    <AssetChoices />
    <input name="id" type="hidden" value={category?.id ?? ""} />
    <div className="catalog-admin-fields">
      <Field name="name" label="Category name" initial={category?.name} required />
      <Field name="slug" label="URL slug" initial={category?.slug} maxLength={80} required />
      <label>Parent category<select name="parent_id" defaultValue={category?.parent_id ?? ""}><option value="">Top-level category</option>
        {categories.filter((entry) => entry.id !== category?.id).map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
      </select></label>
      <Field name="sort_order" label="Display order" initial={category?.sort_order ?? 0} type="number" required />
      {([["image_url", "Category image"], ["desktop_banner", "Desktop banner"], ["mobile_banner", "Mobile banner"]] as const).map(([key, label]) =>
        <label key={key}>{label}<input name={key} list="catalog-image-paths" defaultValue={category?.[key] ?? ""} maxLength={1000} /></label>)}
      <Field name="seo_title" label="SEO title" initial={category?.seo_title} />
      <label className="catalog-admin-wide">Description<textarea name="description" defaultValue={category?.description ?? ""} maxLength={1500} rows={3} /></label>
      <label className="catalog-admin-wide">Meta description<textarea name="meta_description" defaultValue={category?.meta_description ?? ""} maxLength={500} rows={2} /></label>
      <Check name="is_active" label="Active in storefront" checked={category?.is_active} />
    </div>
    <Notice state={state} /><button className="admin-primary" disabled={pending}>{pending ? "Saving…" : "Save category"}</button>
  </form>;
}

export function ProductForm({ product, categories, costs }: {
  product?: AdminProduct; categories: AdminCategory[]; costs: Record<string, number>;
}) {
  const [state, action, pending] = useActionState(saveProducts, {});
  const router = useRouter();
  useEffect(() => { if (state.success && !product) router.push("/admin/products"); }, [state.success, product, router]);
  const [newPacks, setNewPacks] = useState<number[]>(product ? [] : [1]);
  const images = [...(product?.product_images ?? [])].sort((a,b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order);
  return <form className="admin-form catalog-admin-form" action={action}>
    <input name="id" type="hidden" value={product?.id ?? ""} />
    <section className="admin-card catalog-admin-fields">
      <h2 className="catalog-admin-wide">Product details</h2>
      <Field name="name" label="English name" initial={product?.name} required />
      <Field name="slug" label="URL slug" initial={product?.slug} maxLength={80} required />
      <Field name="display_name" label="Storefront display name" initial={product?.display_name} />
      <Field name="hindi_name" label="Hindi name" initial={product?.hindi_name} />
      <Field name="aliases" label="Search aliases" initial={product?.aliases} />
      <label>Primary category<select name="category_id" required defaultValue={product?.category_id ?? ""}>
        <option value="" disabled>Select category</option>{categories.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
      </select></label>
      <Field name="subcategory" label="Subcategory label" initial={product?.subcategory} />
      <Field name="popular_rank" label="Popularity order" type="number" required initial={product?.popular_rank ?? 99} />
      <label className="catalog-admin-wide">Additional categories<select name="additional_categories" multiple size={4}
        defaultValue={product?.taazivo_product_categories.map(({category_id}) => category_id) ?? []}>
        {categories.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
      </select></label>
      <label className="catalog-admin-wide">Description<textarea name="description" defaultValue={product?.description ?? ""} maxLength={3000} rows={3} /></label>
      <label className="catalog-admin-wide">Product image URLs, one per line<textarea name="images" rows={4} maxLength={12000}
        defaultValue={images.map((image) => image.image_url).join("\n")} /><small>Use existing /images/ paths or HTTPS image URLs. The first image is used on product cards.</small></label>
      <Field name="seo_title" label="SEO title" initial={product?.seo_title} />
      <Field name="meta_description" label="Meta description" initial={product?.meta_description} maxLength={500} />
      <Check name="is_active" label="Active in storefront" checked={product?.is_active} />
      <Check name="is_seasonal" label="Seasonal" checked={product?.is_seasonal} />
      <Check name="featured" label="Featured on homepage" checked={product?.featured} />
    </section>
    <section className="admin-card catalog-admin-form">
      <h2>Selling packs</h2>
      <p>Set selling prices in Daily Pricing. Stock is measured in packs. Leave it blank when stock is untracked.</p>
      {product?.product_variants.map((pack) => <PackFields key={pack.id} slot={pack.id} pack={pack} cost={costs[pack.id]} />)}
      {newPacks.map((slot) => <PackFields key={slot} slot={String(slot)} />)}
      <button className="admin-secondary" type="button" disabled={newPacks.length + (product?.product_variants.length ?? 0) >= 40}
        onClick={() => setNewPacks((list) => [...list, (list.at(-1) ?? 0) + 1])}>Add selling pack</button>
    </section>
    <Notice state={state} /><button className="admin-primary" disabled={pending}>{pending ? "Saving…" : "Save product"}</button>
  </form>;
}

function PackFields({ slot, pack, cost }: { slot: string; pack?: AdminPack; cost?: number }) {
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
    <Field name={name("cost")} label="Procurement cost per pack (₹)" initial={cost == null ? "" : (cost / 100).toFixed(2)} />
    <Field type="number" name={name("minimum_order")} label="Minimum packs per order" initial={pack?.minimum_order ?? 1} />
    <Field type="number" name={name("maximum_order")} label="Maximum packs per order" initial={pack?.maximum_order ?? 99} />
    <Check name={name("is_active")} label="Available for sale" checked={pack?.is_active ?? true} />
  </fieldset>;
}

export function ProductsTable({ products, categories }: { products: AdminProduct[]; categories: AdminCategory[] }) {
  const [state, action, pending] = useActionState(saveProducts, {});
  const [search, setSearch] = useState("");
  const categoryMap = new Map(categories.map(({ id, name, slug }) => [id, { name, slug }]));
  const query = search.trim().toLowerCase();
  const visible = products.filter((product) => [product.name, product.slug, product.hindi_name, product.aliases,
    ...product.product_variants.map(({ sku }) => sku)].some((field) => field?.toLowerCase().includes(query)));
  const headers = ["slug","name","category","active","subcategory","description","display_name","hindi_name","aliases","seasonal","featured","popular_rank","seo_title","meta_description"];
  const exportRows = () => downloadCatalogCsv("taazivo-products.csv", [headers, ...visible.map((product) => [
    product.slug, product.name, categoryMap.get(product.category_id)?.slug, String(product.is_active),
    product.subcategory, product.description, product.display_name, product.hindi_name, product.aliases,
    String(Boolean(product.is_seasonal)), String(product.featured), product.popular_rank ?? 99, product.seo_title, product.meta_description,
  ])]);
  return <>
    <form className="admin-card catalog-admin-form" action={action}>
      <div className="catalog-admin-toolbar">
        <label>Search products<input value={search} onChange={(event) => setSearch(event.target.value)} type="search" /></label>
        <button className="admin-secondary" type="button" onClick={exportRows}>Export product CSV</button>
      </div>
      <input type="hidden" name="kind" value="availability" />
      <div className="catalog-admin-scroll"><table className="catalog-admin-table">
        <thead><tr><th>Bulk edit</th><th>Product</th><th>Category</th><th>Packs</th><th>Status</th></tr></thead>
        <tbody>{visible.map((product) => <tr key={product.id}>
          <td><input type="checkbox" name="products" value={product.id} aria-label={`Select ${product.name}`} /></td>
          <td><a className="admin-text-link" href={`/admin/products/${product.id}`}>{product.display_name || product.name}</a><small>{product.slug}</small></td>
          <td>{categoryMap.get(product.category_id)?.name ?? "—"}</td><td>{product.product_variants.length}</td>
          <td>{product.is_active ? "Active" : "Inactive"}</td>
        </tr>)}</tbody>
      </table></div>
      {!visible.length && <p>No products match your search.</p>}
      <div className="catalog-admin-toolbar">
        <label>Set selected products<select name="availability"><option value="active">Active</option><option value="inactive">Inactive</option></select></label>
        <button className="admin-primary" disabled={pending}>Apply availability</button>
      </div>
      <Notice state={state} />
    </form>
    <ProductCsv />
  </>;
}

function ProductCsv() {
  const [state, action, pending] = useActionState(saveProducts, {});
  return <form className="admin-card catalog-admin-form" action={action}>
    <input type="hidden" name="kind" value="csv" />
    <h2>Import or bulk edit products</h2>
    <p>Export the current catalog to use as a template. Rows match the product slug. Use the category slug in the category column.</p>
    <div className="catalog-admin-toolbar">
      <label>Product CSV<input name="csv" type="file" accept=".csv,text/csv" required /></label>
      <button className="admin-primary" disabled={pending}>Import products</button>
    </div>
    <Notice state={state} />
  </form>;
}
