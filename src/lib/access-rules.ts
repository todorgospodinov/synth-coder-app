export const MIN_PASSWORD_LENGTH = 8;

export function hasAdminClaim(claims: unknown): boolean {
  if (!claims || typeof claims !== "object" || !("app_metadata" in claims)) return false;
  const meta = claims.app_metadata;
  return !!meta && typeof meta === "object" && "is_admin" in meta && meta.is_admin === true;
}

/** Add the owner constraint before reading a task; public SELECT is not edit access. */
export function scopeOwnedTask<T extends { eq: (column: string, value: string) => T }>(query: T, userId: string, claims: unknown): T {
  return hasAdminClaim(claims) ? query : query.eq("author_id", userId);
}