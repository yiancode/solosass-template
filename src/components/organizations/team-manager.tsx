"use client";

import { Loader2, UserPlus, UsersRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { CopyLink } from "@/components/growth/copy-link";
import { RemoveDialog } from "@/components/shared/remove-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { OrganizationRole } from "@/db/schema/organizations";
import {
  canChangeRole,
  canRemoveMember,
  hasRole,
  ORGANIZATION_ROLES,
} from "@/lib/organizations/policy";
import { setActiveWorkspace } from "./active-workspace";
import { useOrganizationRequest } from "./use-organization-request";

interface Member {
  userId: string;
  name: string | null;
  email: string;
  role: OrganizationRole;
}

interface Invite {
  id: string;
  email: string;
  role: "admin" | "member";
  expiresAt: string;
}

export function TeamManager({
  organizationId,
  currentUserId,
  role,
}: {
  organizationId: string;
  currentUserId: string;
  role: OrganizationRole;
}) {
  const t = useTranslations("team");
  const common = useTranslations("common");
  const [failure, setFailure] = useState("");
  const format = useFormatter();
  const router = useRouter();
  const request = useOrganizationRequest();
  const isAdmin = hasRole(role, "admin");
  const membersUrl = `/api/organizations/${organizationId}/members`;
  const invitesUrl = `/api/organizations/${organizationId}/invites`;

  const [members, setMembers] = useState<Member[] | null>(null);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"admin" | "member">("member");
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);

  const load = useCallback(async () => {
    setFailure("");
    try {
      const [memberList, inviteList] = await Promise.all([
        request<Member[]>("GET", membersUrl),
        isAdmin ? request<Invite[]>("GET", invitesUrl) : Promise.resolve([]),
      ]);
      setMembers(memberList);
      setInvites(inviteList);
    } catch (error) {
      setFailure((error as Error).message);
    }
  }, [request, membersUrl, invitesUrl, isAdmin]);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const handleInvite = (event: FormEvent) => {
    event.preventDefault();
    return run(async () => {
      const invite = await request<{ inviteUrl: string }>("POST", invitesUrl, {
        email,
        role: inviteRole,
      });
      setInviteUrl(invite.inviteUrl);
      setEmail("");
      toast.success(t("invited"));
      await load();
    });
  };

  const changeRole = (userId: string, next: OrganizationRole) =>
    run(async () => {
      await request("PATCH", membersUrl, { userId, role: next });
      toast.success(t("roleUpdated"));
      if (userId === currentUserId) router.refresh();
      await load();
    });

  const remove = (userId: string) => {
    const isSelf = userId === currentUserId;
    return run(async () => {
      await request("DELETE", membersUrl, { userId });
      if (isSelf) {
        setActiveWorkspace(null);
        router.refresh();
      } else {
        await load();
      }
    });
  };

  const revoke = (inviteId: string) =>
    run(async () => {
      await request("DELETE", invitesUrl, { inviteId });
      await load();
    });

  if (failure && !members)
    return (
      <div role="alert" className="empty-panel">
        {failure}
        <Button onClick={() => void load()}>{common("retry")}</Button>
      </div>
    );
  if (!members) {
    return (
      <div className="surface flex justify-center py-8">
        <output className="sr-only">{common("loading")}</output>
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {failure && (
        <div role="alert" className="surface flex items-center justify-between gap-3 p-4 text-sm">
          {failure}
          <Button variant="outline" onClick={() => void load()}>
            {common("retry")}
          </Button>
        </div>
      )}
      {isAdmin && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserPlus className="size-4 text-brand" />
              {t("inviteTitle")}
            </CardTitle>
            <CardDescription>{t("inviteDesc")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleInvite} className="flex flex-col gap-2 sm:flex-row">
              <Input
                type="email"
                required
                aria-label={t("email")}
                placeholder={t("emailPlaceholder")}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
              <Select
                value={inviteRole}
                onValueChange={(value) => setInviteRole(value as "admin" | "member")}
              >
                <SelectTrigger
                  className="w-full sm:w-36 data-[size=default]:h-10"
                  aria-label={t("role")}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="member">{t("roles.member")}</SelectItem>
                  <SelectItem value="admin">{t("roles.admin")}</SelectItem>
                </SelectContent>
              </Select>
              <Button type="submit" disabled={busy || !email.trim()}>
                {t("invite")}
              </Button>
            </form>

            {inviteUrl && (
              <div className="space-y-1">
                <p className="text-sm text-muted-foreground">{t("inviteLinkHint")}</p>
                <CopyLink value={inviteUrl} label={t("copyLink")} />
              </div>
            )}

            {invites.length > 0 && (
              <ul className="divide-y rounded-lg border">
                {invites.map((invite) => (
                  <li key={invite.id} className="flex items-center justify-between gap-2 px-4 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm">{invite.email}</p>
                      <p className="text-xs text-muted-foreground">
                        {t(`roles.${invite.role}`)} ·{" "}
                        {t("expires", {
                          date: format.dateTime(new Date(invite.expiresAt), {
                            dateStyle: "medium",
                          }),
                        })}
                      </p>
                    </div>
                    <RemoveDialog
                      title={t("revoke")}
                      description={t("revokeConfirm", { email: invite.email })}
                      disabled={busy}
                      onConfirm={() => revoke(invite.id)}
                    />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UsersRound className="size-4 text-brand" />
            {t("members")}
          </CardTitle>
          <CardDescription>{t("memberCount", { count: members.length })}</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="divide-y rounded-lg border">
            {members.map((member) => {
              const isSelf = member.userId === currentUserId;
              const assignable = ORGANIZATION_ROLES.filter((next) =>
                canChangeRole(role, member.role, next)
              );
              return (
                <li
                  key={member.userId}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {member.name || member.email}
                      {isSelf && <span className="text-muted-foreground"> ({t("you")})</span>}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">{member.email}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {assignable.length > 0 ? (
                      <Select
                        value={member.role}
                        disabled={busy}
                        onValueChange={(next) =>
                          changeRole(member.userId, next as OrganizationRole)
                        }
                      >
                        <SelectTrigger
                          className="data-[size=default]:h-10 w-28"
                          aria-label={t("role")}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {assignable.map((next) => (
                            <SelectItem key={next} value={next}>
                              {t(`roles.${next}`)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <Badge variant="secondary">{t(`roles.${member.role}`)}</Badge>
                    )}
                    {canRemoveMember(role, member.role, isSelf) && (
                      <RemoveDialog
                        title={t(isSelf ? "leave" : "remove")}
                        description={
                          isSelf
                            ? t("leaveConfirm")
                            : t("removeConfirm", { name: member.name || member.email })
                        }
                        disabled={busy}
                        onConfirm={() => remove(member.userId)}
                      />
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
