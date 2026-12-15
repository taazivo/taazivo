"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { randomUUID } from "node:crypto";
import { catalogActionAccess } from "@/lib/catalogAdmin";
import { parseCatalogCsv, parsePaise } from "@/lib/catalogCsv";
import { isCmsId, safeCmsLink } from "@/lib/cmsModel";
import type { PriceEntry } from "@/lib/catalogAdmin";
import { catalogImageBucket, catalogImageBytes, catalogImageLimit, catalogImagePath, catalogImageTypes } from "@/lib/catalogImages";
import { optimizeCmsImage } from "@/lib/cmsImages";

type State = { error?: string; success?: string; version?: number; imageUrls?: string[] };

function errorMessage(error: { code?: string; message: string }): string {
  if (error.code === "23505") return "That slug or SKU is already in use.";
  if (error.code === "23514") return "Check pack size, stock and quantity limits.";
  if (error.code === "40001" || error.code === "22023") return error.message;
  return "The catalog change could not be saved.";
}

const value = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const fields = (form: FormData, names: string[]) => Object.fromEntries(names.map((name) => [name, value(form, name)]));
const on = (form: FormData, key: string) => form.get(key) === "on";
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function validName(name: string, slug: string) {
  return name.length > 0 && name.length <= 120 && slug.length <= 80 && slugPattern.test(slug);
}
function validImage(path: string) {
  return path.length <= 1000 && (!path || /^\/images\/[\w./-]+$/.test(path) && !path.split("/").includes("..")
    || safeCmsLink(path).startsWith("https://"));
}

function imagePaths(text: string) {
  return [...new Set(text.split(/\r?\n/).map((path) => path.trim()).filter(Boolean))];
}
function refreshCatalog() {
  revalidatePath("/admin", "layout");
  revalidateTag("public-catalog");
  revalidatePath("/api/catalog");
  revalidatePath("/categories/[slug]", "page");
  revalidatePath("/products/[slug]", "page");
}

export async function saveCategory(_: State, form: FormData): Promise<State> {
  const auth = await catalogActionAccess();
  if (!auth) return { error: "Catalog access required." };
  const category = fields(form, ["id", "slug", "name", "description", "image_url", "desktop_banner", "mobile_banner",
    "seo_title", "meta_description", "parent_id", "sort_order"]);
  if (!validName(category.name, category.slug) || (category.id && !isCmsId(category.id))
    || (category.parent_id && !isCmsId(category.parent_id))) return { error: "Enter a valid name, slug and parent." };
  if (![category.image_url, category.desktop_banner, category.mobile_banner].every(validImage)) return { error: "Use HTTPS URLs or existing /images/ paths." };
  if (!/^-?\d{1,6}$/.test(category.sort_order)) return { error: "Display order must be a whole number." };
  const mediaFields = ["image_url", "desktop_banner", "mobile_banner"] as const;
  const uploads = mediaFields.flatMap((field) => {
    const file = form.get(`${field}_upload`);
    return file instanceof File && file.size > 0 ? [{ field, file }] : [];
  });
  if (uploads.some(({ file }) => !catalogImageTypes.includes(file.type)) ||
      uploads.reduce((bytes, { file }) => bytes + file.size, 0) > catalogImageBytes) {
    return { error: "Choose JPG, PNG or WebP images totalling up to 6 MB." };
  }
  const storage = auth.storage.from(catalogImageBucket);
  const stored: string[] = [];
  let saved = false;
  try {
    for (const { field, file } of uploads) {
      const optimized = await optimizeCmsImage(await file.arrayBuffer(), file.type).catch(() => null);
      if (!optimized) return { error: `Could not open ${file.name}.` };
      const name = `${randomUUID()}.webp`;
      const uploaded = await storage.upload(name, optimized.data, { contentType: "image/webp", upsert: false });
      if (uploaded.error) return { error: "Could not upload the category image." };
      stored.push(name);
      category[field] = catalogImagePath(name);
    }
    const result = await auth.rpc("taazivo_save_category", { entry: { ...category, is_active: on(form, "is_active") } });
    if (result.error) return { error: errorMessage(result.error) };
    saved = true;
    refreshCatalog();
    return { success: "Category saved.", imageUrls: mediaFields.map((field) => category[field]) };
  } catch {
    return { error: "Could not save the category. Try again." };
  } finally {
    if (!saved && stored.length) await storage.remove(stored).catch(() => {});
  }
}

