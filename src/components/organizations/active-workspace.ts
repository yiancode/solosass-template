const COOKIE = "active_org";
const ONE_YEAR = 365 * 24 * 60 * 60;

/** Remember the selected workspace. The server re-checks membership whenever it reads this. */
export function setActiveWorkspace(id: string | null) {
  const value = id ? encodeURIComponent(id) : "";
  // biome-ignore lint/suspicious/noDocumentCookie: the Cookie Store API is not in all browsers yet
  document.cookie = `${COOKIE}=${value}; Path=/; Max-Age=${id ? ONE_YEAR : 0}; SameSite=Lax`;
}
