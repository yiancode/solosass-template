export function isChatOwnedByUser(
  chat: { userId: string } | null | undefined,
  userId: string
): boolean {
  return !!chat && chat.userId === userId;
}

/** Do not charge for an empty, interrupted or rejected text completion. */
export function usableCompletion(text: string, reason: string) {
  return text.trim().length > 0 && (reason === "stop" || reason === "length" || reason === "other");
}

/** SDKs can report an error followed by finish, or close without either callback. */
export function oncePerStream() {
  let final: Promise<void> | undefined;
  return (action: () => Promise<void>) => {
    final ??= Promise.resolve().then(action);
    return final;
  };
}
