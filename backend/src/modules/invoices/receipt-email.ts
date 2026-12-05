import { prisma } from "../../lib/prisma.js";
import { htsAttachments, htsMailbox, isHtsBusiness } from "../../lib/hts-brand.js";
import { MailNotAccepted, mailProvider } from "../../lib/mail.js";
import { renderHtsEmail, renderCustomerEmail } from "../notifications/email-templates.js";
import { renderReceiptPdf } from "../../lib/pdf.js";
import { AppError, notFound } from "../../errors/app-error.js";

export async function getReceipt(id: string, businessId: string, customerUserId?: string) {
  return prisma.receipt.findFirst({
    where: { id, businessId, business: { status: "ACTIVE", deletedAt: null },
      invoice: { deletedAt: null, customer: { deletedAt: null, ...(customerUserId ? { userId: customerUserId } : {}) } } },
    include: { business: { include: { taxSettings: { select: { etimsEnabled: true } } } }, payment: true,
      issuedBy: { select: { fullName: true } }, invoice: { include: { customer: true, items: true, digitalTicket: { select: { reference: true, status: true } } } }, repair: true },
  });
}
export type StoredReceipt = NonNullable<Awaited<ReturnType<typeof getReceipt>>>;
export function receiptDetails(receipt: StoredReceipt) {
  const money = (value: unknown) => (receipt.business.currency === "KES" ? "KSh" : receipt.business.currency) + " " + Number(value).toFixed(2);
  const payments = receipt.invoice;
  return [
    { label: "Invoice", value: payments.number },
    { label: "Payment received", value: money(receipt.payment.amount) },
    { label: "Payment method", value: receipt.payment.method },
    { label: "Receipt date", value: receipt.issuedAt.toLocaleDateString("en-KE", { timeZone: receipt.business.timeZone }) },
    { label: "Invoice total", value: money(payments.total) },
    { label: "Total paid to date", value: money(payments.amountPaid) },
    { label: "Current outstanding balance", value: money(payments.balance) },
  ];
}
export async function deliverReceiptEmail(id: string, businessId: string) {
  const receipt = await getReceipt(id, businessId);
  if (!receipt) throw notFound("Receipt");
  const recipient = receipt.invoice.customer.email;
  if (!recipient) return { status: "NO_CUSTOMER_EMAIL" as const };
  const key = "receipt-email:" + receipt.id;
  const existing = await prisma.notification.findUnique({ where: { deduplicationKey: key } });
  if (existing?.status === "SENT") return { status: "ACCEPTED" as const };
  const hts = isHtsBusiness(receipt.business);
  const input = { business: receipt.business, customerName: receipt.invoice.customer.fullName, reference: receipt.number,
    hideSocials: true, title: "Payment receipt", statusLabel: "Payment received", message: "Thank you. Your payment receipt is attached for your records.", details: receiptDetails(receipt) };
  const [pdf, brandAssets] = await Promise.all([renderReceiptPdf(receipt, "A4"), hts ? htsAttachments() : Promise.resolve([])]);
  const assets = brandAssets.filter(asset => asset.filename === "letterhead.png");
  const rendered = hts ? renderHtsEmail(input) : renderCustomerEmail(input);
  const subject = "Payment receipt " + receipt.number + " from " + receipt.business.name;
  await prisma.notification.createMany({ data: [{ businessId, deduplicationKey: key, channel: "EMAIL", category: "PAYMENT", template: "receipt.email", recipient, subject, body: "Payment receipt" }], skipDuplicates: true });
  const claim = await prisma.notification.updateMany({ where: { deduplicationKey: key, OR: [{ status: "PENDING", failureReason: null }, { status: "FAILED", failureReason: "SMTP_REJECTED" }] }, data: { status: "PENDING", failureReason: "DELIVERY_IN_PROGRESS" } });
  if (!claim.count) throw new AppError(409, "RECEIPT_EMAIL_PENDING", "A receipt email is in progress or its outcome is unknown. Check the mail provider before retrying.");
  let sent;
  try {
    sent = await mailProvider.send({ ...(hts ? htsMailbox : {}), to: recipient, subject, ...rendered,
      attachments: [{ filename: receipt.number + ".pdf", content: pdf, contentType: "application/pdf" }, ...assets] });
  } catch (error) {
    if (error instanceof MailNotAccepted) {
      await prisma.notification.update({ where: { deduplicationKey: key }, data: { status: "FAILED", failureReason: "SMTP_REJECTED" } });
      throw new AppError(503, "RECEIPT_EMAIL_FAILED", "The provider rejected the receipt email. Retry receipt email.");
    }
    throw new AppError(502, "RECEIPT_EMAIL_UNCONFIRMED", "Receipt email acceptance is unknown. Check the provider before retrying.");
  }
  await prisma.notification.update({ where: { deduplicationKey: key }, data: { status: "SENT", sentAt: new Date(), failureReason: null, providerId: sent.providerId } });
  return { status: "ACCEPTED" as const };
}
