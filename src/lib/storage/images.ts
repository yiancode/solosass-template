import { nanoid } from "nanoid";

const extensions = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/gif", "gif"],
  ["image/webp", "webp"],
]);
const segment = /^[a-zA-Z0-9_-]{1,128}$/;

/** Accept simple application prefixes only. The server owns both user and filename. */
export function imageKey(prefix: unknown, userId: string, type: string) {
  const ext = extensions.get(type);
  if (
    !ext ||
    typeof prefix !== "string" ||
    prefix.length > 255 ||
    !prefix.split("/").every((part) => segment.test(part)) ||
    !segment.test(userId)
  )
    return null;
  return `${prefix}/${userId}/${nanoid()}.${ext}`;
}

/** Cheap signature check, not a full image decoder. */
export function matchesImageType(bytes: Uint8Array, type: string) {
  if (bytes.length < 12) return false;
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));
  switch (type) {
    case "image/png":
      return ascii(0, 8) === "\x89PNG\r\n\x1a\n";
    case "image/jpeg":
      return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
    case "image/gif":
      return ["GIF87a", "GIF89a"].includes(ascii(0, 6));
    case "image/webp":
      return ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP";
    default:
      return false;
  }
}
