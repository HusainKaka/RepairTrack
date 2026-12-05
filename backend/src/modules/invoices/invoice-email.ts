import { env } from "../../config/env.js";
import { AppError } from "../../errors/app-error.js";
import { getBusinessLogoBuffer } from "../../lib/business-logo.js";
import { htsAttachments, htsMailbox, isHtsBusiness } from "../../lib/hts-brand.js";
import { MailNotAccepted, mailProvider, type MailMessage } from "../../lib/mail.js";
import { renderInvoicePdf } from "../../lib/pdf.js";
import { prisma } from "../../lib/prisma.js";
import { renderCustomerEmail, renderHtsEmail } from "../notifications/email-templates.js";
import { renderHtsInvoicePdf } from "./hts-invoice-pdf.js";
import { invoiceDocument, type StoredInvoice } from "./invoice-document.js";

async function invoiceLogo(businessId: string) {
  const logo = await getBusinessLogoBuffer(businessId);
  const cid = "business-logo@repairtrack";
  return { logoCid: logo ? cid : undefined, attachments: logo ? [{ filename: "logo.png", content: logo, contentType: "image/png", cid }] : [] };
}

export async function deliverInvoiceEmail(invoice: StoredInvoice) {
  const recipient = invoice.customer.email;
  if (!recipient) throw new AppError(422, "CUSTOMER_EMAIL_REQUIRED", "The customer does not have an email address.");
  const key = `invoice-email:${invoice.id}:${invoice.updatedAt.toISOString()}:${recipient.toLowerCase()}`;
  const subject = `Invoice ${invoice.number} from ${invoice.business.name}`;
  const readAttempt = () => prisma.notification.findUnique({ where: { deduplicationKey: key } });
  const previous = await readAttempt();
  if (previous?.status === "SENT") return { providerId: previous.providerId, alreadyAccepted: true };

  let message: MailMessage;
  try {
    const data = invoiceDocument(invoice);
    const hts = isHtsBusiness(invoice.business);
    const input = { business: invoice.business, customerName: invoice.customer.fullName, reference: invoice.number,
      title: data.title, statusLabel: data.status, message: ["Your invoice is attached for your records.", data.context, data.dates].filter(Boolean).join(" "), details: data.details };
    const url = `${env.PUBLIC_WEB_URL}/invoices/${invoice.id}`;
    const [pdf, assets] = hts
      ? await Promise.all([renderHtsInvoicePdf(invoice), htsAttachments()])
      : await Promise.all([renderInvoicePdf(invoice, url), invoiceLogo(invoice.businessId)]);
    const branded = Array.isArray(assets);
    const rendered = branded ? renderHtsEmail(input, data.groups) : renderCustomerEmail({ ...input, logoCid: assets.logoCid });
    message = { ...(hts ? htsMailbox : {}), to: recipient, subject, ...rendered,
      attachments: [{ filename: `${invoice.number}.pdf`, content: pdf, contentType: "application/pdf" }, ...(branded ? assets : assets.attachments)] };
  } catch {
    throw new AppError(503, "INVOICE_EMAIL_PREPARATION_FAILED", "The invoice email could not be prepared. Try again.");
  }

  await prisma.notification.createMany({
    data: [{ businessId: invoice.businessId, repairId: invoice.repairId, digitalTicketId: invoice.digitalTicketId,
      deduplicationKey: key, channel: "EMAIL", category: "PAYMENT", template: "invoice.manual_email", recipient, subject, body: "Invoice email" }],
    skipDuplicates: true,
  });
  // The durable claim prevents duplicate submissions across function instances.
  const claim = await prisma.notification.updateMany({
    where: { deduplicationKey: key, OR: [{ status: "PENDING", failureReason: null }, { status: "FAILED", failureReason: "SMTP_REJECTED" }] },
    data: { status: "PENDING", failureReason: "DELIVERY_IN_PROGRESS" },
  });
  if (!claim.count) {
    const existing = await readAttempt();
    if (existing?.status === "SENT") return { providerId: existing.providerId, alreadyAccepted: true };
    throw new AppError(409, "INVOICE_EMAIL_PENDING", "An email attempt is in progress or its outcome is unknown. Check the provider before sending again.");
  }

  let sent: { providerId: string };
  try {
    sent = await mailProvider.send(message);
  } catch (error) {
    if (error instanceof MailNotAccepted) {
      await prisma.notification.update({ where: { deduplicationKey: key }, data: { status: "FAILED", failureReason: "SMTP_REJECTED" } });
      throw new AppError(503, "INVOICE_EMAIL_FAILED", "The mail provider did not accept the invoice. Try again.");
    }
    throw new AppError(502, "INVOICE_EMAIL_UNCONFIRMED", "Email acceptance could not be confirmed. Check the provider before sending again.");
  }
  await prisma.notification.update({ where: { deduplicationKey: key }, data: { status: "SENT", sentAt: new Date(), providerId: sent.providerId, failureReason: null } });
  return { ...sent, alreadyAccepted: false };
}
