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

interface SubscriptionCancelledEmailProps {
  name: string;
  siteName: string;
  siteUrl: string;
  planName: string;
  accessUntil: string; // formatted date string e.g. "April 15, 2025"
}

export function SubscriptionCancelledEmailTemplate({
  name,
  siteName,
  siteUrl,
  planName,
  accessUntil,
}: SubscriptionCancelledEmailProps) {
  return (
    <Html>
      <Head />
      <Preview>Your {siteName} subscription has been cancelled</Preview>
      <Body style={body}>
        <Container style={container}>
          <Heading style={h1}>Subscription Cancelled</Heading>
          <Text style={text}>Hi {name},</Text>
          <Text style={text}>
            We've received your cancellation request for the <strong>{planName}</strong> plan. We're
            sorry to see you go.
          </Text>

          <Section style={infoBox}>
            <Text style={infoTitle}>What happens next</Text>
            <Text style={infoItem}>
              ✦ You'll retain access to all {planName} features until{" "}
              <strong>{accessUntil}</strong>
            </Text>
            <Text style={infoItem}>✦ Your account will revert to the Free plan after that</Text>
            <Text style={infoItem}>✦ Any unused credits will remain in your account</Text>
            <Text style={infoItem}>✦ You won't be charged again</Text>
          </Section>

          <Text style={text}>
            Changed your mind? You can reactivate your subscription anytime before {accessUntil}{" "}
            and continue right where you left off.
          </Text>

          <Section style={{ textAlign: "center", marginBottom: "24px" }}>
            <Button href={`${siteUrl}/settings/billing`} style={button}>
              Reactivate Subscription
            </Button>
          </Section>

          <Text style={smallText}>
            If you cancelled by mistake or have feedback on how we can improve, please reply to this
            email — we'd love to hear from you.
          </Text>
          <Hr style={hr} />
          <Text style={footer}>
            © {new Date().getFullYear()} {siteName} · You received this because you cancelled your
            subscription.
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

const h1: React.CSSProperties = {
  fontSize: "24px",
  fontWeight: "bold",
  color: "#111827",
  marginBottom: "16px",
};

const text: React.CSSProperties = {
  color: "#374151",
  fontSize: "14px",
  lineHeight: "24px",
  marginBottom: "12px",
};

const infoBox: React.CSSProperties = {
  backgroundColor: "#fefce8",
  borderRadius: "8px",
  padding: "16px 20px",
  marginBottom: "20px",
  border: "1px solid #fde68a",
};

const infoTitle: React.CSSProperties = {
  color: "#92400e",
  fontSize: "13px",
  fontWeight: "600",
  marginBottom: "8px",
};

const infoItem: React.CSSProperties = {
  color: "#78350f",
  fontSize: "13px",
  lineHeight: "22px",
  margin: "0 0 4px 0",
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
