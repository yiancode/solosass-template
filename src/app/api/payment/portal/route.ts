import { eq } from "drizzle-orm";
import { type NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { user } from "@/db/schema/auth";
import { auth } from "@/lib/auth";
import { getPaymentProvider } from "@/lib/payment";
import { parseProvider } from "@/lib/payment/checkout-guards";
import { CUSTOMER_ID_FIELD } from "@/lib/payment/customers";
import { resolvePaymentAppUrl } from "@/lib/payment/http";

export async function POST(request: NextRequest) {
  try {
    const appUrl = resolvePaymentAppUrl();
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const provider = parseProvider(body.provider ?? "stripe");
    if (!provider) {
      return NextResponse.json({ error: "Invalid payment provider" }, { status: 400 });
    }

    const [appUser] = await db.select().from(user).where(eq(user.id, session.user.id));
    const customerId = appUser?.[CUSTOMER_ID_FIELD[provider]];
    if (!customerId) {
      return NextResponse.json({ error: "No billing account found" }, { status: 404 });
    }

    const { url } = await getPaymentProvider(provider).createPortalSession({
      customerId,
      returnUrl: `${appUrl}/settings/billing`,
    });
    return NextResponse.json({ url });
  } catch (error) {
    console.error("[Portal] Error:", error);
    return NextResponse.json({ error: "Failed to open billing portal" }, { status: 500 });
  }
}
