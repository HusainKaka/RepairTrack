import { htsSocial } from "../../lib/hts-brand.js";
import { googleReviewUrl } from "../../lib/google-review.js";

const escapeHtml = (value: string | number | null | undefined): string => String(value ?? "")
  .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");

interface CustomerEmailInput {
  business: { name: string; email: string; phone: string; address: string; city: string };
  logoCid?: string;
  hts?: boolean;
  hideSocials?: boolean;
  customerName: string;
  reference: string;
  title: string;
  statusLabel: string;
  message: string;
  details: Array<{ label: string; value: string }>;
  actionUrl?: string;
  actionLabel?: string;
  reviewUrl?: string | null;
}

/** Logos are trusted inline attachments, never arbitrary remote fetch URLs. All content is escaped. */
export function renderCustomerEmail(input: CustomerEmailInput): { html: string; text: string } {
  if (input.hts) return renderHtsEmail(input);
  const logo = input.logoCid
    ? `<img src="cid:${escapeHtml(input.logoCid)}" width="150" alt="${escapeHtml(input.business.name)}" style="display:block;max-width:150px;max-height:120px;object-fit:contain">`
    : `<div style="font-size:22px;font-weight:800;color:#2563eb">${escapeHtml(input.business.name)}</div>`;
  const details = input.details.map(({ label, value }) => `<tr><td style="padding:8px 0;color:#475569">${escapeHtml(label)}</td><td style="padding:8px 0;text-align:right;font-weight:700">${escapeHtml(value)}</td></tr>`).join("");
  const reviewUrl = googleReviewUrl(input.reviewUrl);
  const review = reviewUrl ? `<p style="line-height:1.6;color:#334155">Thank you for choosing ${escapeHtml(input.business.name)}. You are welcome to share an honest review of your experience.</p><p><a href="${escapeHtml(reviewUrl)}" rel="noopener noreferrer">Leave a Google review</a></p>` : "";
  const action = (input.actionUrl ? `<p style="text-align:center;margin:28px 0"><a href="${escapeHtml(input.actionUrl)}" style="display:inline-block;background:#2563eb;color:#fff;text-decoration:none;font-weight:700;padding:13px 24px;border-radius:9px">${escapeHtml(input.actionLabel ?? "View ticket")}</a></p>` : "") + review;
  const html = `<!doctype html><html><body style="margin:0;background:#f1f5f9;font-family:Arial,sans-serif;color:#0f172a"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:28px 12px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;background:#fff;border-radius:16px;overflow:hidden"><tr><td style="padding:24px 30px;background:#eff6ff">${logo}</td></tr><tr><td style="padding:30px"><div style="display:inline-block;padding:6px 10px;border-radius:999px;background:#dbeafe;color:#1d4ed8;font-size:12px;font-weight:700">${escapeHtml(input.statusLabel)}</div><h1 style="font-size:26px;margin:18px 0 8px">${escapeHtml(input.title)} ${escapeHtml(input.reference)}</h1><p style="line-height:1.6;color:#334155">Hello ${escapeHtml(input.customerName)},</p><p style="line-height:1.6;color:#334155">${escapeHtml(input.message)}</p><table role="presentation" width="100%" style="margin:24px 0;border-top:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0">${details}</table>${action}<p style="font-size:13px;line-height:1.5;color:#475569">For assistance, contact ${escapeHtml(input.business.phone)} or ${escapeHtml(input.business.email)}.<br>${escapeHtml(input.business.address)}, ${escapeHtml(input.business.city)}</p></td></tr><tr><td style="padding:18px 30px;background:#eff6ff;color:#334155;font-size:12px">This message contains customer-visible information only. Keep private tracking links confidential.</td></tr></table></td></tr></table></body></html>`;
  const text = `${input.statusLabel}\n\nHello ${input.customerName},\n\n${input.message}\n\n${input.title}: ${input.reference}\n${input.details.map(detail => `${detail.label}: ${detail.value}`).join("\n")}${input.actionUrl ? `\n${input.actionLabel ?? "View ticket"}: ${input.actionUrl}` : ""}\n\nContact ${input.business.name}: ${input.business.phone} / ${input.business.email}`;
  return { html, text: text + (reviewUrl ? `\n\nThank you for choosing ${input.business.name}. You are welcome to share an honest review of your experience.\nLeave a Google review: ${reviewUrl}` : "") };
}

interface RepairEmailInput {
  business: CustomerEmailInput["business"];
  logoCid?: string;
  hts?: boolean;
  hideSocials?: boolean;
  customerName: string;
  reference: string;
  device: string;
  dateReceived: Date;
  trackingUrl: string;
  statusLabel: string;
  message: string;
  amountDue?: number;
  currency: string;
  reviewUrl?: string | null;
}

export function renderRepairEmail(input: RepairEmailInput): { html: string; text: string } {
  return renderCustomerEmail({ ...input, title: input.hts ? (input.statusLabel === "REPAIR RECEIVED" ? "Repair received" : "Repair update") : "Repair", details: [{ label: "Device", value: input.device }, { label: "Received", value: input.dateReceived.toLocaleDateString("en-KE") }, ...(input.amountDue === undefined ? [] : [{ label: "Amount due", value: `${input.currency} ${input.amountDue.toFixed(2)}` }])], actionUrl: input.trackingUrl, actionLabel: "Track / View Repair" });
}

export interface EmailLineGroup {
  label: string;
  lines: Array<{ description: string; pricing: string; total: string }>;
  subtotal?: string;
}

