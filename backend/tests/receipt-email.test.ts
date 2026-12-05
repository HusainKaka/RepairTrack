import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  receipt: { findFirst: vi.fn() }, notification: { findUnique: vi.fn(), createMany: vi.fn(), updateMany: vi.fn(), update: vi.fn() }, send: vi.fn(),
}));
vi.mock("../src/lib/prisma.js", () => ({ prisma: mocks }));
vi.mock("../src/lib/mail.js", () => ({ MailNotAccepted: class MailNotAccepted extends Error {}, mailProvider: { send: mocks.send } }));
import { MailNotAccepted } from "../src/lib/mail.js";
import { deliverReceiptEmail, getReceipt } from "../src/modules/invoices/receipt-email.js";
import { createReceiptShareToken, verifyReceiptShareToken } from "../src/modules/invoices/receipt-share.js";
import { verifyInvoiceShareToken } from "../src/modules/invoices/invoice-share.js";

const businessId = "11111111-1111-4111-8111-111111111111";
const receiptId = "22222222-2222-4222-8222-222222222222";
beforeEach(() => {
  vi.resetAllMocks();
  mocks.receipt.findFirst.mockResolvedValue({
    id: receiptId, businessId, number: "RCT-2026-000001", issuedAt: new Date(), payment: { amount: 1500, method: "CASH" },
    invoice: { number: "INV-2026-000001", total: 2500, amountPaid: 1500, balance: 1000, customer: { fullName: "Example <Customer>", email: "customer@example.test" } },
    business: { name: "Husaini Tech Solutions", email: "husain@husainitechsolutions.com", currency: "KES", timeZone: "Africa/Nairobi", address: "Langata", city: "Nairobi" },
  });
  mocks.notification.updateMany.mockResolvedValue({ count: 1 });
  mocks.send.mockResolvedValue({ providerId: "mock-acceptance" });
});
it("sends a branded receipt PDF and plain text from the saved payment", async () => {
  expect(await deliverReceiptEmail(receiptId, businessId)).toEqual({ status: "ACCEPTED" });
  const message = mocks.send.mock.calls[0][0];
  expect(message.from).toContain("husain@husainitechsolutions.com");
  expect(message.html).toContain("Example &lt;Customer&gt;");
  expect(message.text).toContain("Payment received: KSh 1500.00");
  expect(message.text).toContain("Current outstanding balance: KSh 1000.00");
  expect(message.attachments[0].content.subarray(0,5).toString()).toBe("%PDF-");
  expect(message.attachments).toHaveLength(2);
  expect(message.html).not.toContain("instagram.png");
});
it("keeps receipt access tenant and customer scoped", async () => {
  await getReceipt(receiptId, businessId, "customer-id");
  expect(mocks.receipt.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({
    id: receiptId, businessId, invoice: { deletedAt: null, customer: { deletedAt: null, userId: "customer-id" } },
  }) }));
});
it("avoids duplicate sends and blocks an uncertain attempt", async () => {
  mocks.notification.findUnique.mockResolvedValue({ status: "SENT" });
  await deliverReceiptEmail(receiptId, businessId);
  expect(mocks.send).not.toHaveBeenCalled();
  mocks.notification.findUnique.mockResolvedValue({ status: "PENDING" });
  mocks.notification.updateMany.mockResolvedValue({ count: 0 });
  await expect(deliverReceiptEmail(receiptId, businessId)).rejects.toMatchObject({ code: "RECEIPT_EMAIL_PENDING" });
  expect(mocks.send).not.toHaveBeenCalled();
});
it("records SMTP rejection for retry without changing payment records", async () => {
  mocks.send.mockRejectedValue(new MailNotAccepted());
  await expect(deliverReceiptEmail(receiptId, businessId)).rejects.toMatchObject({ code: "RECEIPT_EMAIL_FAILED" });
  expect(mocks.notification.update).toHaveBeenCalledWith(expect.objectContaining({ data: { status: "FAILED", failureReason: "SMTP_REJECTED" } }));
});
it("uses receipt-only signed links that expire", () => {
  const shared = createReceiptShareToken(receiptId, businessId);
  expect(verifyReceiptShareToken(shared.token)).toEqual({ receiptId, businessId });
  expect(() => verifyInvoiceShareToken(shared.token)).toThrow();
  expect(() => verifyReceiptShareToken(shared.token, new Date(Date.now() + 8 * 86400000))).toThrow();
});
