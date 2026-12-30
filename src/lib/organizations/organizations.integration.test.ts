import assert from "node:assert/strict";
import test from "node:test";
import { eq, inArray } from "drizzle-orm";
import { nanoid } from "nanoid";
import { db } from "@/db";
import { user } from "@/db/schema/auth";
import { organization } from "@/db/schema/organizations";
import { referralEvent } from "@/db/schema/referrals";
import { getBalance } from "@/lib/ai/credits";
import {
  attributeSignup,
  getOrCreateReferralCode,
  getReferralOverview,
  recordReferralConversion,
  rewardReferral,
} from "@/lib/growth/referrals";
import {
  acceptInvite,
  createInvite,
  createOrganization,
  listMembers,
  listOrganizations,
  removeMember,
  requireOrgRole,
  revokeInvite,
  updateMemberRole,
} from "./index";

const shouldRun = process.env.RUN_DB_INTEGRATION_TESTS === "1" && !!process.env.DATABASE_URL;

async function createUsers(count: number) {
  const users = Array.from({ length: count }, () => {
    const id = `itest_${nanoid()}`;
    return { id, name: "Test", email: `${id}@example.test`.toLowerCase(), emailVerified: true };
  });
  await db.insert(user).values(users);
  return users;
}

const withCode = (code: string) => (error: unknown) => (error as { code?: string }).code === code;

test("workspace membership lifecycle", { skip: !shouldRun }, async (t) => {
  const users = await createUsers(3);
  const [owner, guest, outsider] = users;
  t.after(() =>
    db.delete(user).where(
      inArray(
        user.id,
        users.map((u) => u.id)
      )
    )
  );
  const org = await createOrganization(owner.id, "Test Org");
  t.after(() => db.delete(organization).where(eq(organization.id, org.id)));

  await assert.rejects(requireOrgRole(org.id, outsider.id), withCode("not_found"));

  const invite = { organizationId: org.id, invitedBy: owner.id, role: "member" } as const;
  const old = await createInvite({ ...invite, email: guest.email });
  await assert.rejects(revokeInvite(org.id, old.invite.id, outsider.id), withCode("forbidden"));
  await revokeInvite(org.id, old.invite.id, owner.id);
  await assert.rejects(acceptInvite(old.token, guest), withCode("invite_invalid"));
  const first = await createInvite({ ...invite, email: guest.email.toUpperCase() });
  const second = await createInvite({ ...invite, email: guest.email });
  await assert.rejects(acceptInvite(first.token, guest), withCode("invite_invalid"));
  await assert.rejects(acceptInvite(second.token, outsider), withCode("invite_wrong_email"));
  await assert.rejects(
    acceptInvite(second.token, { ...guest, emailVerified: false }),
    withCode("invite_wrong_email")
  );
  await acceptInvite(second.token, guest);
  await assert.rejects(acceptInvite(second.token, guest), withCode("invite_invalid"));
  await assert.rejects(createInvite({ ...invite, email: guest.email }), withCode("already_member"));
  assert.equal((await listOrganizations(guest.id))[0].role, "member");
  await assert.rejects(requireOrgRole(org.id, guest.id, "admin"), withCode("forbidden"));

  const change = (actorId: string, targetId: string, role: "owner" | "admin" | "member") =>
    updateMemberRole({ organizationId: org.id, actorId, targetId, role });
  await assert.rejects(change(guest.id, guest.id, "admin"), withCode("forbidden"));
  await assert.rejects(change(owner.id, owner.id, "member"), withCode("last_owner"));

  // Two owners leaving at the same moment must not leave the workspace without one.
  await change(owner.id, guest.id, "owner");
  const results = await Promise.allSettled(
    [owner.id, guest.id].map((id) =>
      removeMember({ organizationId: org.id, actorId: id, targetId: id })
    )
  );
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  const members = await listMembers(org.id);
  assert.deepEqual(
    members.map((m) => m.role),
    ["owner"]
  );
});

test("referral funnel rewards each step once", { skip: !shouldRun }, async (t) => {
  const users = await createUsers(2);
  const [referrer, friend] = users;
  t.after(() =>
    db.delete(user).where(
      inArray(
        user.id,
        users.map((u) => u.id)
      )
    )
  );
  const { code } = await getOrCreateReferralCode(referrer.id);
  assert.equal((await getOrCreateReferralCode(referrer.id)).code, code);

  await attributeSignup(referrer.id, `referral_code=${code}`); // self-referral is ignored
  await attributeSignup(friend.id, `a=1; referral_code=${code}`);
  await attributeSignup(friend.id, `referral_code=${code}`);
  assert.equal(await getBalance(referrer.id), 0);

  await Promise.all([rewardReferral(friend.id), rewardReferral(friend.id)]);
  assert.equal(await getBalance(referrer.id), 100);
  assert.equal(await getBalance(friend.id), 50);

  const payment = { listPriceCents: 1900, paidCents: 1900, currency: "usd" };
  await Promise.all([
    recordReferralConversion(friend.id, payment),
    recordReferralConversion(friend.id, payment),
  ]);
  const overview = await getReferralOverview(referrer.id);
  assert.equal(overview.signups, 1);
  assert.equal(overview.conversions, 1);
  assert.equal(overview.commissionCents, 380);
  assert.equal(overview.rewardCredits, 100);
  const events = await db
    .select()
    .from(referralEvent)
    .where(eq(referralEvent.referrerId, referrer.id));
  assert.equal(events.length, 1);
  assert.equal(events[0].status, "converted");
});

test(
  "workspace quota holds under concurrent creates and invitations require a current admin",
  { skip: !shouldRun },
  async (t) => {
    const [owner, guest] = await createUsers(2);
    t.after(async () => {
      await db.delete(organization).where(eq(organization.createdBy, owner.id));
      await db.delete(user).where(inArray(user.id, [owner.id, guest.id]));
    });
    const result = await Promise.allSettled(
      Array.from({ length: 12 }, (_, n) => createOrganization(owner.id, `Test ${n}`))
    );
    const list = await listOrganizations(owner.id);
    assert.equal(list.length, 10);
    assert.equal(
      result.filter((r) => r.status === "rejected" && withCode("limit_reached")(r.reason)).length,
      2
    );
    await assert.rejects(
      createInvite({
        organizationId: list[0].id,
        invitedBy: guest.id,
        email: "test@example.test",
        role: "member",
      }),
      withCode("forbidden")
    );
  }
);
