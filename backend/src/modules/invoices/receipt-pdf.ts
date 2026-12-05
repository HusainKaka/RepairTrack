import PDFDocument from "pdfkit";
import { htsAsset } from "../../lib/hts-brand.js";
import type { StoredReceipt } from "./receipt-email.js";

export async function renderBrandedReceiptPdf(receipt: StoredReceipt): Promise<Buffer> {
  const doc = new PDFDocument({ size: "A4", margin: 38, info: { Title: "Payment receipt " + receipt.number } });
  const chunks: Buffer[] = [];
  const output = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  const image = await htsAsset("letterhead.png");
  const height = doc.page.width * image.readUInt32BE(20) / image.readUInt32BE(16);
  doc.image(image, 0, 0, { width: doc.page.width });
  doc.fillColor("#003474").font("Helvetica-Bold").fontSize(24).text("Payment receipt", 38, height + 15);
  doc.fontSize(12).text(receipt.number);
  doc.font("Helvetica").fontSize(11).fillColor("#0f172a").moveDown().text("Received from " + receipt.invoice.customer.fullName);
  doc.text("Invoice " + receipt.invoice.number);
  doc.text("Date " + receipt.issuedAt.toLocaleString("en-KE", { timeZone: receipt.business.timeZone }));
  if (receipt.payment.transactionReference) doc.text("Payment reference " + receipt.payment.transactionReference);
  const money = (value: unknown) => (receipt.business.currency === "KES" ? "KSh" : receipt.business.currency) + " " + Number(value).toFixed(2);
  const rows = [
    ["Payment received", money(receipt.payment.amount)],
    ["Method", receipt.payment.method],
    ["Invoice total", money(receipt.invoice.total)],
    ["Total paid to date", money(receipt.invoice.amountPaid)],
    ["Current outstanding balance", money(receipt.invoice.balance)],
  ];
  const y = doc.y + 20;
  doc.roundedRect(38, y, doc.page.width - 76, rows.length * 30 + 20, 14).fillAndStroke("#eaf2ff", "#bfdbfe");
  rows.forEach(([label, value], index) => {
    doc.font(index === 0 ? "Helvetica-Bold" : "Helvetica").fontSize(11).fillColor("#003474").text(label, 52, y + 12 + index * 30, { width: 295 });
    doc.text(value, 350, y + 12 + index * 30, { width: 190, align: "right" });
  });
  doc.font("Helvetica-Bold").fontSize(10).text("INNOVATE SOLVE EMPOWER", 38, y + rows.length * 30 + 45);
  doc.font("Helvetica").fontSize(10).fillColor("#475569").text(receipt.business.address + ", " + receipt.business.city, 38, doc.y + 15);
  doc.end();
  return output;
}
