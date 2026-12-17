import { handlePaymentWebhook } from "@/lib/payment/webhook-handler";

export function POST(request: Request) {
  return handlePaymentWebhook("stripe", request);
}
