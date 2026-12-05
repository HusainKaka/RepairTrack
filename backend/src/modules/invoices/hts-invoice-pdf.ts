import PDFDocument from "pdfkit";
import { documentFooter } from "../../lib/business-logo.js";
import { htsAsset, htsSocial } from "../../lib/hts-brand.js";
import { invoiceDocument, type StoredInvoice } from "./invoice-document.js";

export async function renderHtsInvoicePdf(invoice: StoredInvoice): Promise<Buffer> {
  const [letterhead, ...icons] = await Promise.all([htsAsset("letterhead.png"), ...htsSocial.map(([, file]) => htsAsset(file))]);
  const data = invoiceDocument(invoice);
  const doc = new PDFDocument({ size: "A4", margin: 38, info: { Title: data.title + " " + invoice.number } });
  const chunks: Buffer[] = [];
  const output = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  const x = 38;
  const width = doc.page.width - x * 2;
  const bottom = doc.page.height - 38;
  const ink = "#0f172a";
  const navy = "#003474";
  const line = "#dbe5f3";
  const ensure = (height: number) => {
    if (doc.y + height <= bottom) return;
    doc.addPage();
    doc.font("Helvetica-Bold").fontSize(10).fillColor(navy).text(data.title + " " + invoice.number, x, 38);
    doc.moveDown();
  };
  // The supplied PNG is painted edge to edge at its native aspect ratio.
  const height = doc.page.width * letterhead.readUInt32BE(20) / letterhead.readUInt32BE(16);
  doc.image(letterhead, 0, 0, { width: doc.page.width });
  doc.font("Helvetica-Bold").fontSize(23).fillColor(ink).text(data.title, x, height + 10);
  doc.fontSize(11).fillColor(navy).text(invoice.number + "    " + data.status);
  doc.moveDown(.6).font("Helvetica").fillColor(ink).text("Billed to " + invoice.customer.fullName);
  if (invoice.customer.email) doc.text(invoice.customer.email);
  if (data.context) doc.text(data.context);
  if (data.dates) doc.text(data.dates);
  if (invoice.business.taxSettings?.etimsEnabled === true) {
    if (invoice.business.taxPin) doc.text("KRA PIN " + invoice.business.taxPin);
    doc.text("eTIMS " + invoice.kraStatus.replaceAll("_", " ") + (invoice.kraReference ? " · " + invoice.kraReference : ""));
  }
  doc.moveDown();
  for (const group of data.groups) {
    ensure(72);
    const header = (label: string) => {
      const y = doc.y;
      doc.roundedRect(x, y, width, 25, 8).fillAndStroke("#edf4ff", line);
      doc.fillColor(navy).font("Helvetica-Bold").fontSize(12).text(label, x + 11, y + 6);
      doc.y = y + 28;
    };
    header(group.label);
    for (const item of group.lines) {
      doc.font("Helvetica").fontSize(10);
      const rowHeight = doc.heightOfString(item.description + "\n" + item.pricing, { width: width - 145 }) + 12;
      if (doc.y + rowHeight + (item === group.lines.at(-1) ? 20 : 0) > bottom) {
        ensure(rowHeight + 50);
        header(group.label + " (continued)");
      }
      const y = doc.y;
      doc.font("Helvetica").fontSize(10).fillColor(ink).text(item.description + "\n" + item.pricing, x + 11, y + 3, { width: width - 145 });
      doc.text(item.total, x + width - 123, y + 3, { width: 112, align: "right" });
      doc.moveTo(x + 11, y + rowHeight).lineTo(x + width - 11, y + rowHeight).strokeColor(line).stroke();
      doc.y = y + rowHeight;
    }
    if (group.subtotal) doc.font("Helvetica-Bold").fontSize(10).text(group.label + " subtotal    " + group.subtotal, x + 11, doc.y + 4, { width: width - 22, align: "right" });
    doc.moveDown(.6);
  }
  const summaryHeight = 28 + data.details.length * 19;
  ensure(summaryHeight + 6);
  const summaryY = doc.y;
  doc.roundedRect(x, summaryY, width, summaryHeight, 12).fillAndStroke("#eaf2ff", "#bfdbfe");
  doc.font("Helvetica-Bold").fontSize(10).fillColor(navy).text("PAYMENT SUMMARY", x + 12, summaryY + 9);
  data.details.forEach(({ label, value }, index) => {
    const y = summaryY + 27 + index * 19;
    doc.fontSize(label === "Invoice total" || label === "Outstanding balance" ? 12 : 10).text(label, x + 12, y, { width: width - 160 });
    doc.text(value, x + width - 145, y, { width: 133, align: "right" });
  });
  doc.y = summaryY + summaryHeight + 12;
  const terms = documentFooter(invoice.terms ?? invoice.business.invoiceFooter, invoice.business.taxSettings?.etimsEnabled === true, "");
  if (terms) doc.font("Helvetica").fontSize(9).fillColor(ink).text(terms, x, doc.y, { width });
  ensure(67);
  doc.font("Helvetica-Bold").fontSize(9).fillColor(navy).text("INNOVATE SOLVE EMPOWER", x, doc.y + 7);
  const iconY = doc.y + 6;
  icons.forEach((icon, index) => {
    const iconX = x + 29 * index;
    doc.image(icon, iconX, iconY, { fit: [18, 18] });
    doc.link(iconX, iconY, 18, 18, htsSocial[index][2]);
  });
  doc.font("Helvetica").fontSize(9).fillColor(ink).text(invoice.business.address + ", " + invoice.business.city, x, iconY + 24, { width });
  doc.end();
  return output;
}
