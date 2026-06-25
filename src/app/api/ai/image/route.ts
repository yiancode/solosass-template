import { createOpenAI } from "@ai-sdk/openai";
import { experimental_generateImage as generateImage } from "ai";
import { nanoid } from "nanoid";
import { type NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { aiUsageLog } from "@/db/schema/ai";
import { deductCredits, getBalance, refundCredits } from "@/lib/ai/credits";
import { auth } from "@/lib/auth";
import { rateLimitHeaders, reserveRateLimit } from "@/lib/rate-limit";

const IMAGE_CREDITS = 20; // 20 credits per image generation

export async function POST(request: NextRequest) {
  const requestId = nanoid();
  let releaseRateLimit = () => {};
  let creditsReserved = false;
  let userId: string | null = null;

  const refundReservation = async (reason: string) => {
    if (!creditsReserved || !userId) return;
    creditsReserved = false;
    await refundCredits(userId, IMAGE_CREDITS, reason, `ai-image-refund:${userId}:${requestId}`);
  };

  try {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    userId = session.user.id;
    const { prompt, size = "1024x1024" } = await request.json();

    if (!prompt) {
      return NextResponse.json({ error: "Prompt is required" }, { status: 400 });
    }

    // Rate limit: 5 image generations per minute
    const rateResult = await reserveRateLimit(`ai-image:${userId}`, {
      maxRequests: 5,
      windowSeconds: 60,
    });
    releaseRateLimit = rateResult.release;
    if (!rateResult.success) {
      return NextResponse.json(
        { error: "Too many requests. Please slow down." },
        { status: 429, headers: rateLimitHeaders(rateResult, 5) }
      );
    }

    // Reserve credits before paying the model cost.
    try {
      await deductCredits(userId, IMAGE_CREDITS, "Image generation reserved: DALL-E 3");
      creditsReserved = true;
    } catch (error) {
      releaseRateLimit();
      if (!(error instanceof Error) || !error.message.includes("Insufficient credits")) {
        throw error;
      }
      const balance = await getBalance(userId);
      return NextResponse.json(
        { error: "Insufficient credits", creditsRequired: IMAGE_CREDITS, balance },
        { status: 402 }
      );
    }

    // Generate image
    const openai = createOpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const startTime = Date.now();

    const result = await generateImage({
      model: openai.image("dall-e-3"),
      prompt,
      size: size as "1024x1024" | "1792x1024" | "1024x1792",
    });

    const latencyMs = Date.now() - startTime;
    const imageBase64 =
      result.image.base64 ??
      (result.image.uint8Array ? Buffer.from(result.image.uint8Array).toString("base64") : null);
    const imageUrl = imageBase64 ? `data:image/png;base64,${imageBase64}` : null;

    if (!imageUrl) {
      await refundReservation("Refund for image generation with empty image response");
      releaseRateLimit();
      return NextResponse.json({ error: "Image generation failed" }, { status: 502 });
    }

    // Log usage
    await db.insert(aiUsageLog).values({
      id: nanoid(),
      userId,
      model: "dall-e-3",
      feature: "image",
      creditsCharged: IMAGE_CREDITS,
      latencyMs,
    });

    releaseRateLimit();
    return NextResponse.json({
      url: imageUrl,
      creditsUsed: IMAGE_CREDITS,
    });
  } catch (error) {
    console.error("[AI Image] Error:", error);
    releaseRateLimit();
    await refundReservation("Refund for failed image generation");
    return NextResponse.json({ error: "Image generation failed" }, { status: 500 });
  }
}
