import { eq } from "drizzle-orm";
import { type NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { user } from "@/db/schema/auth";
import { auth } from "@/lib/auth";
import { uploadToR2 } from "@/lib/storage";
import { imageKey, matchesImageType } from "@/lib/storage/images";

const MAX_SIZE_BYTES = 2 * 1024 * 1024; // 2MB
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

export async function POST(request: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const formData = await request.formData();
    const file = formData.get("file");

    if (!file || typeof file === "string") {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    if (!ALLOWED_TYPES.includes(file.type)) {
      return NextResponse.json(
        { error: "Invalid file type. Only JPEG, PNG, WebP, and GIF are allowed." },
        { status: 400 }
      );
    }

    if (file.size > MAX_SIZE_BYTES) {
      return NextResponse.json({ error: "File too large. Maximum size is 2MB." }, { status: 400 });
    }

    const key = imageKey("avatars", session.user.id, file.type);
    if (!key) return NextResponse.json({ error: "Invalid image path" }, { status: 400 });
    const buffer = Buffer.from(await file.arrayBuffer());
    if (!matchesImageType(buffer, file.type))
      return NextResponse.json({ error: "Image format mismatch" }, { status: 400 });
    const { url } = await uploadToR2(buffer, key, file.type);
    // Update user image in DB
    await db.update(user).set({ image: url }).where(eq(user.id, session.user.id));

    return NextResponse.json({ url });
  } catch {
    console.error("[Avatar Upload] Error");
    return NextResponse.json({ error: "Upload failed" }, { status: 500 });
  }
}
