"use client";
import { thumbnailImage } from "@/lib/thumbnailImage";

import { useEffect, useState } from "react";
import type { NrcsCloudinaryAsset } from "./NrcsCloudinaryPicker";

type Term = { id: string; name: string };
type Image = NrcsCloudinaryAsset & { categoryIds?: string[]; tagIds?: string[] };
type Filters = { q: string; category: string; tag: string };
type Upload = { id: number; file: File; status: "Queued" | "Uploading" | "Uploaded" | "Failed"; error?: string };
const emptyFilters = { q: "", category: "", tag: "" };
const button = "rounded border border-neutral-300 bg-white px-3 py-2 text-sm font-semibold disabled:opacity-50";
const field = "rounded border border-neutral-300 px-3 py-2 text-sm";
const imageTitle = (asset: Image) => asset.display_name || asset.filename || asset.public_id;

async function cloudinaryJson(url: string, init?: RequestInit) {
  const response = await fetch(url, { ...init, cache: "no-store" });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error || "Cloudinary request failed.");
  return data;
}

export default function NrcsGraphicsLibrary({ district, categories, tags, canUpload, canManage }: {
  district: string; categories: Term[]; tags: Term[]; canUpload: boolean; canManage: boolean;
}) {
  const [filters, setFilters] = useState(emptyFilters);
  const [applied, setApplied] = useState(emptyFilters);
  const [images, setImages] = useState<Image[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [uploading, setUploading] = useState(false);
  const [editing, setEditing] = useState<Image | null>(null);

  async function load(next: Filters, nextCursor?: string) {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ district, ...next });
      if (nextCursor) params.set("cursor", nextCursor);
      const data = await cloudinaryJson(`/api/cloudinary/assets?${params}`);
      setImages((previous) => nextCursor ? [...previous, ...data.assets] : data.assets);
      setCursor(data.nextCursor);
      setApplied(next);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Unable to load images.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(emptyFilters); }, []);

  async function uploadBatch(batch: Upload[]) {
    setUploading(true);
    for (const item of batch) {
      const update = (status: Upload["status"], error?: string) => {
        setUploads((current) => current.map((entry) => entry.id === item.id ? { ...entry, status, error } : entry));
      };
      update("Uploading");
      try {
        const auth = await cloudinaryJson("/api/cloudinary/signature", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ upload: true, folder: "krtr/uploads", fileName: item.file.name }),
        });
        const body = new FormData();
        for (const [key, value] of Object.entries(auth.parameters)) body.set(key, String(value));
        body.set("api_key", auth.apiKey);
        body.set("signature", auth.signature);
        body.set("file", item.file);
        const response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(auth.cloudName)}/image/upload`, { method: "POST", body });
        const image = await response.json();
        if (!response.ok || !image.secure_url) throw new Error(image.error?.message || "Upload failed.");
        if (!applied.q && !applied.category && !applied.tag) {
          setImages((previous) => [{ ...image, id: image.asset_id }, ...previous.filter((entry) => entry.public_id !== image.public_id)]);
        }
        update("Uploaded");
      } catch (failure) {
        update("Failed", failure instanceof Error ? failure.message : "Upload failed.");
      }
    }
    setUploading(false);
  }

  return <section aria-label="Cloudinary image library" className="grid gap-4">
    <h2 className="text-xl font-semibold">Cloudinary Images</h2>
    {canUpload && <div className="grid gap-2 rounded border bg-white p-4">
      <label className="grid gap-2 text-sm font-semibold">Bulk upload images
        <input type="file" multiple accept="image/*" disabled={uploading || loading} onChange={(event) => {
          const batch = Array.from(event.currentTarget.files || [], (file, id): Upload => ({ id, file, status: "Queued" }));
          event.currentTarget.value = "";
          if (batch.length) { setUploads(batch); void uploadBatch(batch); }
        }} />
      </label>
      {!!uploads.length && <ul aria-live="polite" className="grid gap-1 text-sm">
        {uploads.map((item) => <li key={item.id}>{item.file.name} · {item.status}{item.error && ` — ${item.error}`}</li>)}
      </ul>}
      {!uploading && uploads.some((item) => item.status === "Failed") && <button type="button" className={`${button} justify-self-start`} onClick={() => void uploadBatch(uploads.filter((item) => item.status === "Failed"))}>Retry failed uploads</button>}
    </div>}
    <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => { event.preventDefault(); void load(filters); }}>
      <label className="grid gap-1 text-sm">Search image names
        <input type="search" className={field} value={filters.q} onChange={(event) => setFilters({ ...filters, q: event.target.value })} maxLength={150} />
      </label>
      <label className="grid gap-1 text-sm">Category
        <select className={field} value={filters.category} onChange={(event) => setFilters({ ...filters, category: event.target.value })}>
          <option value="">All categories</option>{categories.map((term) => <option key={term.id} value={term.id}>{term.name}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-sm">Tag
        <select className={field} value={filters.tag} onChange={(event) => setFilters({ ...filters, tag: event.target.value })}>
          <option value="">All tags</option>{tags.map((term) => <option key={term.id} value={term.id}>{term.name}</option>)}
        </select>
      </label>
      <button className={button} disabled={loading || uploading}>Search</button>
    </form>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {loading && <p role="status">Loading images…</p>}
    {!loading && !error && !images.length && <p>No matching images found.</p>}
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
      {images.map((image) => <article key={image.public_id} className="grid content-start gap-2 rounded border bg-white p-2">
        <img {...thumbnailImage(image.secure_url, "(min-width: 1024px) 240px, 320px", [224, 448, 640])} alt="" loading="lazy" className="aspect-video w-full rounded bg-neutral-100 object-contain" />
        <h3 className="break-words text-sm font-semibold">{imageTitle(image)}</h3>
        <p className="text-xs text-neutral-600">{[...categories.filter((term) => image.categoryIds?.includes(term.id)), ...tags.filter((term) => image.tagIds?.includes(term.id))].map((term) => term.name).join(", ")}</p>
        {canManage && image.id && image.id !== image.public_id && <button type="button" className={button} onClick={() => setEditing(image)}>Edit title and taxonomy</button>}
      </article>)}
    </div>
    {cursor && <button type="button" disabled={loading || uploading} className={`${button} justify-self-start`} onClick={() => void load(applied, cursor)}>Load more</button>}
    {editing && <ImageEditor image={editing} district={district} categories={categories} tags={tags} close={() => setEditing(null)} saved={(patch) => {
      setImages((previous) => previous.map((image) => image.public_id === editing.public_id ? { ...image, ...patch } : image));
      setEditing(null);
    }} />}
  </section>;
}

function ImageEditor({ image, district, categories, tags, close, saved }: {
  image: Image; district: string; categories: Term[]; tags: Term[]; close: () => void; saved: (patch: Partial<Image>) => void;
}) {
  const [title, setTitle] = useState(imageTitle(image).replace(/\//g, " ").slice(0, 180));
  const [categoryId, setCategoryId] = useState(image.categoryIds?.[0] || "");
  const [tagIds, setTagIds] = useState(image.tagIds || []);
  const [tagSearch, setTagSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  return <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4">
    <form role="dialog" aria-modal="true" aria-label="Edit image title and taxonomy" className="grid max-h-[90vh] w-full max-w-lg gap-4 overflow-auto rounded bg-white p-5" onKeyDown={(event) => {
      if (event.key === "Escape" && !saving) close();
    }} onSubmit={async (event) => {
      event.preventDefault();
      setSaving(true);
      setError("");
      try {
        saved(await cloudinaryJson("/api/cloudinary/assets", {
          method: "PATCH", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ assetId: image.id, district, title, categoryId: categoryId || null, tagIds }),
        }));
      } catch (failure) {
        setError(failure instanceof Error ? failure.message : "Unable to save image.");
      } finally { setSaving(false); }
    }}>
      <h2 className="text-lg font-semibold">Edit image title and taxonomy</h2>
      <label className="grid gap-1 text-sm">Title<input autoFocus required maxLength={180} className={field} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
      <label className="grid gap-1 text-sm">Category<select className={field} value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
        <option value="">No category</option>
        {categoryId && !categories.some((term) => term.id === categoryId) && <option value={categoryId}>Unavailable category</option>}
        {categories.map((term) => <option key={term.id} value={term.id}>{term.name}</option>)}
      </select></label>
      <fieldset className="grid gap-2">
        <legend className="text-sm font-semibold">Tags · {tagIds.length} selected</legend>
        <input type="search" aria-label="Find tags" className={field} value={tagSearch} onChange={(event) => setTagSearch(event.target.value)} />
        <div className="grid max-h-44 gap-1 overflow-auto rounded border p-2">
          {tags.filter((term) => term.name.toLowerCase().includes(tagSearch.toLowerCase())).map((term) => <label key={term.id} className="flex gap-2 text-sm">
            <input type="checkbox" checked={tagIds.includes(term.id)} onChange={(event) => setTagIds(event.target.checked ? [...tagIds, term.id] : tagIds.filter((id) => id !== term.id))} />{term.name}
          </label>)}
          {tagIds.filter((id) => !tags.some((term) => term.id === id)).map((id) => <label key={id} className="flex gap-2 text-sm">
            <input type="checkbox" checked onChange={() => setTagIds(tagIds.filter((tag) => tag !== id))} />Unavailable tag
          </label>)}
        </div>
      </fieldset>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex gap-2">
        <button className={button} disabled={saving}>{saving ? "Saving…" : "Save changes"}</button>
        <button type="button" className={button} disabled={saving} onClick={close}>Cancel</button>
      </div>
    </form>
  </div>;
}
