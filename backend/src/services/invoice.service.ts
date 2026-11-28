import crypto from "node:crypto";
import PDFDocument from "pdfkit";
import { Order, type OrderDocument, type PaymentMethod } from "../models/order.model.js";

const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  upi: "UPI",
  credit_card: "Credit Card",
  debit_card: "Debit Card",
  card: "Credit / Debit Card",
  netbanking: "Net Banking",
  cod: "Cash on Delivery",
};

const formatInr = (amount: number): string =>
  `INR ${new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)}`;

export function formatPaymentMethodLabel(method: PaymentMethod): string {
  return PAYMENT_METHOD_LABELS[method] ?? method.toUpperCase();
}

function generateInvoiceNumber(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const randomPart = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `INV-${datePart}-${randomPart}`;
}

/**
 * Ensures an order has a unique, persistent invoice number (idempotent).
 */
export async function ensureOrderInvoiceNumber(
  order: OrderDocument,
): Promise<OrderDocument> {
  if (order.invoiceNumber) {
    return order;
  }

  const invoiceNumber = generateInvoiceNumber();
  const now = new Date();

  const updated = await Order.findOneAndUpdate(
    { _id: order._id, invoiceNumber: { $exists: false } },
    { $set: { invoiceNumber, invoiceGeneratedAt: now } },
    { new: true },
  ).exec();

  if (updated) {
    return updated;
  }

  const reloaded = await Order.findById(order._id).exec();
  return reloaded ?? order;
}

/**
 * Generates an ATELIER-branded PDF invoice buffer for a confirmed order.
 */
