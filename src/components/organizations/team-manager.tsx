"use client";

import { Copy, Loader2, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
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
    try {
      const [memberList, inviteList] = await Promise.all([
        request<Member[]>("GET", membersUrl),
        isAdmin ? request<Invite[]>("GET", invitesUrl) : Promise.resolve([]),
      ]);
      setMembers(memberList);
      setInvites(inviteList);
    } catch (error) {
      setMembers([]);
      toast.error((error as Error).message);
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
    if (!window.confirm(t(isSelf ? "leaveConfirm" : "removeConfirm"))) return;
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

  if (!members) {
    return (
      <div className="flex justify-center py-8">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {isAdmin && (
        <Card>
          <CardHeader>
            <CardTitle>{t("inviteTitle")}</CardTitle>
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
                <SelectTrigger className="sm:w-36" aria-label={t("role")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="member">{t("roles.member")}</SelectItem>
                  <SelectItem value="admin">{t("roles.admin")}</SelectItem>
                </SelectContent>
              </Select>
              <Button type="submit" disabled={busy}>
                {t("invite")}
              </Button>
            </form>

            {inviteUrl && (
              <div className="space-y-1">
                <p className="text-sm text-muted-foreground">{t("inviteLinkHint")}</p>
                <div className="flex items-center gap-2 rounded-md bg-muted px-3 py-2">
                  <code className="flex-1 truncate text-xs">{inviteUrl}</code>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    aria-label={t("copyLink")}
                    onClick={async () => {
                      await navigator.clipboard.writeText(inviteUrl);
                      toast.success(t("copied"));
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </Button>
                </div>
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
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() => revoke(invite.id)}
                    >
                      {t("revoke")}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>{t("members")}</CardTitle>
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
                  className="flex items-center justify-between gap-3 px-4 py-3"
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
                        <SelectTrigger className="h-8 w-28" aria-label={t("role")}>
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
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-destructive hover:text-destructive"
                        aria-label={t(isSelf ? "leave" : "remove")}
                        disabled={busy}
                        onClick={() => remove(member.userId)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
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
