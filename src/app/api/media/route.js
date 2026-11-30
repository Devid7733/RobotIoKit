import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { del, list, put } from "@vercel/blob";
import prisma from "@/lib/prisma";
import { randomUUID } from "crypto";
import path from "path";

import { toClientErrorMessage } from "@/lib/apiError";
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB
// Allow a little headroom for multipart boundaries/headers before rejecting on Content-Length.
const MAX_REQUEST_SIZE = MAX_FILE_SIZE + 64 * 1024;
const BLOB_HOST_SUFFIX = ".public.blob.vercel-storage.com";

/**
 * Detects the real image type from the file's magic bytes. The browser-supplied
 * MIME type and file name are client-controlled and must not be trusted.
 * Only raster formats are allowed (no SVG/HTML, which could carry scripts).
 */
function detectImageType(bytes) {
  const startsWith = (signature, offset = 0) =>
    bytes.length >= offset + signature.length &&
    signature.every((byte, index) => bytes[offset + index] === byte);
  const ascii = (text) => Array.from(text, (char) => char.charCodeAt(0));

  if (startsWith([0xff, 0xd8, 0xff])) return { contentType: "image/jpeg", extension: ".jpg" };
  if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { contentType: "image/png", extension: ".png" };
  }
  if (startsWith(ascii("RIFF")) && startsWith(ascii("WEBP"), 8)) {
    return { contentType: "image/webp", extension: ".webp" };
  }
  if (startsWith(ascii("GIF87a")) || startsWith(ascii("GIF89a"))) {
    return { contentType: "image/gif", extension: ".gif" };
  }

  return null;
}

function isManagedUploadUrl(value) {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      url.hostname.endsWith(BLOB_HOST_SUFFIX) &&
      url.pathname.startsWith("/uploads/")
    );
  } catch {
    return false;
  }
}

async function ensureAdmin() {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") {
    return NextResponse.json({ ok: false, message: "Unauthorized." }, { status: 401 });
  }
  return null;
}

function createEmptyUsage() {
  return { inUse: false, products: [], robotKits: [] };
}

async function getUsageMap(urls) {
  const uniqueUrls = Array.from(new Set(urls.filter(Boolean)));
  const usageMap = new Map(uniqueUrls.map((url) => [url, createEmptyUsage()]));

  if (!uniqueUrls.length) return usageMap;

  const [products, robotKits] = await Promise.all([
    prisma.product.findMany({
      where: { imageUrl: { in: uniqueUrls } },
      select: { id: true, name: true, imageUrl: true }
    }),
    prisma.robotKit.findMany({
      where: { image: { in: uniqueUrls } },
      select: { id: true, name: true, image: true }
    })
  ]);

  for (const product of products) {
    const usage = usageMap.get(product.imageUrl);
    if (!usage) continue;
    usage.products.push({ id: product.id, name: product.name });
    usage.inUse = true;
  }

  for (const robotKit of robotKits) {
    const usage = usageMap.get(robotKit.image);
    if (!usage) continue;
    usage.robotKits.push({ id: robotKit.id, name: robotKit.name });
    usage.inUse = true;
  }

  return usageMap;
}

export async function GET() {
  try {
    const unauthorized = await ensureAdmin();
    if (unauthorized) return unauthorized;

    const { blobs } = await list({ prefix: "uploads/" });
    const urls = blobs.map((b) => b.url);
    const usageMap = await getUsageMap(urls);

    const media = blobs.map((blob) => {
      const name = path.basename(blob.pathname);
      const usage = usageMap.get(blob.url) || createEmptyUsage();
      return { name, url: blob.url, ...usage };
    });

    media.sort((a, b) => b.name.localeCompare(a.name));

    return NextResponse.json({ ok: true, data: media });
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: toClientErrorMessage(error, "Unable to load media.") },
      { status: 500 }
    );
  }
}

export async function POST(request) {
  try {
    const unauthorized = await ensureAdmin();
    if (unauthorized) return unauthorized;

    const contentLength = Number(request.headers.get("content-length") || 0);
    if (contentLength > MAX_REQUEST_SIZE) {
      return NextResponse.json(
        { ok: false, message: "Image must be smaller than 5 MB." },
        { status: 413 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json({ ok: false, message: "Image file is required." }, { status: 400 });
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { ok: false, message: "Image must be smaller than 5 MB." },
        { status: 400 }
      );
    }

    const buffer = await file.arrayBuffer();
    const header = new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 16));
    const detectedType = detectImageType(header);

    if (!detectedType) {
      return NextResponse.json(
        { ok: false, message: "Only JPG, PNG, WEBP, and GIF files are supported." },
        { status: 400 }
      );
    }

    // Extension and content type come from the detected bytes, never from file.name/file.type.
    const fileName = `${Date.now()}-${randomUUID()}${detectedType.extension}`;

    const blob = await put(`uploads/${fileName}`, buffer, {
      access: "public",
      contentType: detectedType.contentType
    });

    return NextResponse.json(
      { ok: true, data: { name: fileName, url: blob.url } },
      { status: 201 }
    );
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: toClientErrorMessage(error, "Unable to upload image.") },
      { status: 500 }
    );
  }
}

export async function DELETE(request) {
  try {
    const unauthorized = await ensureAdmin();
    if (unauthorized) return unauthorized;

    const { searchParams } = new URL(request.url);
    const url = searchParams.get("url");
    const force = searchParams.get("force") === "1";

    if (!url || !isManagedUploadUrl(url)) {
      return NextResponse.json({ ok: false, message: "Valid media URL is required." }, { status: 400 });
    }

    const usageMap = await getUsageMap([url]);
    const usage = usageMap.get(url) || createEmptyUsage();

    if (usage.inUse && !force) {
      return NextResponse.json(
        {
          ok: false,
          message: "This image is currently used by existing products or robot kits.",
          data: usage
        },
        { status: 409 }
      );
    }

    await del(url);

    return NextResponse.json({ ok: true, message: "Media deleted." });
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: toClientErrorMessage(error, "Unable to delete media.") },
      { status: 500 }
    );
  }
}
