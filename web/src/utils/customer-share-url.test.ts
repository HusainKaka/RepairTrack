import { expect, it } from "vitest";
import { customerShareOrigin, customerShareUrl } from "./customer-share-url";
import { buildWhatsAppShare } from "./whatsapp";

it("accepts custom-domain tracking links while staff use the original Vercel app", () => {
  const canonical = "https://repairtrackby.husainitechsolutions.com";
  const old = "https://repair-track-web.vercel.app";
  const trackingUrl = canonical + "/track/" + "a".repeat(43);
  const result = buildWhatsAppShare({ customerName: "Example", phone: "+254712345678", reference: "RT-2026-000001", trackingUrl: customerShareUrl(trackingUrl, old) }, customerShareOrigin(old));
  expect(result.ok).toBe(true);
  expect(result.ok && result.message).toContain(trackingUrl);
  expect(customerShareUrl(old + "/track/" + "a".repeat(43), canonical)).toBe(trackingUrl);
});
it("leaves unrelated and credential-bearing URLs for rejection by the sharing validator", () => {
  for (const value of ["https://evil.example/track/" + "a".repeat(43), "https://user@repair-track-web.vercel.app/track/" + "a".repeat(43)]) {
    expect(customerShareUrl(value, "https://repairtrackby.husainitechsolutions.com")).toBe(value);
  }
});
