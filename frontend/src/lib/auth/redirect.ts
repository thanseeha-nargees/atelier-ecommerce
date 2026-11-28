/**
 * Validates a redirect query parameter to ensure it stays within the ATELIER origin.
 */
export function getSafeRedirectPath(
  rawRedirect: string | null,
  fallback = "/products",
): string {
  if (!rawRedirect) return fallback;
  const trimmed = rawRedirect.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return fallback;
  }
  return trimmed;
}
