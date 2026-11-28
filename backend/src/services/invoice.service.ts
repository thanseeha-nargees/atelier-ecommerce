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

const PALETTE = {
  burgundy: "#3D0014",
  burgundySecondary: "#5A1428",
  ivory: "#FBF9F6",
  champagneBeige: "#E8E2DA",
  softChampagne: "#D8C4A8",
  textMain: "#1B1C1A",
  textSecondary: "#615E58",
} as const;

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
    { returnDocument: "after" },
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
      margins: { top: 44, bottom: 0, left: 44, right: 44 },
      bufferPages: true,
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
    const left = 44;
    const right = pageWidth - 44;
    const contentWidth = right - left;
    const bottomSafeY = pageHeight - 78;

    const colProductX = left + 10;
    const colProductW = 236;
    const colQtyX = left + 254;
    const colQtyW = 40;
    const colUnitX = left + 302;
    const colUnitW = 92;
    const colTotalX = left + 402;
    const colTotalW = right - colTotalX - 10;

    const formattedOrderDate = new Date(order.createdAt).toLocaleDateString(
      "en-IN",
      {
        day: "2-digit",
        month: "short",
        year: "numeric",
      },
    );

    const paintPageChrome = (isContinuation: boolean): number => {
      doc.rect(0, 0, pageWidth, pageHeight).fill(PALETTE.ivory);
      doc.rect(0, 0, pageWidth, 4).fill(PALETTE.burgundy);

      if (!isContinuation) {
        return 42;
      }

      doc
        .fillColor(PALETTE.burgundy)
        .font("Times-Roman")
        .fontSize(14)
        .text("A T E L I E R", left, 32, {
          characterSpacing: 3,
          lineBreak: false,
        });

      doc
        .fillColor(PALETTE.textSecondary)
        .font("Helvetica")
        .fontSize(8)
        .text(`INVOICE ${invoiceNumber}  ·  CONTINUED`, right - 240, 36, {
          width: 240,
          align: "right",
          lineBreak: false,
        });

      doc
        .moveTo(left, 56)
        .lineTo(right, 56)
        .strokeColor(PALETTE.softChampagne)
        .lineWidth(0.75)
        .stroke();

      return 72;
    };

    const drawTableHeader = (startY: number): number => {
      doc.rect(left, startY, contentWidth, 24).fill(PALETTE.burgundy);

      doc
        .fillColor(PALETTE.ivory)
        .font("Helvetica-Bold")
        .fontSize(7.5)
        .text("PRODUCT", colProductX, startY + 8, {
          width: colProductW,
          characterSpacing: 1.2,
          lineBreak: false,
        })
        .text("QTY", colQtyX, startY + 8, {
          width: colQtyW,
          align: "center",
          characterSpacing: 1.2,
          lineBreak: false,
        })
        .text("UNIT PRICE", colUnitX, startY + 8, {
          width: colUnitW,
          align: "right",
          characterSpacing: 1.2,
          lineBreak: false,
        })
        .text("TOTAL", colTotalX, startY + 8, {
          width: colTotalW,
          align: "right",
          characterSpacing: 1.2,
          lineBreak: false,
        });

      return startY + 28;
    };

    // --- Page 1 Header ---
    let y = paintPageChrome(false);

    doc
      .fillColor(PALETTE.burgundy)
      .font("Times-Roman")
      .fontSize(26)
      .text("A T E L I E R", left, y, {
        characterSpacing: 4,
        lineBreak: false,
      });

    doc
      .fillColor(PALETTE.burgundySecondary)
      .font("Helvetica")
      .fontSize(7.5)
      .text("CURATED FASHION & HOME LIVING", left, y + 31, {
        characterSpacing: 2,
        lineBreak: false,
      });

    doc
      .fillColor(PALETTE.burgundy)
      .font("Times-Roman")
      .fontSize(19)
      .text("INVOICE", right - 200, y, {
        width: 200,
        align: "right",
        characterSpacing: 1.5,
        lineBreak: false,
      });

    doc
      .fillColor(PALETTE.textMain)
      .font("Helvetica-Bold")
      .fontSize(8.5)
      .text(`Invoice No: ${invoiceNumber}`, right - 230, y + 26, {
        width: 230,
        align: "right",
        lineBreak: false,
      });

    doc
      .fillColor(PALETTE.textSecondary)
      .font("Helvetica")
      .fontSize(8.5)
      .text(`Order Ref: ${order.orderNumber}`, right - 230, y + 39, {
        width: 230,
        align: "right",
        lineBreak: false,
      })
      .text(`Date: ${formattedOrderDate}`, right - 230, y + 52, {
        width: 230,
        align: "right",
        lineBreak: false,
      });

    y += 74;

    // Thin champagne divider
    doc
      .moveTo(left, y)
      .lineTo(right, y)
      .strokeColor(PALETTE.softChampagne)
      .lineWidth(1)
      .stroke();

    y += 16;

    // --- Customer Billing / Delivery & Order Details Box ---
    const addr = order.shippingAddress;
    const addressLine1 = `${addr.houseApartment}, ${addr.streetArea}`;
    const addressLine2 = `${addr.city}, ${addr.state} - ${addr.pinCode}`;
    const contactLine = `Phone: ${addr.phone}  |  ${addr.email}`;

    const leftColWidth = 252;
    const rightColWidth = 205;
    const boxInnerLeft = left + 16;
    const boxInnerRight = right - 16 - rightColWidth;

    doc.font("Helvetica").fontSize(8.5);
    const addrLine1H = doc.heightOfString(addressLine1, {
      width: leftColWidth,
    });
    const addrLine2H = doc.heightOfString(addressLine2, {
      width: leftColWidth,
    });
    const contactLineH = doc.heightOfString(contactLine, {
      width: leftColWidth,
    });

    const leftBlockHeight = 32 + addrLine1H + 4 + addrLine2H + 4 + contactLineH;
    const rightBlockHeight = 82;
    const infoBoxHeight = Math.max(108, leftBlockHeight + 24, rightBlockHeight + 24);

    doc
      .rect(left, y, contentWidth, infoBoxHeight)
      .fillAndStroke(PALETTE.champagneBeige, PALETTE.softChampagne);

    // Left column: Billing & Delivery Address
    let leftY = y + 14;
    doc
      .fillColor(PALETTE.burgundySecondary)
      .font("Helvetica-Bold")
      .fontSize(7.5)
      .text("BILLED & DELIVERED TO", boxInnerLeft, leftY, {
        width: leftColWidth,
        characterSpacing: 1.5,
      });

    leftY += 15;
    doc
      .fillColor(PALETTE.textMain)
      .font("Helvetica-Bold")
      .fontSize(10)
      .text(addr.fullName, boxInnerLeft, leftY, { width: leftColWidth });

    leftY += 15;
    doc
      .fillColor(PALETTE.textSecondary)
      .font("Helvetica")
      .fontSize(8.5)
      .text(addressLine1, boxInnerLeft, leftY, { width: leftColWidth });

    leftY += addrLine1H + 4;
    doc.text(addressLine2, boxInnerLeft, leftY, { width: leftColWidth });

    leftY += addrLine2H + 4;
    doc.text(contactLine, boxInnerLeft, leftY, { width: leftColWidth });

    // Right column: Order & Payment Details
    let rightY = y + 14;
    doc
      .fillColor(PALETTE.burgundySecondary)
      .font("Helvetica-Bold")
      .fontSize(7.5)
      .text("ORDER & PAYMENT DETAILS", boxInnerRight, rightY, {
        width: rightColWidth,
        align: "right",
        characterSpacing: 1.5,
      });

    rightY += 15;
    doc
      .fillColor(PALETTE.textMain)
      .font("Helvetica")
      .fontSize(8.5)
      .text(`Order ID: ${String(order._id)}`, boxInnerRight, rightY, {
        width: rightColWidth,
        align: "right",
      });

    rightY += 14;
    doc.text(
      `Payment Method: ${formatPaymentMethodLabel(order.paymentMethod)}`,
      boxInnerRight,
      rightY,
      { width: rightColWidth, align: "right" },
    );

    rightY += 14;
    doc
      .fillColor(PALETTE.burgundy)
      .font("Helvetica-Bold")
      .text(
        `Payment Status: ${order.paymentStatus.toUpperCase()}`,
        boxInnerRight,
        rightY,
        { width: rightColWidth, align: "right" },
      );

    rightY += 14;
    doc
      .fillColor(PALETTE.textSecondary)
      .font("Helvetica")
      .text(`Delivery: ${order.estimatedDelivery}`, boxInnerRight, rightY, {
        width: rightColWidth,
        align: "right",
      });

    y += infoBoxHeight + 22;

    // --- Itemized Product Table ---
    y = drawTableHeader(y);

    for (const item of order.items) {
      const variantDetails = [item.color, item.size].filter(Boolean).join(" · ");

      doc.font("Times-Roman").fontSize(10.5);
      const nameHeight = doc.heightOfString(item.name, { width: colProductW });

      let variantHeight = 0;
      if (variantDetails) {
        doc.font("Helvetica").fontSize(8);
        variantHeight =
          doc.heightOfString(variantDetails, { width: colProductW }) + 3;
      }

      const rowHeight = Math.max(22, nameHeight + variantHeight) + 16;

      if (y + rowHeight > bottomSafeY) {
        doc.addPage();
        y = paintPageChrome(true);
        y = drawTableHeader(y);
      }

      const textStartY = y + 8;

      doc
        .fillColor(PALETTE.textMain)
        .font("Times-Roman")
        .fontSize(10.5)
        .text(item.name, colProductX, textStartY, { width: colProductW });

      if (variantDetails) {
        doc
          .fillColor(PALETTE.textSecondary)
          .font("Helvetica")
          .fontSize(8)
          .text(variantDetails, colProductX, textStartY + nameHeight + 3, {
            width: colProductW,
          });
      }

      doc
        .fillColor(PALETTE.textMain)
        .font("Helvetica")
        .fontSize(9)
        .text(String(item.quantity), colQtyX, textStartY + 1, {
          width: colQtyW,
          align: "center",
        })
        .text(formatInr(item.unitPrice), colUnitX, textStartY + 1, {
          width: colUnitW,
          align: "right",
        })
        .font("Helvetica-Bold")
        .text(formatInr(item.lineTotal), colTotalX, textStartY + 1, {
          width: colTotalW,
          align: "right",
        });

      y += rowHeight;

      doc
        .moveTo(left, y)
        .lineTo(right, y)
        .strokeColor(PALETTE.softChampagne)
        .lineWidth(0.6)
        .stroke();
    }

    // --- Totals & Payment Summary (kept together on a single page) ---
    const hasDiscount =
      typeof order.discount === "number" && order.discount > 0;
    const totalsBlockHeight = hasDiscount ? 124 : 106;

    if (y + 18 + totalsBlockHeight > bottomSafeY) {
      doc.addPage();
      y = paintPageChrome(true);
    } else {
      y += 18;
    }

    const summaryWidth = 230;
    const summaryLeft = right - summaryWidth;
    const summaryLabelW = 115;
    const summaryValX = right - 110;
    const summaryValW = 110;

    doc
      .fillColor(PALETTE.textSecondary)
      .font("Helvetica")
      .fontSize(9)
      .text("Subtotal", summaryLeft, y, { width: summaryLabelW })
      .fillColor(PALETTE.textMain)
      .text(formatInr(order.subtotal), summaryValX, y, {
        width: summaryValW,
        align: "right",
      });

    y += 18;
    doc
      .fillColor(PALETTE.textSecondary)
      .text("Shipping", summaryLeft, y, { width: summaryLabelW })
      .fillColor(PALETTE.textMain)
      .text(
        order.shippingCharge === 0
          ? "Complimentary"
          : formatInr(order.shippingCharge),
        summaryValX,
        y,
        { width: summaryValW, align: "right" },
      );

    if (hasDiscount) {
      y += 18;
      doc
        .fillColor(PALETTE.burgundySecondary)
        .text("Discount", summaryLeft, y, { width: summaryLabelW })
        .text(`- ${formatInr(order.discount!)}`, summaryValX, y, {
          width: summaryValW,
          align: "right",
        });
    }

    y += 16;
    doc
      .rect(summaryLeft - 10, y, summaryWidth + 10, 30)
      .fillAndStroke(PALETTE.champagneBeige, PALETTE.softChampagne);

    doc
      .fillColor(PALETTE.burgundy)
      .font("Helvetica-Bold")
      .fontSize(10.5)
      .text("TOTAL", summaryLeft, y + 9, {
        width: summaryLabelW,
        characterSpacing: 1,
      })
      .text(formatInr(order.total), summaryValX, y + 9, {
        width: summaryValW,
        align: "right",
      });

    // --- Page Footers ---
    const pageRange = doc.bufferedPageRange();
    for (let i = 0; i < pageRange.count; i += 1) {
      doc.switchToPage(pageRange.start + i);

      const footerTopY = pageHeight - 58;
      doc
        .moveTo(left, footerTopY)
        .lineTo(right, footerTopY)
        .strokeColor(PALETTE.softChampagne)
        .lineWidth(0.75)
        .stroke();

      doc
        .fillColor(PALETTE.burgundySecondary)
        .font("Times-Italic")
        .fontSize(9)
        .text(
          "Thank you for choosing ATELIER. Crafted with restraint.",
          left,
          footerTopY + 10,
          { width: contentWidth - 80, lineBreak: false },
        );

      doc
        .fillColor(PALETTE.textSecondary)
        .font("Helvetica")
        .fontSize(7.5)
        .text(
          "ATELIER  ·  CURATED FASHION & HOME LIVING",
          left,
          footerTopY + 24,
          { width: contentWidth - 80, characterSpacing: 1.2, lineBreak: false },
        );

      doc
        .fillColor(PALETTE.textSecondary)
        .font("Helvetica")
        .fontSize(7.5)
        .text(`Page ${i + 1} of ${pageRange.count}`, right - 75, footerTopY + 18, {
          width: 75,
          align: "right",
          lineBreak: false,
        });
    }

    doc.end();
  });

  return {
    buffer,
    invoiceNumber,
    filename: `ATELIER-Invoice-${order.orderNumber}.pdf`,
  };
}
