import { eq } from "drizzle-orm";
import { type NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { wechatLoginSession } from "@/db/schema/auth";

/**
 * GET /api/wechat/sse?sceneId=xxx
 * Server-Sent Events endpoint. Frontend subscribes to this to get notified
 * when the WeChat QR code is scanned and login is confirmed.
 */
export async function GET(request: NextRequest) {
  const sceneId = request.nextUrl.searchParams.get("sceneId");

  if (!sceneId) {
    return NextResponse.json({ error: "sceneId required" }, { status: 400 });
  }

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();

      const send = (data: object) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
      };

      // Send initial status
      send({ status: "waiting" });

      // Poll every 2 seconds for up to 5 minutes
      const maxPolls = 150; // 150 * 2s = 300s = 5min
      let polls = 0;

      const interval = setInterval(async () => {
        polls++;

        try {
          const [session] = await db
            .select()
            .from(wechatLoginSession)
            .where(eq(wechatLoginSession.id, sceneId));

          if (!session) {
            send({ status: "error", message: "Session not found" });
            clearInterval(interval);
            controller.close();
            return;
          }

          if (session.status === "expired" || new Date() > session.expiresAt) {
            send({ status: "expired" });
            clearInterval(interval);
            controller.close();
            return;
          }

          if (session.status === "confirmed" && session.code) {
            send({ status: "confirmed", loginToken: session.code });
            clearInterval(interval);
            controller.close();
            return;
          }

          if (polls >= maxPolls) {
            send({ status: "timeout" });
            clearInterval(interval);
            controller.close();
          }
        } catch (error) {
          console.error("[WeChat SSE] Poll error:", error);
          send({ status: "error", message: "Internal error" });
          clearInterval(interval);
          controller.close();
        }
      }, 2000);

      // Handle client disconnect
      request.signal.addEventListener("abort", () => {
        clearInterval(interval);
        controller.close();
      });
    },
  });

  return new NextResponse(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no", // Nginx: disable buffering
    },
  });
}