export async function assignCategoryProducts(_: State, form: FormData): Promise<State> {
  const auth = await catalogActionAccess();
  if (!auth) return { error: "Catalog access required." };
  const id = value(form, "category_id");
  const add = [...new Set(form.getAll("products"))];
  const remove = [...new Set(form.getAll("remove"))];
  const count=add.length+remove.length;
  if (!isCmsId(id) || !count || count > 250 || ![...add,...remove].every(isCmsId)) {
    return { error: "Change between 1 and 250 assignments." };
  }
  const result = await auth.rpc("taazivo_category_membership", { p_category: id, p_add: add,p_remove:remove });
  if (result.error) return { error: errorMessage(result.error) };
  refreshCatalog();
  return { success: "Category assignments saved." };
}

export async function saveProducts(_: State, form: FormData): Promise<State> {
  const auth = await catalogActionAccess();
  if (!auth) return { error: "Catalog access required." };
  const kind = value(form, "kind");
  const stored: string[] = [];
  let saved = false;
  let imageUrls: string[] | undefined;
  let imageAlt: string[] | undefined;
  let saveRates = false;
  const storage = auth.storage.from(catalogImageBucket);
  try {
    let entries: Record<string, unknown>[];
    if (kind === "availability") {
      const ids = [...new Set(form.getAll("products"))];
      if (!ids.length || ids.some((id) => !isCmsId(id))) return { error: "Select at least one product." };
      const status = value(form, "availability");
      if (!["draft","active","archived"].includes(status)) return { error: "Select a product status." };
      const result = await auth.rpc("taazivo_product_status", { p_ids: ids, p_status: status });
      if (result.error) return { error: errorMessage(result.error) };
      refreshCatalog();
      return { success: `Updated ${result.data} ${result.data === 1 ? "product" : "products"}.` };
    } else if (kind === "csv") {
      const file = form.get("csv");
      if (!(file instanceof File) || !file.size || file.size > 256_000) return { error: "Choose a CSV up to 256 KB." };
      const [rows, known, current] = await Promise.all([
        file.text().then(parseCatalogCsv),
        auth.from("categories").select("id,slug").eq("is_demo", false),
        auth.from("products").select("slug,description,display_name,hindi_name,subcategory,is_seasonal,featured,popular_rank,aliases,seo_title,meta_description").eq("is_demo", false),
      ]);
      if (known.error || current.error) return { error: "The existing catalog could not be loaded." };
      const categories = new Map(known.data.map((category) => [category.slug, category.id]));
      if (new Set(rows.map(({ slug }) => slug)).size !== rows.length) return { error: "The CSV contains duplicate product slugs." };
      const existing = new Map(current.data.map((product) => [product.slug, product]));
      entries = rows.map((row, index) => {
        const category_id = categories.get(row.category);
        if (!validName(row.name ?? "", row.slug ?? "") || !category_id || !["true", "false"].includes(row.active)
          || !["true", "false"].includes(row.seasonal ?? "false") || !["true", "false"].includes(row.featured ?? "false")
          || (row.popular_rank && !/^\d{1,6}$/.test(row.popular_rank))) throw new Error(`Check product and category details on row ${index + 2}.`);
        const previous = existing.get(row.slug);
        const { images: imageColumn, ...metadata } = row;
        const images = imagePaths(imageColumn ?? "");
        if (images.length > catalogImageLimit || !images.every(validImage)) throw new Error(`Check image paths on row ${index + 2}.`);
        return { ...previous, ...metadata, ...(images.length ? { images } : {}), category_id, is_active: row.active === "true",
          is_seasonal: row.seasonal === undefined ? previous?.is_seasonal ?? false : row.seasonal === "true",
          featured: row.featured === undefined ? previous?.featured ?? false : row.featured === "true",
          popular_rank: row.popular_rank || previous?.popular_rank || 99, by_slug: true };
      });
    } else {
      const product = fields(form, ["id", "slug", "name", "display_name", "hindi_name", "aliases", "category_id", "subcategory", "description",
        "popular_rank", "seo_title", "meta_description"]);
      if (!validName(product.name, product.slug) || !isCmsId(product.category_id) || (product.id && !isCmsId(product.id))
        || !/^\d{1,6}$/.test(product.popular_rank)) return { error: "Check the product name, slug, category and display rank." };
      const galleryRaw = value(form, "gallery");
      const gallery: { path?: string; photoIndex?: number; alt: string }[] | null = galleryRaw ? JSON.parse(galleryRaw) : null;
      if (gallery && (!Array.isArray(gallery) || gallery.length > catalogImageLimit ||
          gallery.some((item) => !item || typeof item.alt !== "string" || item.alt.length > 240 ||
            (typeof item.path === "string" ? !item.path || !validImage(item.path) || item.photoIndex !== undefined :
              item.path !== undefined || !Number.isInteger(item.photoIndex) || item.photoIndex! < 0)))) {
        return { error: "Check the image order, URL and alternative text." };
      }
      const images = gallery ? gallery.flatMap(({ path }) => path ? [path] : []) : imagePaths(value(form, "images"));
      const photos = form.getAll("photos").filter((file): file is File => file instanceof File && file.size > 0);
      const indexes = gallery?.flatMap(({ photoIndex }) => photoIndex === undefined ? [] : [photoIndex]);
      if (indexes && (indexes.length !== photos.length || new Set(indexes).size !== photos.length ||
          indexes.some((index) => index >= photos.length) || new Set(images).size !== images.length)) {
        return { error: "The image list contains duplicate or missing photos." };
      }
      if (images.length + photos.length > catalogImageLimit || !images.every(validImage)) {
        return { error: "Use up to 12 photos and valid /images/ paths or HTTPS URLs." };
      }
      if (photos.some(({ type }) => !catalogImageTypes.includes(type)) ||
          photos.reduce((bytes, file) => bytes + file.size, 0) > catalogImageBytes) {
        return { error: "Choose JPG, PNG or WebP photos totalling up to 6 MB." };
      }
      const variants = form.getAll("pack").map((key) => {
        const get = (field: string) => value(form, `pack.${key}.${field}`);
        const id = get("id"), sku = get("sku"), label = get("label"), unit = get("unit"), stock = get("stock"), cost = get("cost");
        const cost_paise = cost ? parsePaise(cost) : null;
        const quantity = Number(get("quantity")), minimum_order = Number(get("minimum_order")), maximum_order = Number(get("maximum_order"));
        const is_active = on(form, `pack.${key}.is_active`);
        if (!id && !sku && !label) return null;
        if ((id && !isCmsId(id)) || !sku || !label || !["g", "kg", "piece", "bunch"].includes(unit) ||
          ![quantity, minimum_order, maximum_order].every(Number.isSafeInteger) || quantity < 1 || quantity > 50000 ||
          minimum_order < 1 || maximum_order < minimum_order || maximum_order > 9999 ||
          (stock && !/^\d{1,9}$/.test(stock)) || (cost && cost_paise === null)) {
          throw new Error(`Check the SKU, quantity, stock and cost for ${label || "the new pack"}.`);
        }
        const rates: Record<string, number | null> = {};
        for (const field of ["market", "selling"]) {
          if (!form.has(`pack.${key}.${field}`)) continue;
          const raw = get(field), old = get("previous_" + field);
          const amount = raw ? parsePaise(raw) : null;
          const previous = old ? Number(old) : null;
          if ((raw && !amount) || (old && !Number.isSafeInteger(previous)) || (field === "selling" && old && !amount)) {
            throw new Error("Check the " + field + " price for " + label + ".");
          }
          if (amount === previous) continue;
          rates[field + "_paise"] = amount;
          rates["previous_" + field] = previous;
          saveRates = true;
        }
        return { id, sku, label, unit, quantity, stock, minimum_order, maximum_order, cost_paise, is_active, ...rates };
      }).filter(Boolean);
      const additional_categories = form.getAll("additional_categories");
      if (variants.length > 40 || !additional_categories.every(isCmsId)) return { error: "Check the pack list and additional categories." };
      for (const photo of photos) {
        const optimized = await optimizeCmsImage(await photo.arrayBuffer(), photo.type).catch(() => null);
        if (!optimized) return { error: `Could not open ${photo.name}. Choose a valid JPG, PNG or WebP photo.` };
        const name = `${randomUUID()}.webp`;
        stored.push(name);
        const upload = await storage.upload(name, optimized.data, { contentType: "image/webp", upsert: false });
        if (upload.error) return { error: "Could not upload the product photos. Try again." };
      }
      const uploadedImages = stored.map(catalogImagePath);
      imageUrls = gallery ? gallery.map(({ path, photoIndex }) => path ?? uploadedImages[photoIndex!]) :
        on(form, "use_upload_as_cover") ? [...uploadedImages, ...images] : [...images, ...uploadedImages];
      if (gallery?.some(({ alt }) => alt.trim())) imageAlt = gallery.map(({ alt }) => alt.trim());
      entries = [{ ...product, variants, images: imageUrls, additional_categories, featured: on(form, "featured"),
        is_active: on(form, "is_active"), is_seasonal: on(form, "is_seasonal") }];
    }
    if (!entries.length || entries.length > 250) return { error: "Submit between 1 and 250 products at a time." };
    const result = saveRates
      ? await auth.rpc("taazivo_save_product_rates", { entry: entries[0], image_alt: imageAlt ?? null })
      : imageAlt
      ? await auth.rpc("taazivo_save_product_with_media", { entry: entries[0], image_alt: imageAlt })
      : await auth.rpc("taazivo_save_products", { entries });
    if (imageAlt && result.error?.code === "PGRST202") return { error: "Apply the catalog media migration to save custom alternative text." };
    if (result.error) return { error: errorMessage(result.error) };
    saved = true;
    refreshCatalog();
    return { success: `Saved ${result.data} ${result.data === 1 ? "product" : "products"}.`, imageUrls };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "The product data could not be read." };
  } finally {
    if (!saved && stored.length) await storage.remove(stored).catch(() => {});
  }
}