export async function generateOrderInvoicePdf(
  orderInput: OrderDocument,
): Promise<{ buffer: Buffer; invoiceNumber: string; filename: string }> {
  const order = await ensureOrderInvoiceNumber(orderInput);
  const invoiceNumber = order.invoiceNumber ?? generateInvoiceNumber();

  const buffer = await new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 48,
      info: {
        Title: `ATELIER Invoice ${invoiceNumber}`,
        Author: "ATELIER",
      },
    });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const pageWidth = doc.page.width;
    const pageHeight = doc.page.height;
    const left = 48;
    const right = pageWidth - 48;
    const contentWidth = right - left;

    // Warm cream canvas
    doc.rect(0, 0, pageWidth, pageHeight).fill("#F6F1EA");

    // Top ATELIER luxury header
    doc
      .fillColor("#161412")
      .font("Times-Roman")
      .fontSize(26)
      .text("A T E L I E R", left, 48, { characterSpacing: 4 });

    doc
      .fillColor("#8C7A6B")
      .font("Helvetica")
      .fontSize(8)
      .text("CURATED FASHION & HOME LIVING", left, 78, { characterSpacing: 2 });

    doc
      .fillColor("#161412")
      .font("Times-Roman")
      .fontSize(18)
      .text("INVOICE", right - 180, 50, { width: 180, align: "right" });

    doc
      .fillColor("#6D5D4F")
      .font("Helvetica")
      .fontSize(9)
      .text(`Invoice No: ${invoiceNumber}`, right - 220, 74, {
        width: 220,
        align: "right",
      })
      .text(`Order Ref: ${order.orderNumber}`, right - 220, 88, {
        width: 220,
        align: "right",
      })
      .text(
        `Date: ${new Date(order.createdAt).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })}`,
        right - 220,
        102,
        { width: 220, align: "right" },
      );

    // Hairline divider
    doc
      .moveTo(left, 126)
      .lineTo(right, 126)
      .strokeColor("#DED5C9")
      .lineWidth(1)
      .stroke();

    // Customer & Delivery Info Box
    doc.rect(left, 142, contentWidth, 108).fill("#EFE7DC");

    doc
      .fillColor("#8C7A6B")
      .font("Helvetica-Bold")
      .fontSize(8)
      .text("BILLED & DELIVERED TO", left + 16, 156, { characterSpacing: 1.5 });

    const addr = order.shippingAddress;
    doc
      .fillColor("#161412")
      .font("Helvetica-Bold")
      .fontSize(10)
      .text(addr.fullName, left + 16, 172);

    doc
      .fillColor("#6D5D4F")
      .font("Helvetica")
      .fontSize(9)
      .text(`${addr.houseApartment}, ${addr.streetArea}`, left + 16, 188, {
        width: 270,
      })
      .text(`${addr.city}, ${addr.state} - ${addr.pinCode}`, left + 16, 214)
      .text(`Phone: ${addr.phone}  |  ${addr.email}`, left + 16, 228);

    doc
      .fillColor("#8C7A6B")
      .font("Helvetica-Bold")
      .fontSize(8)
      .text("ORDER & PAYMENT", right - 210, 156, {
        width: 194,
        align: "right",
        characterSpacing: 1.5,
      });

    doc
      .fillColor("#161412")
      .font("Helvetica")
      .fontSize(9)
      .text(`Order ID: ${String(order._id)}`, right - 210, 172, {
        width: 194,
        align: "right",
      })
      .text(
        `Payment: ${formatPaymentMethodLabel(order.paymentMethod)}`,
        right - 210,
        188,
        { width: 194, align: "right" },
      )
      .text(
        `Status: ${order.paymentStatus.toUpperCase()}`,
        right - 210,
        204,
        { width: 194, align: "right" },
      )
      .text(`Delivery: ${order.estimatedDelivery}`, right - 210, 220, {
        width: 194,
        align: "right",
      });

    // Items Table Header
    let y = 274;
    doc
      .fillColor("#8C7A6B")
      .font("Helvetica-Bold")
      .fontSize(8)
      .text("PIECE", left, y, { width: 240 })
      .text("QTY", left + 250, y, { width: 45, align: "center" })
      .text("UNIT PRICE", left + 305, y, { width: 90, align: "right" })
      .text("TOTAL", right - 95, y, { width: 95, align: "right" });

    y += 16;
    doc
      .moveTo(left, y)
      .lineTo(right, y)
      .strokeColor("#161412")
      .lineWidth(0.75)
      .stroke();
    y += 12;

    // Item rows
    for (const item of order.items) {
      const variantDetails = [item.color, item.size].filter(Boolean).join(" · ");

      doc
        .fillColor("#161412")
        .font("Times-Roman")
        .fontSize(11)
        .text(item.name, left, y, { width: 240 });

      if (variantDetails) {
        doc
          .fillColor("#6D5D4F")
          .font("Helvetica")
          .fontSize(8.5)
          .text(variantDetails, left, y + 14, { width: 240 });
      }

      doc
        .fillColor("#161412")
        .font("Helvetica")
        .fontSize(9.5)
        .text(String(item.quantity), left + 250, y + 2, {
          width: 45,
          align: "center",
        })
        .text(formatInr(item.unitPrice), left + 305, y + 2, {
          width: 90,
          align: "right",
        })
        .text(formatInr(item.lineTotal), right - 95, y + 2, {
          width: 95,
          align: "right",
        });

      y += variantDetails ? 38 : 26;

      doc
        .moveTo(left, y)
        .lineTo(right, y)
        .strokeColor("#DED5C9")
        .lineWidth(0.5)
        .stroke();
      y += 10;
    }

    // Totals Section
    y += 10;
    const summaryLeft = right - 220;

    doc
      .fillColor("#6D5D4F")
      .font("Helvetica")
      .fontSize(9.5)
      .text("Subtotal", summaryLeft, y, { width: 110 })
      .fillColor("#161412")
      .text(formatInr(order.subtotal), right - 105, y, {
        width: 105,
        align: "right",
      });

    y += 18;
    doc
      .fillColor("#6D5D4F")
      .text("Shipping", summaryLeft, y, { width: 110 })
      .fillColor("#161412")
      .text(
        order.shippingCharge === 0
          ? "Complimentary"
          : formatInr(order.shippingCharge),
        right - 105,
        y,
        { width: 105, align: "right" },
      );

    y += 18;
    doc
      .moveTo(summaryLeft, y)
      .lineTo(right, y)
      .strokeColor("#161412")
      .lineWidth(0.75)
      .stroke();

    y += 12;
    doc
      .fillColor("#161412")
      .font("Helvetica-Bold")
      .fontSize(11)
      .text("Total", summaryLeft, y, { width: 110 })
      .text(formatInr(order.total), right - 105, y, {
        width: 105,
        align: "right",
      });

    // Footer
    doc
      .fillColor("#8C7A6B")
      .font("Helvetica")
      .fontSize(8)
      .text(
        "Thank you for choosing ATELIER. Crafted with restraint.",
        left,
        pageHeight - 64,
        { width: contentWidth, align: "center" },
      );

    doc.end();
  });

  return {
    buffer,
    invoiceNumber,
    filename: `ATELIER-Invoice-${order.orderNumber}.pdf`,
  };
}
