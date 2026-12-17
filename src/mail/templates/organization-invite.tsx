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

interface OrganizationInviteProps {
  inviterName: string;
  organizationName: string;
  url: string;
  siteName: string;
  expiresInDays: number;
}

export function OrganizationInviteTemplate({
  inviterName,
  organizationName,
  url,
  siteName,
  expiresInDays,
}: OrganizationInviteProps) {
  return (
    <Html>
      <Head />
      <Preview>
        Join {organizationName} on {siteName}
      </Preview>
      <Body style={body}>
        <Container style={container}>
          <Heading style={h1}>Join {organizationName}</Heading>
          <Text style={text}>
            {inviterName} invited you to the {organizationName} workspace on {siteName}. Sign in
            with this email address to accept.
          </Text>
          <Section style={{ textAlign: "center", marginBottom: "24px" }}>
            <Button href={url} style={button}>
              Accept Invite
            </Button>
          </Section>
          <Text style={smallText}>
            This link expires in {expiresInDays} days. If you weren&apos;t expecting it, you can
            safely ignore this email.
          </Text>
          <Hr style={hr} />
          <Text style={footer}>
            {siteName} &middot; If the button doesn&apos;t work, copy and paste this URL into your
            browser: {url}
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
  marginBottom: "24px",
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
