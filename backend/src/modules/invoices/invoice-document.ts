import type { getInvoiceForAccess } from "./invoice.service.js";
import type { EmailLineGroup } from "../notifications/email-templates.js";

export type StoredInvoice = NonNullable<Awaited<ReturnType<typeof getInvoiceForAccess>>>;

export function invoiceDocument(invoice: StoredInvoice) {
  const currency = invoice.business.currency === "KES" ? "KSh" : invoice.business.currency;
  const money = (value: unknown) => currency + " " + Number(value).toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const groups: EmailLineGroup[] = [];
  for (const [label, types] of [
    ["Parts", ["INVENTORY", "NON_INVENTORY"]],
    ["Labour", ["LABOUR"]],
    ["Services and other charges", ["SERVICE", "CUSTOM"]],
  ] as const) {
    const items = invoice.items.filter(item => (types as readonly string[]).includes(item.itemType));
    if (!items.length) continue;
    const subtotal = items.reduce((sum, item) => sum + Math.round(Number(item.lineTotal) * 100), 0) / 100;
    groups.push({ label, subtotal: money(subtotal), lines: items.map(item => ({
      description: item.description,
      pricing: `${Number(item.quantity)} × ${money(item.unitPrice)}${Number(item.discount) ? " · Discount " + money(item.discount) : ""}${Number(item.taxRate) ? " · Tax " + Number(item.taxRate) + "%" : ""}`,
      total: money(item.lineTotal),
    })) });
  }
  const details = [
    { label: "Subtotal", value: money(invoice.subtotal) },
    ...(Number(invoice.discountAmount) ? [{ label: "Discounts", value: money(invoice.discountAmount) }] : []),
    ...(Number(invoice.taxAmount) ? [{ label: "Tax", value: money(invoice.taxAmount) }] : []),
    { label: "Invoice total", value: money(invoice.total) },
    { label: "Amount paid", value: money(invoice.amountPaid) },
    { label: "Outstanding balance", value: money(invoice.balance) },
  ];
  const title = invoice.repair ? "Repair invoice" : "Invoice";
  const status = invoice.paymentStatus === "PARTIALLY_PAID" ? "Partially paid" : invoice.paymentStatus === "PAID" ? "Paid" : "Unpaid";
  const context = invoice.repair
    ? `${invoice.repair.reference} · ${invoice.repair.device.brand} ${invoice.repair.device.model}`
    : invoice.digitalTicket ? `${invoice.digitalTicket.reference} · ${invoice.digitalTicket.title}` : "";
  const date = (value: Date) => value.toLocaleDateString("en-KE", { timeZone: invoice.business.timeZone, dateStyle: "long" });
  const dates = [invoice.issuedAt && "Issued " + date(invoice.issuedAt), invoice.dueAt && "Due " + date(invoice.dueAt)].filter(Boolean).join(" · ");
  return { groups, details, title, status, context, dates };
}
