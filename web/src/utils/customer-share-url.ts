const canonicalOrigin = "https://repairtrackby.husainitechsolutions.com";
const repairTrackOrigins = new Set([canonicalOrigin, "https://repair-track-web.vercel.app"]);

/** Preserve bearer paths while normalizing links between the two deployed web origins. */
export function customerShareUrl(value: string | undefined, currentOrigin: string): string | undefined {
  if (!value || !repairTrackOrigins.has(currentOrigin)) return value;
  try {
    const url = new URL(value);
    if (!repairTrackOrigins.has(url.origin) || url.username || url.password) return value;
    // Validation of the capability path remains in buildWhatsAppShare.
    url.hostname = new URL(canonicalOrigin).hostname;
    return url.href;
  } catch {
    return value;
  }
}

export function customerShareOrigin(currentOrigin: string): string {
  return repairTrackOrigins.has(currentOrigin) ? canonicalOrigin : currentOrigin;
}
