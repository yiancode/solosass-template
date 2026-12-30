import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { siteConfig } from "@/config/site.config";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const title = searchParams.get("title") || siteConfig.name;
  const description = searchParams.get("description") || siteConfig.description;

  const solo = siteConfig.name === "SoloSaaS";
  const logo = await readFile(
    join(process.cwd(), "public", "brand", solo ? "signature-dark.svg" : "peak.svg"),
    "base64"
  );
  return new ImageResponse(
    <div
      style={{
        height: "100%",
        width: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#0d1529",
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "40px 80px",
          textAlign: "center",
        }}
      >
        <div
          style={{
            fontSize: 64,
            fontWeight: 800,
            color: "#ffffff",
            lineHeight: 1.1,
            marginBottom: 20,
            maxWidth: 900,
          }}
        >
          {title}
        </div>
        <div
          style={{
            fontSize: 28,
            fontWeight: 400,
            color: "rgba(255, 255, 255, 0.7)",
            maxWidth: 700,
            lineHeight: 1.4,
          }}
        >
          {description}
        </div>
        <div
          style={{
            marginTop: 40,
            display: "flex",
            alignItems: "center",
            gap: 12,
          }}
        >
          {/* biome-ignore lint/performance/noImgElement: ImageResponse renders embedded assets without a browser. */}
          <img
            width={solo ? 222 : 40}
            height={40}
            alt={solo ? siteConfig.name : ""}
            src={`data:image/svg+xml;base64,${logo}`}
          />
          {!solo && (
            <span style={{ fontSize: 24, fontWeight: 700, color: "#ffffff" }}>
              {siteConfig.name}
            </span>
          )}
        </div>
      </div>
    </div>,
    {
      width: 1200,
      height: 630,
    }
  );
}
