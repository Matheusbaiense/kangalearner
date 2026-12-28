/** Resolve a question's sign image path, including the legacy `assets/` form. */
export function signSrcFor(sign: string | undefined): string | null {
  if (!sign) return null;
  if (sign.startsWith("/")) return sign;
  const legacySign = sign.match(/^assets\/icons\/signs\/(.+)$/);
  return legacySign ? `/icons/signs/${legacySign[1]}` : null;
}
