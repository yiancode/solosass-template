/**
 * Cloudflare R2 / S3-compatible storage utility.
 * Provides upload, delete, and URL generation.
 */

interface UploadResult {
  key: string;
  url: string;
}

const R2_ACCOUNT_ID = process.env.R2_ACCOUNT_ID ?? "";
const R2_ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID ?? "";
const R2_SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY ?? "";
const R2_BUCKET = process.env.R2_BUCKET || "solosass";
const R2_PUBLIC_URL = (process.env.R2_PUBLIC_URL || "").replace(/\/+$/, "");

/**
 * Generate the R2 endpoint URL.
 */
function getEndpoint(): string {
  return `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;
}

/**
 * Create HMAC-SHA256 signature for AWS S3-compatible auth.
 */
async function hmacSha256(key: BufferSource, message: string): Promise<ArrayBuffer> {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    key,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(message));
}

async function sha256(data: BufferSource | string): Promise<string> {
  const buffer = typeof data === "string" ? new TextEncoder().encode(data) : data;
  const hash = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function getSignatureKey(
  secretKey: string,
  dateStamp: string,
  region: string,
  service: string
): Promise<ArrayBuffer> {
  let key = await hmacSha256(new TextEncoder().encode(`AWS4${secretKey}`), dateStamp);
  key = await hmacSha256(key, region);
  key = await hmacSha256(key, service);
  key = await hmacSha256(key, "aws4_request");
  return key;
}

/**
 * Upload a file to R2.
 */
export async function uploadToR2(
  file: Buffer | ArrayBuffer,
  key: string,
  contentType: string
): Promise<UploadResult> {
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY) {
    throw new Error(
      "R2 storage is not configured. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, and R2_SECRET_ACCESS_KEY."
    );
  }

  const endpoint = getEndpoint();
  const url = `${endpoint}/${R2_BUCKET}/${key}`;
  const now = new Date();
  const dateStamp = `${now.toISOString().replace(/[-:]/g, "").split(".")[0]}Z`;
  const shortDate = dateStamp.slice(0, 8);
  const region = "auto";
  const service = "s3";

  const fileBytes = file instanceof ArrayBuffer ? new Uint8Array(file) : new Uint8Array(file);
  const payloadHash = await sha256(fileBytes);

  const headers: Record<string, string> = {
    Host: `${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    "Content-Type": contentType,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": dateStamp,
  };

  const signedHeaderKeys = Object.keys(headers)
    .map((k) => k.toLowerCase())
    .sort()
    .join(";");

  const canonicalHeaders = Object.keys(headers)
    .map((k) => `${k.toLowerCase()}:${headers[k]}`)
    .sort()
    .join("\n");

  const canonicalRequest = [
    "PUT",
    `/${R2_BUCKET}/${key}`,
    "",
    `${canonicalHeaders}\n`,
    signedHeaderKeys,
    payloadHash,
  ].join("\n");

  const credentialScope = `${shortDate}/${region}/${service}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    dateStamp,
    credentialScope,
    await sha256(canonicalRequest),
  ].join("\n");

  const signingKey = await getSignatureKey(R2_SECRET_ACCESS_KEY, shortDate, region, service);
  const signatureBuffer = await hmacSha256(signingKey, stringToSign);
  const signature = Array.from(new Uint8Array(signatureBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  const authorization = `AWS4-HMAC-SHA256 Credential=${R2_ACCESS_KEY_ID}/${credentialScope}, SignedHeaders=${signedHeaderKeys}, Signature=${signature}`;

  const res = await fetch(url, {
    method: "PUT",
    headers: {
      ...headers,
      Authorization: authorization,
    },
    body: fileBytes,
  });

  if (!res.ok) {
    throw new Error(`R2 upload failed: ${res.status}`);
  }

  const publicUrl = R2_PUBLIC_URL ? `${R2_PUBLIC_URL}/${key}` : url;

  return { key, url: publicUrl };
}

/**
 * Delete a file from R2.
 */
export async function deleteFromR2(key: string): Promise<void> {
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY) {
    throw new Error("R2 storage is not configured.");
  }

  const endpoint = getEndpoint();
  const url = `${endpoint}/${R2_BUCKET}/${key}`;
  const now = new Date();
  const dateStamp = `${now.toISOString().replace(/[-:]/g, "").split(".")[0]}Z`;
  const shortDate = dateStamp.slice(0, 8);
  const region = "auto";
  const service = "s3";

  const payloadHash = await sha256("");

  const headers: Record<string, string> = {
    Host: `${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": dateStamp,
  };

  const signedHeaderKeys = Object.keys(headers)
    .map((k) => k.toLowerCase())
    .sort()
    .join(";");

  const canonicalHeaders = Object.keys(headers)
    .map((k) => `${k.toLowerCase()}:${headers[k]}`)
    .sort()
    .join("\n");

  const canonicalRequest = [
    "DELETE",
    `/${R2_BUCKET}/${key}`,
    "",
    `${canonicalHeaders}\n`,
    signedHeaderKeys,
    payloadHash,
  ].join("\n");

  const credentialScope = `${shortDate}/${region}/${service}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    dateStamp,
    credentialScope,
    await sha256(canonicalRequest),
  ].join("\n");

  const signingKey = await getSignatureKey(R2_SECRET_ACCESS_KEY, shortDate, region, service);
  const signatureBuffer = await hmacSha256(signingKey, stringToSign);
  const signature = Array.from(new Uint8Array(signatureBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  const authorization = `AWS4-HMAC-SHA256 Credential=${R2_ACCESS_KEY_ID}/${credentialScope}, SignedHeaders=${signedHeaderKeys}, Signature=${signature}`;

  const response = await fetch(url, {
    method: "DELETE",
    headers: {
      ...headers,
      Authorization: authorization,
    },
  });
  if (!response.ok && response.status !== 404)
    throw new Error(`R2 delete failed: ${response.status}`);
}

/**
 * Get the public URL for a stored file.
 */
export function getPublicUrl(key: string): string {
  if (R2_PUBLIC_URL) return `${R2_PUBLIC_URL}/${key}`;
  return `${getEndpoint()}/${R2_BUCKET}/${key}`;
}

/**
 * Generate a unique key for file storage.
 */
export function generateStorageKey(prefix: string, filename: string): string {
  const suffix = filename.split(".").pop() ?? "";
  const ext = /^[a-z0-9]{1,10}$/i.test(suffix) ? suffix : "bin";
  const timestamp = Date.now();
  const random = Math.random().toString(36).slice(2, 8);
  return `${prefix}/${timestamp}-${random}.${ext}`;
}
