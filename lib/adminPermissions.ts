export const adminRoles = {
  super_admin: "Super Admin",
  website_manager: "Website Manager",
  product_manager: "Product Manager",
  order_manager: "Order Manager",
  procurement_manager: "Procurement Manager",
  packing_staff: "Packing Staff",
  delivery_agent: "Delivery Agent",
  support_executive: "Support Executive",
} as const;

export type AdminRole = keyof typeof adminRoles;
export const canManageSettings = (role: AdminRole) => role === "super_admin";
export const canReadCatalog = (role: AdminRole) => role === "super_admin" || role === "product_manager";

export function isAdminRole(value: unknown): value is AdminRole {
  return typeof value === "string" && Object.hasOwn(adminRoles, value);
}

export const canEditWebsite = (role: AdminRole) => role === "super_admin" || role === "website_manager";

export const canManageOrders = (role: AdminRole) => role === "super_admin" || role === "order_manager";
export const canManageProcurement = (role: AdminRole) => role === "super_admin" || role === "procurement_manager";
export const canPackOrders = (role: AdminRole) => canManageOrders(role) || role === "packing_staff";
export const canRunDeliveries = (role: AdminRole) => canManageOrders(role) || role === "delivery_agent";

export const canManageFinance = canManageSettings;
export const canManageSupport = (role: AdminRole) => role === "super_admin" || role === "support_executive";
export const canModerateReviews = (role: AdminRole) => canManageSupport(role) || canEditWebsite(role);
