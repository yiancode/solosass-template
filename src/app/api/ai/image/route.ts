import { experimental_generateImage as generateImage } from "ai";
import { nanoid } from "nanoid";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { siteConfig } from "@/config/site.config";
import { db } from "@/db";
import { aiUsageLog } from "@/db/schema/ai";
import { type CreditHold, getBalance, holdCredits, settleCredits } from "@/lib/ai/credits";
import { IMAGE_SIZES } from "@/lib/ai/image-sizes";
import { getImageModel } from "@/lib/ai/providers";
import { auth } from "@/lib/auth";
import { isFeatureEnabled } from "@/lib/features";
import { rateLimitHeaders, reserveRateLimit } from "@/lib/rate-limit";

export const maxDuration = 120;

const RATE_LIMIT = { maxRequests: 5, windowSeconds: 60 };

const requestSchema = z.object({
  prompt: z.string().trim().min(1).max(4000),
  size: z.enum(IMAGE_SIZES).default("1024x1024"),
});

export async function POST(request: NextRequest) {
  if (!isFeatureEnabled("aiImage")) {
    return NextResponse.json({ error: "AI image generation is disabled" }, { status: 404 });
  }
  const { model, quality, credits } = siteConfig.ai.image;
  let releaseRateLimit = () => {};
  let hold: CreditHold | null = null;

  try {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;

    const parsed = requestSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid prompt or size" }, { status: 400 });
    }
    const { prompt, size } = parsed.data;

    const rateResult = await reserveRateLimit(`ai-image:${userId}`, RATE_LIMIT);
    releaseRateLimit = rateResult.release;
    if (!rateResult.success) {
      return NextResponse.json(
        { error: "Too many requests. Please slow down." },
        { status: 429, headers: rateLimitHeaders(rateResult, RATE_LIMIT.maxRequests) }
      );
    }

    // Take the credits before paying the model cost.
    try {
      hold = await holdCredits(userId, credits, `Image generation: ${model}`);
    } catch (error) {
      releaseRateLimit();
      if (!(error instanceof Error) || !error.message.includes("Insufficient credits")) {
        throw error;
      }
      const balance = await getBalance(userId);
      return NextResponse.json(
        { error: "Insufficient credits", creditsRequired: credits, balance },
        { status: 402 }
      );
    }

    const startTime = Date.now();
    const { image } = await generateImage({
      model: getImageModel(model),
      prompt,
      size,
      providerOptions: { openai: { quality } },
    });
    const data = image.base64;
    if (!data) throw new Error("No image data");
    const delivered = hold;
    hold = null; // delivered, so a failure below must not refund it
    await settleCredits(delivered, credits, "Image generation").catch(() => {
      console.error("[AI Image] Finalization failed", delivered.id);
    });

    try {
      await db.insert(aiUsageLog).values({
        id: nanoid(),
        userId,
        model,
        feature: "image",
        creditsCharged: credits,
        latencyMs: Date.now() - startTime,
      });
    } catch (error) {
      console.error("[AI Image] Failed to log usage:", error);
    }

    return NextResponse.json({
      url: `data:image/png;base64,${data}`,
      creditsUsed: credits,
    });
  } catch (error) {
    console.error("[AI Image] Error:", error);
    releaseRateLimit();
    if (hold) {
      await settleCredits(hold, 0, "Image generation failed").catch((cause) =>
        console.error("[AI Image] Failed to release credits:", cause)
      );
    }
    return NextResponse.json({ error: "Image generation failed" }, { status: 500 });
  }
}
