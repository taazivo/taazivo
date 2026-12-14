export const catalogImageBucket = "taazivo-catalog-images";
export const catalogImageLimit = 12;
export const catalogImageBytes = 6 * 1024 * 1024;
export const catalogImageTypes = ["image/jpeg", "image/png", "image/webp"];

export const catalogImagePath = (name: string) => `/images/catalog/${name}`;
