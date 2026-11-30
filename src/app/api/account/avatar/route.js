import { randomUUID } from "crypto";
import { del, put } from "@vercel/blob";
import { NextResponse } from "next/server";
import sharp from "sharp";
import { auth } from "@/lib/auth";
import { getAccountProfile, updateAccountAvatar } from "@/modules/account/account.service";

import { toClientErrorMessage } from "@/lib/apiError";
const MAX_AVATAR_SIZE = 2 * 1024 * 1024;
const MAX_AVATAR_PIXELS = 40_000_000;
const AVATAR_DIMENSION = 256;
const AVATAR_QUALITY = 82;
const allowedImageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

function isUploadFile(value) {
  return value && typeof value === "object" && typeof value.arrayBuffer === "function";
}

export async function POST(request) {
  try {
    const session = await auth();

    if (!session?.user) {
      return NextResponse.json({ ok: false, message: "Unauthorized." }, { status: 401 });
    }

    // Reject obviously oversized bodies before formData() buffers them.
    const contentLength = Number(request.headers.get("content-length") || 0);
    if (contentLength > MAX_AVATAR_SIZE + 64 * 1024) {
      return NextResponse.json(
        { ok: false, message: "Avatar image must be smaller than 2MB." },
        { status: 413 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("avatar");

    if (!isUploadFile(file)) {
      return NextResponse.json({ ok: false, message: "Avatar image is required." }, { status: 400 });
    }

    if (!allowedImageTypes.has(file.type)) {
      return NextResponse.json(
        { ok: false, message: "Only JPG, PNG, and WEBP avatar images are supported." },
        { status: 400 }
      );
    }

    if (file.size >= MAX_AVATAR_SIZE) {
      return NextResponse.json(
        { ok: false, message: "Avatar image must be smaller than 2MB." },
        { status: 400 }
      );
    }

    const previousProfile = await getAccountProfile(session.user.id);

    const bytes = await file.arrayBuffer();
    let optimizedAvatar;

    try {
      optimizedAvatar = await sharp(Buffer.from(bytes), { limitInputPixels: MAX_AVATAR_PIXELS })
        .rotate()
        .resize(AVATAR_DIMENSION, AVATAR_DIMENSION, { fit: "cover", position: "centre" })
        .webp({ quality: AVATAR_QUALITY })
        .toBuffer();
    } catch {
      return NextResponse.json(
        { ok: false, message: "Choose a valid JPG, PNG, or WEBP image." },
        { status: 400 }
      );
    }

    const fileName = `${Date.now()}-${randomUUID()}.webp`;
    const blob = await put(`avatars/${fileName}`, optimizedAvatar, {
      access: "public",
      contentType: "image/webp"
    });
    const avatarUrl = blob.url;

    const user = await updateAccountAvatar(session.user.id, avatarUrl);

    const previousAvatarUrl = previousProfile?.avatarUrl;
    if (previousAvatarUrl && previousAvatarUrl.includes("blob.vercel-storage.com")) {
      try {
        await del(previousAvatarUrl);
      } catch (cleanupError) {
        console.warn("Unable to delete previous avatar blob.", cleanupError);
      }
    }

    return NextResponse.json({ ok: true, data: { avatarUrl, user } }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        message: toClientErrorMessage(error, "Unable to upload avatar.")
      },
      { status: error?.status || 500 }
    );
  }
}
