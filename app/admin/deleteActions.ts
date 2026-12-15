"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { readAdminAccess } from "@/lib/adminData";
import {
  canManageOrders,
  canModerateReviews,
  canReadCatalog,
} from "@/lib/adminPermissions";
import { isCmsId } from "@/lib/cmsModel";

const access = {
  product: canReadCatalog,
  category: canReadCatalog,
  review: canModerateReviews,
  zone: canManageOrders,
  area: canManageOrders,
};
export type DeleteKind = keyof typeof access;

export async function deleteSelection(kind: DeleteKind, ids: string[]) {
  if (
    typeof kind !== "string" ||
    !Object.hasOwn(access, kind) ||
    !Array.isArray(ids) ||
    !ids.length ||
    ids.length > 250 ||
    !ids.every(isCmsId) ||
    new Set(ids).size !== ids.length
  ) {
    return { error: "Choose between 1 and 250 different records." };
  }
  const viewer = await readAdminAccess();
  if (viewer.state !== "staff" || !access[kind](viewer.role, viewer.modules)) {
    return { error: "You do not have permission to delete these records." };
  }
  const { data, error } = await viewer.auth.rpc("taazivo_bulk_delete", {
    p_kind: kind,
    p_ids: ids,
  });
  if (error || data !== ids.length) {
    if (error?.code === "22023") return { error: error.message };
    if (error?.code === "23503")
      return { error: "A selected record is still in use." };
    return { error: "Could not delete this selection. Refresh and try again." };
  }
  if (kind === "category" || kind === "product") {
    revalidateTag("public-catalog");
    revalidatePath("/api/catalog");
    revalidatePath("/categories/[slug]", "page");
    revalidatePath("/products/[slug]", "page");
  }
  if (kind === "zone" || kind === "area") {
    revalidatePath("/admin/delivery-zones");
    revalidatePath("/api/delivery");
    revalidatePath("/checkout");
  }
  if (kind === "review") {
    revalidatePath("/");
    revalidatePath("/farmers");
    revalidatePath("/products/[slug]", "page");
  }
  revalidatePath("/admin", "layout");
  return { error: "" };
}
