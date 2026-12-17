import { index, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { user } from "./auth";

export type OrganizationRole = "owner" | "admin" | "member";

/**
 * Organizations — workspaces that group users, roles and billing.
 */
export const organization = pgTable("organization", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const organizationMember = pgTable(
  "organization_member",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: text("role").$type<OrganizationRole>().notNull().default("member"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => ({
    orgUserIdx: uniqueIndex("organization_member_org_user_idx").on(
      table.organizationId,
      table.userId
    ),
    userIdIdx: index("organization_member_user_id_idx").on(table.userId),
  })
);

export const organizationInvite = pgTable(
  "organization_invite",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    email: text("email").notNull(), // stored lowercase
    role: text("role").$type<Exclude<OrganizationRole, "owner">>().notNull().default("member"),
    // SHA-256 of the invite token; the plaintext only ever exists in the invite link
    tokenHash: text("token_hash").notNull().unique(),
    invitedBy: text("invited_by").references(() => user.id, { onDelete: "set null" }),
    expiresAt: timestamp("expires_at").notNull(),
    acceptedAt: timestamp("accepted_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => ({
    orgEmailIdx: uniqueIndex("organization_invite_org_email_idx").on(
      table.organizationId,
      table.email
    ),
  })
);
