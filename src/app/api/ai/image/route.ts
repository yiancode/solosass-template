import { createOpenAI } from "@ai-sdk/openai";
import { experimental_generateImage as generateImage } from "ai";
import { nanoid } from "nanoid";
import { type NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { aiUsageLog } from "@/db/schema/ai";
import { deductCredits, getBalance } from "@/lib/ai/credits";
import { auth } from "@/lib/auth";
import { checkRateLimit, rateLimitHeaders } from "@/lib/rate-limit";

const IMAGE_CREDITS = 20; // 20 credits per image generation

export async function POST(request: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = session.user.id;

    // Rate limit: 5 image generations per minute
    const rateResult = await checkRateLimit(`ai-image:${userId}`, {
      maxRequests: 5,
      windowSeconds: 60,
    });
    if (!rateResult.success) {
      return NextResponse.json(
        { error: "Too many requests. Please slow down." },
        { status: 429, headers: rateLimitHeaders(rateResult, 5) }
      );
    }
    const { prompt, size = "1024x1024" } = await request.json();

    if (!prompt) {
      return NextResponse.json({ error: "Prompt is required" }, { status: 400 });
    }

    // Check credits
    const balance = await getBalance(userId);
    if (balance < IMAGE_CREDITS) {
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
    const imageUrl =
      result.image.base64 || result.image.uint8Array
        ? `data:image/png;base64,${Buffer.from(result.image.uint8Array || []).toString("base64")}`
        : null;

    // Deduct credits
    await deductCredits(userId, IMAGE_CREDITS, `Image generation: DALL-E 3`);

    // Log usage
    await db.insert(aiUsageLog).values({
      id: nanoid(),
      userId,
      model: "dall-e-3",
      feature: "image",
      creditsCharged: IMAGE_CREDITS,
      latencyMs,
    });

    return NextResponse.json({
      url: imageUrl,
      creditsUsed: IMAGE_CREDITS,
    });
  } catch (error) {
    console.error("[AI Image] Error:", error);
    return NextResponse.json({ error: "Image generation failed" }, { status: 500 });
  }
}
