import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Preview,
  Section,
  Text,
} from "@react-email/components";
import type * as React from "react";

interface PurchaseSuccessEmailProps {
  name: string;
  siteName: string;
  siteUrl: string;
  planName: string;
  credits: number;
  amount: string; // e.g. "$19.00"
  interval?: "monthly" | "yearly" | "one-time";
}

export function PurchaseSuccessEmailTemplate({
  name,
  siteName,
  siteUrl,
  planName,
  credits,
  amount,
  interval = "one-time",
}: PurchaseSuccessEmailProps) {
  const isSubscription = interval !== "one-time";
  const intervalLabel = interval === "yearly" ? "year" : "month";

  return (
    <Html>
      <Head />
      <Preview>
        Payment confirmed – {String(credits)} credits added to your {siteName} account
      </Preview>
      <Body style={body}>
        <Container style={container}>
          <Section style={iconSection}>
            <Text style={checkIcon}>✓</Text>
          </Section>
          <Heading style={h1}>Payment Confirmed</Heading>
          <Text style={text}>Hi {name},</Text>
          <Text style={text}>
            Thank you for your purchase! Your payment has been processed successfully.
          </Text>

          {/* Order summary */}
          <Section style={summaryBox}>
            <Text style={summaryTitle}>Order Summary</Text>
            <Section style={summaryRow}>
              <Text style={summaryLabel}>Plan</Text>
              <Text style={summaryValue}>{planName}</Text>
            </Section>
            <Section style={summaryRow}>
              <Text style={summaryLabel}>Credits Added</Text>
              <Text style={summaryValue}>{credits.toLocaleString()} credits</Text>
            </Section>
            <Section style={summaryRow}>
              <Text style={summaryLabel}>Amount</Text>
              <Text style={summaryValue}>
                {amount}
                {isSubscription ? ` / ${intervalLabel}` : ""}
              </Text>
            </Section>
          </Section>

          {isSubscription && (
            <Text style={smallText}>
              Your subscription will automatically renew each {intervalLabel}. You can manage your
              subscription anytime from your account settings.
            </Text>
          )}

          <Section style={{ textAlign: "center", marginBottom: "24px" }}>
            <Button href={`${siteUrl}/dashboard`} style={button}>
              Start Using Your Credits
            </Button>
          </Section>

          <Text style={smallText}>
            Questions about your purchase? Reply to this email and we'll be happy to help.
          </Text>
          <Hr style={hr} />
          <Text style={footer}>
            © {new Date().getFullYear()} {siteName} · This receipt was sent to confirm your
            purchase.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

const body: React.CSSProperties = {
  fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  backgroundColor: "#f9fafb",
};

const container: React.CSSProperties = {
  maxWidth: "560px",
  margin: "40px auto",
  backgroundColor: "#ffffff",
  borderRadius: "8px",
  padding: "40px",
  border: "1px solid #e5e7eb",
};

const iconSection: React.CSSProperties = {
  textAlign: "center",
  marginBottom: "16px",
};

const checkIcon: React.CSSProperties = {
  display: "inline-block",
  width: "48px",
  height: "48px",
  lineHeight: "48px",
  backgroundColor: "#22c55e",
  borderRadius: "50%",
  color: "#ffffff",
  fontSize: "24px",
  fontWeight: "bold",
  textAlign: "center",
};

const h1: React.CSSProperties = {
  fontSize: "24px",
  fontWeight: "bold",
  color: "#111827",
  marginBottom: "16px",
  textAlign: "center",
};

const text: React.CSSProperties = {
  color: "#374151",
  fontSize: "14px",
  lineHeight: "24px",
  marginBottom: "12px",
};

const summaryBox: React.CSSProperties = {
  backgroundColor: "#f9fafb",
  borderRadius: "8px",
  padding: "16px 20px",
  marginBottom: "20px",
  border: "1px solid #e5e7eb",
};

const summaryTitle: React.CSSProperties = {
  color: "#111827",
  fontSize: "13px",
  fontWeight: "600",
  marginBottom: "12px",
  borderBottom: "1px solid #e5e7eb",
  paddingBottom: "8px",
};

const summaryRow: React.CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  marginBottom: "6px",
};

const summaryLabel: React.CSSProperties = {
  color: "#6b7280",
  fontSize: "13px",
  margin: "0",
};

const summaryValue: React.CSSProperties = {
  color: "#111827",
  fontSize: "13px",
  fontWeight: "500",
  margin: "0",
};

const button: React.CSSProperties = {
  backgroundColor: "#000000",
  color: "#ffffff",
  borderRadius: "6px",
  padding: "12px 24px",
  fontSize: "14px",
  fontWeight: "600",
  textDecoration: "none",
  display: "inline-block",
};

const smallText: React.CSSProperties = {
  color: "#6b7280",
  fontSize: "12px",
  lineHeight: "20px",
};

const hr: React.CSSProperties = {
  borderColor: "#e5e7eb",
  margin: "24px 0",
};

const footer: React.CSSProperties = {
  color: "#9ca3af",
  fontSize: "11px",
  lineHeight: "18px",
};