export function renderHtsEmail(input: CustomerEmailInput, groups: EmailLineGroup[] = []) {
  const e = escapeHtml;
  const summaryRows = input.details.map(({label, value}) =>
    `<tr><td style="padding:5px 8px 5px 0">${e(label)}</td><td align="right" style="padding:5px 0;font-weight:bold">${e(value)}</td></tr>`).join("");
  const items = groups.map(group => `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:20px 0;background:#f8faff;border:1px solid #dbe5f3;border-radius:20px;box-shadow:0 5px 16px #12366914,inset 0 1px 3px #12366914"><tr><td class="box" style="padding:20px"><h2 style="font-size:20px;margin:0 0 12px">${e(group.label)}</h2><table width="100%" cellspacing="0" cellpadding="0" style="font-size:14px"><thead><tr><th scope="col" align="left">Description</th><th scope="col" align="right">Amount</th></tr></thead><tbody>${group.lines.map(line => `<tr><td style="padding:12px 6px 12px 0;border-top:1px solid #dbe5f3">${e(line.description)}<br><span style="font-size:12px;color:#475569">${e(line.pricing)}</span></td><td align="right" style="border-top:1px solid #dbe5f3">${e(line.total)}</td></tr>`).join("")}${group.subtotal ? `<tr><td style="padding-top:8px;border-top:1px solid #dbe5f3"><strong>${e(group.label)} subtotal</strong></td><td align="right" style="padding-top:8px;border-top:1px solid #dbe5f3"><strong>${e(group.subtotal)}</strong></td></tr>` : ""}</tbody></table></td></tr></table>`).join("");
  const icons = input.hideSocials ? "" : htsSocial.map(([name, file, href]) => `<td style="padding-right:8px"><a href="${href}" style="display:block;padding:8px;background:#e8f1ff;border:1px solid #c8daf4;border-radius:50%"><img src="cid:${file}@repairtrack.hts" width="26" height="26" alt="${name}" style="display:block;border:0"></a></td>`).join("");
  const action = input.actionUrl ? `<p style="margin:24px 0"><a href="${e(input.actionUrl)}" style="display:inline-block;padding:12px 20px;border-radius:24px;background:#003474;color:#fff;text-decoration:none;font-weight:bold">${e(input.actionLabel ?? "View ticket")}</a></p>` : "";
  const reviewUrl = googleReviewUrl(input.reviewUrl);
  const review = reviewUrl ? `<p style="font-size:14px;color:#475569">You are welcome to share an honest review of your experience.</p><p><a href="${e(reviewUrl)}" rel="noopener noreferrer">Leave a Google review</a></p>` : "";
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>@media(max-width:480px){.content{padding:24px 18px!important}.box{padding:14px!important}}</style></head><body style="margin:0;background:#eef3fb;color:#0f172a;font:16px/1.6 Arial,Helvetica,sans-serif"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:20px 12px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#ffffff" style="max-width:680px;border:1px solid #d9e3f2;border-radius:24px;overflow:hidden;box-shadow:0 14px 36px #12366924"><tr><td><img src="cid:letterhead.png@repairtrack.hts" width="680" alt="Husaini Tech Solutions" style="display:block;width:100%;height:auto;border:0"></td></tr><tr><td class="content" style="padding:28px 32px"><div style="font-size:11px;letter-spacing:1.4px;font-weight:bold;color:#1d4ed8">HUSAINI TECH SOLUTIONS · REPAIRTRACK</div><h1 style="font-size:30px;line-height:1.2;margin:8px 0 12px">${e(input.title)}</h1><span style="display:inline-block;background:#e8f1ff;border:1px solid #bfdbfe;color:#1d4ed8;border-radius:24px;padding:4px 12px;font-size:12px;font-weight:bold">${e(input.statusLabel)}</span><p>Hello ${e(input.customerName)},</p><p style="color:#475569">${e(input.message)}</p><p><strong>${e(input.reference)}</strong></p>${items}<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#eaf2ff" style="border:1px solid #bfdbfe;border-radius:20px;box-shadow:inset 0 2px 7px #12366922"><tr><td class="box" style="padding:18px 20px"><table width="100%" cellspacing="0" cellpadding="0" style="font-size:14px;color:#003474">${summaryRows}</table></td></tr></table>${action}${review}<p style="font-size:13px;color:#475569">Questions? Reply to this email and quote ${e(input.reference)}.</p></td></tr><tr><td class="content" bgcolor="#f7f9fd" style="padding:22px 32px;font-size:12px;color:#475569;border-top:1px solid #dbe5f3"><strong>INNOVATE SOLVE EMPOWER</strong><table role="presentation" cellspacing="0" cellpadding="0" style="margin:14px 0"><tr>${icons}</tr></table>${e(input.business.address)}, ${e(input.business.city)}<br><a href="https://husainitechsolutions.com/">www.husainitechsolutions.com</a></td></tr></table></td></tr></table></body></html>`;
  const text = [
    input.title + " " + input.reference, input.statusLabel, "Hello " + input.customerName + ",", input.message,
    ...groups.flatMap(group => [group.label, ...group.lines.map(line => `${line.description} | ${line.pricing} | ${line.total}`), ...(group.subtotal ? [`${group.label} subtotal: ${group.subtotal}`] : [])]),
    ...input.details.map(detail => `${detail.label}: ${detail.value}`),
    ...(input.actionUrl ? [`${input.actionLabel ?? "View ticket"}: ${input.actionUrl}`] : []),
    ...(reviewUrl ? ["Leave a Google review: " + reviewUrl] : []),
    "Questions? Reply to this email and quote " + input.reference + ".",
    "INNOVATE SOLVE EMPOWER",
  ].join("\n");
  return { html, text };
}