export async function changeDailyPricing(day: string, version: number, entries: PriceEntry[], publish: boolean): Promise<State> {
  const auth = await catalogActionAccess();
  if (!auth) return { error: "Catalog access required." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isSafeInteger(version) || version < 0 ||
    !Array.isArray(entries) || entries.length > 1000 || entries.some((row) => !isCmsId(row.variant_id) ||
      !Number.isSafeInteger(row.price_paise) || row.price_paise < 1 || row.price_paise > 100000000)) return { error: "Check the date and entered prices." };
  const result = await auth.rpc("taazivo_change_daily_prices", {
    p_day: day, p_version: version, p_entries: entries, p_publish: publish,
  });
  if (result.error) return { error: errorMessage(result.error) };
  refreshCatalog();
  return { success: publish ? "Prices published for the selected date." : "Price draft saved.", version: Number(result.data) };
}

export async function saveMarketPrice(id: string, value: string, previous: number | null): Promise<State> {
  const auth = await catalogActionAccess();
  if (!auth) return { error: "Catalog access required." };
  if (!isCmsId(id) || typeof value !== "string" || (previous !== null && !Number.isSafeInteger(previous))) {
    return { error: "Invalid pack or market price." };
  }
  const amount = value.trim() ? parsePaise(value.trim()) : null;
  if (value.trim() && !amount) return { error: "Enter a positive amount or clear the field." };
  const { error } = await auth.rpc("taazivo_set_market_price", {
    p_variant: id, p_paise: amount, p_previous: previous,
  });
  if (error) return { error: errorMessage(error) };
  refreshCatalog();
  return { success: amount === null ? "Cleared" : "Saved" };
}
