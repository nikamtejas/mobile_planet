'use client';

import { useState } from 'react';
import { ImagePlus, X } from 'lucide-react';
import { catalogAdminApi } from '@/lib/client-api';
import type { ProductImage } from '@mobile-planet/types';

/**
 * Downscale (to ≤ maxDim on the long edge) and re-encode as WebP in the browser
 * before upload, so we store small, fast-loading assets. Falls back to the
 * original file for vector/animated formats or if anything goes wrong.
 */
async function compressImage(file: File, maxDim = 1600, quality = 0.82): Promise<File> {
  if (
    !file.type.startsWith('image/') ||
    file.type === 'image/svg+xml' ||
    file.type === 'image/gif'
  ) {
    return file;
  }
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const w = Math.round(bitmap.width * scale);
    const h = Math.round(bitmap.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/webp', quality),
    );
    // Keep the original if compression didn't actually help.
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, '') + '.webp', { type: 'image/webp' });
  } catch {
    return file;
  }
}

async function uploadFile(file: File): Promise<ProductImage> {
  const optimized = await compressImage(file);
  const r = await catalogAdminApi.upload(optimized);
  const img: ProductImage = { url: r.data.url };
  if (r.data.width) img.width = r.data.width;
  if (r.data.height) img.height = r.data.height;
  return img;
}

/** Single-image uploader bound to a URL string (banners, logos, hero images…). */
export function ImageUpload({
  value,
  onChange,
  label = 'image',
}: {
  value?: string | undefined;
  onChange: (url: string | undefined) => void;
  label?: string;
}) {
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setErr(null);
    try {
      const img = await uploadFile(file);
      onChange(img.url);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-input px-3 py-2 text-sm hover:bg-muted">
        <ImagePlus className="h-4 w-4" aria-hidden />
        {uploading ? 'Uploading…' : value ? `Change ${label}` : `Add ${label}`}
        <input
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            void pick(file);
          }}
        />
      </label>
      {value && (
        <span className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={value} alt="" className="h-12 w-12 rounded border border-border object-cover" />
          <button
            type="button"
            onClick={() => onChange(undefined)}
            aria-label="Remove image"
            className="absolute -right-1.5 -top-1.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-destructive text-destructive-foreground"
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      )}
      {err && <span className="text-xs text-destructive">{err}</span>}
    </div>
  );
}

/** Multi-image manager bound to a ProductImage[] (product galleries). */
export function ProductImagesField({
  images,
  onChange,
  alt,
}: {
  images: ProductImage[];
  onChange: (images: ProductImage[]) => void;
  alt?: string;
}) {
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setErr(null);
    try {
      const img = await uploadFile(file);
      if (alt?.trim()) img.alt = alt.trim();
      onChange([...images, img]);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {images.map((im, i) => (
          <span key={`${im.url}-${i}`} className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={im.url} alt={im.alt ?? ''} className="h-16 w-16 rounded-lg border border-border object-cover" />
            <button
              type="button"
              onClick={() => onChange(images.filter((_, j) => j !== i))}
              aria-label="Remove image"
              className="absolute -right-1.5 -top-1.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-destructive text-destructive-foreground"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        <label className="inline-flex h-16 w-16 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-input text-[10px] text-muted-foreground hover:bg-muted">
          <ImagePlus className="h-4 w-4" aria-hidden />
          {uploading ? '…' : 'Add'}
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              void pick(file);
            }}
          />
        </label>
      </div>
      {err && <span className="text-xs text-destructive">{err}</span>}
    </div>
  );
}
