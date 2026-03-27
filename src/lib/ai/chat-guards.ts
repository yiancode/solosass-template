export function isChatOwnedByUser(
  chat: { userId: string } | null | undefined,
  userId: string
): boolean {
  return !!chat && chat.userId === userId;
}
