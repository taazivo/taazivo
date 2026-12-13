import "server-only";

import sharp from "sharp";
import { DOMParser } from "@xmldom/xmldom";

const elements = new Set(["svg","g","path","rect","circle","ellipse","line","polyline","polygon","title","desc"]);
const attributes = new Set(["xmlns","viewBox","width","height","x","y","x1","y1","x2","y2","cx","cy","r","rx","ry","d","points",
  "fill","fill-opacity","fill-rule","stroke","stroke-width","stroke-linecap","stroke-linejoin","stroke-opacity","opacity","transform","preserveAspectRatio"]);

function validateSvg(bytes: Buffer) {
  if (bytes.length > 256 * 1024) throw new Error("SVG exceeds size limit");
  const xml = bytes.toString("utf8");
  if (/<!|<\?/.test(xml)) throw new Error("XML declarations are not allowed");
  const dom = new DOMParser({ onError: () => { throw new Error("Invalid SVG document"); } }).parseFromString(xml, "image/svg+xml");
  const root = dom.documentElement;
  if (!root || root.localName !== "svg" || root.namespaceURI !== "http://www.w3.org/2000/svg") throw new Error("Invalid SVG root");
  const nodes = root.getElementsByTagName("*");
  if (nodes.length > 1000) throw new Error("SVG is too complex");
  for (const node of [root, ...Array.from(nodes)]) {
    if (node.namespaceURI !== root.namespaceURI || !elements.has(node.localName ?? "")) throw new Error("Unsupported SVG element");
    for (const attribute of Array.from(node.attributes)) {
      if (!attributes.has(attribute.name) || /url\s*\(|javascript:|data:/i.test(attribute.value)) throw new Error("Unsupported SVG attribute");
    }
  }
}

export async function optimizeCmsImage(buffer: ArrayBuffer, mime: string) {
  if (!["image/png","image/jpeg","image/webp","image/svg+xml"].includes(mime)) throw new Error("Unsupported image type");
  const bytes = Buffer.from(buffer);
  if (mime === "image/svg+xml") validateSvg(bytes);
  const decoder = sharp(bytes, { limitInputPixels: 24_000_000, failOn: "error" });
  const info = await decoder.metadata();
  const formats: Record<string,string> = { "image/png":"png", "image/jpeg":"jpeg", "image/webp":"webp", "image/svg+xml":"svg" };
  if (info.format !== formats[mime] || (info.pages ?? 1) !== 1) throw new Error("Unsupported image content");
  return decoder.rotate().resize({ width: 1920, height: 1920, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 86 }).toBuffer({ resolveWithObject: true });
}
