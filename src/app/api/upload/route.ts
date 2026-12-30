import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { uploadToR2 } from "@/lib/storage";
import { imageKey, matchesImageType } from "@/lib/storage/images";

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"];

export async function POST(req: Request) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const formData = await req.formData();
    const file = formData.get("file");
    const prefix = formData.get("prefix") ?? "uploads";

    if (!file || typeof file === "string") {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: `File too large. Max size is ${MAX_FILE_SIZE / 1024 / 1024}MB.` },
        { status: 400 }
      );
    }

    if (!ALLOWED_TYPES.includes(file.type)) {
      return NextResponse.json(
        { error: `Invalid file type. Allowed: ${ALLOWED_TYPES.join(", ")}` },
        { status: 400 }
      );
    }

    const key = imageKey(prefix, session.user.id, file.type);
    if (!key) return NextResponse.json({ error: "Invalid image path" }, { status: 400 });
    const buffer = Buffer.from(await file.arrayBuffer());
    if (!matchesImageType(buffer, file.type))
      return NextResponse.json({ error: "Image format mismatch" }, { status: 400 });
    const result = await uploadToR2(buffer, key, file.type);

    return NextResponse.json({
      url: result.url,
      key: result.key,
    });
  } catch {
    console.error("[Upload] Error");
    return NextResponse.json({ error: "Upload failed" }, { status: 500 });
  }
}
