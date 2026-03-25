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

interface WelcomeEmailProps {
  name: string;
  siteName: string;
  siteUrl: string;
  credits: number;
}

export function WelcomeEmailTemplate({ name, siteName, siteUrl, credits }: WelcomeEmailProps) {
  return (
    <Html>
      <Head />
      <Preview>Welcome to {siteName} – you're all set!</Preview>
      <Body style={body}>
        <Container style={container}>
          <Heading style={h1}>Welcome to {siteName}! 🎉</Heading>
          <Text style={text}>Hi {name},</Text>
          <Text style={text}>
            Your account is ready. We've added <strong>{credits} free credits</strong> to your
            account to get you started.
          </Text>
          <Section style={highlightBox}>
            <Text style={highlightTitle}>What you can do now:</Text>
            <Text style={highlightItem}>✦ Chat with AI models (GPT-4o, Claude, Gemini)</Text>
            <Text style={highlightItem}>✦ Generate images with AI</Text>
            <Text style={highlightItem}>✦ Upgrade anytime for more credits</Text>
          </Section>
          <Section style={{ textAlign: "center", marginBottom: "24px" }}>
            <Button href={`${siteUrl}/dashboard`} style={button}>
              Go to Dashboard
            </Button>
          </Section>
          <Text style={smallText}>
            If you have any questions, just reply to this email — we're always happy to help.
          </Text>
          <Hr style={hr} />
          <Text style={footer}>
            © {new Date().getFullYear()} {siteName} · You received this because you signed up at{" "}
            {siteUrl}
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

const highlightBox: React.CSSProperties = {
  backgroundColor: "#f0fdf4",
  borderRadius: "8px",
  padding: "16px 20px",
  marginBottom: "24px",
  border: "1px solid #bbf7d0",
};

const highlightTitle: React.CSSProperties = {
  color: "#166534",
  fontSize: "13px",
  fontWeight: "600",
  marginBottom: "8px",
};

const highlightItem: React.CSSProperties = {
  color: "#166534",
  fontSize: "13px",
  lineHeight: "22px",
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
