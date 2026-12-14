"use client";

import { useState } from "react";
import { Phase6Form } from "@/components/Phase6Form";
import { blogCategories, type BlogBlock, type BlogPost } from "@/lib/blogArticles";
import { MediaPicker } from "./MediaPicker";
import { saveBlog } from "./phase6Actions";

const blockLabels = { h2: "Heading", p: "Paragraph", ul: "Bulleted list", quote: "Quote" };
type EditorBlock = BlogBlock & { key: number };

export function BlogEditor({ post, images, articles }: {
  post: BlogPost | null; images: { path: string; label: string }[]; articles: { slug: string; title: string }[];
}) {
  const [blocks, setBlocks] = useState<EditorBlock[]>((post?.blocks ?? [{ type: "p", text: "" }] as BlogBlock[])
    .map((block, key) => ({ ...block, key })));
  const [nextKey, setNextKey] = useState(blocks.length);
  const [image, setImage] = useState(post?.image ?? images[0]?.path ?? "");
  const publishAt = post?.publish_at ? new Date(Date.parse(post.publish_at) + 330 * 60000).toISOString().slice(0, 16) : "";
  const change = (key: number, patch: Partial<BlogBlock>) => setBlocks((list) => list.map((block) => block.key === key ? { ...block, ...patch } : block));
  function move(index: number, offset: number) {
    const next = [...blocks];
    const destination = index + offset;
    [next[index], next[destination]] = [next[destination], next[index]];
    setBlocks(next);
  }
  return <Phase6Form action={saveBlog.bind(null, post?.slug ?? null)} label="Save post" className="phase-fields blog-editor">
    <div className="phase-filter">
      <label>Title<input name="title" required maxLength={150} defaultValue={post?.title} /></label>
      <label>Slug<input name="slug" required maxLength={120} pattern="[a-z0-9]+(-[a-z0-9]+)*" defaultValue={post?.slug} /></label>
      <label>Category<select name="category" defaultValue={post?.category}>{blogCategories.map((category) => <option key={category}>{category}</option>)}</select></label>
      <label>Author<input name="author" maxLength={100} required defaultValue={post?.author ?? "Taazivo"} /></label>
    </div>
    <input type="hidden" name="image" value={image} />
    <div className="cms-controls"><b>Featured image</b>
      <MediaPicker images={images.map(({ path, label }) => ({ value: path, src: path, title: label, collection: "Blog" }))}
        onSelect={({ value }) => setImage(value)} /></div>
    {image && <img className="phase-blog-preview" src={image} alt="" />}
    <label>Image description<input name="alt" required maxLength={200} defaultValue={post?.alt} /></label>
    <label>Excerpt<textarea name="description" required maxLength={500} rows={2} defaultValue={post?.description} /></label>
    <fieldset className="phase-blocks"><legend>Article content</legend>
      {blocks.map((block, index) => <div className="phase-content-block" key={block.key}>
        <div className="phase-block-toolbar">
          <label>Block {index + 1}<select name="block_type" value={block.type} onChange={(event) => change(block.key, { type: event.target.value as BlogBlock["type"] })}>
            {Object.entries(blockLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select></label>
          <button type="button" disabled={index === 0} aria-label={`Move block ${index + 1} up`} onClick={() => move(index, -1)}>↑</button>
          <button type="button" disabled={index === blocks.length - 1} aria-label={`Move block ${index + 1} down`} onClick={() => move(index, 1)}>↓</button>
          <button type="button" disabled={blocks.length <= 1} onClick={() => setBlocks((list) => list.filter(({ key }) => key !== block.key))}>Remove</button>
        </div>
        <label>{block.type === "ul" ? "One list item per line" : blockLabels[block.type]}
          <textarea name="block_text" value={block.text} onChange={(event) => change(block.key, { text: event.target.value })}
            maxLength={5000} required rows={block.type === "h2" ? 1 : 3} />
        </label>
      </div>)}
      <button type="button" disabled={blocks.length >= 40} onClick={() => {
        setBlocks((list) => [...list, { key: nextKey, type: "p", text: "" }]);
        setNextKey(nextKey + 1);
      }}>Add content block</button>
    </fieldset>
    <label>Tags, separated by commas<input name="tags" maxLength={300} defaultValue={post?.tags.join(", ")} /></label>
    <fieldset className="phase-blocks"><legend>Related articles</legend><div className="phase-article-options">
      {articles.filter((other) => other.slug !== post?.slug).map((other) => <label key={other.slug} className="phase-check">
        <input type="checkbox" name="related" value={other.slug} defaultChecked={post?.related.includes(other.slug)} />{other.title}
      </label>)}
    </div></fieldset>
    <label>SEO title<input name="seo_title" maxLength={150} defaultValue={post?.seo_title} /></label>
    <label>Meta description<textarea name="seo_description" maxLength={300} defaultValue={post?.seo_description} rows={2} /></label>
    <label>Status<select name="status" defaultValue={post?.status ?? "draft"}>
      <option value="draft">Draft</option><option value="scheduled">Scheduled</option><option value="published">Published</option>
    </select></label>
    <label>Scheduled time (IST)<input name="publish_at" type="datetime-local" defaultValue={publishAt} /></label>
    <label className="phase-check"><input type="checkbox" name="featured" defaultChecked={post?.featured} />Featured post</label>
  </Phase6Form>;
}
