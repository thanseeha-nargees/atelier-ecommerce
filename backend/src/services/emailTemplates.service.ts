import type { OrderDocument } from "../models/order.model.js";
import { formatPaymentMethodLabel } from "./invoice.service.js";

export interface EmailTemplateOutput {
  subject: string;
  htmlContent: string;
  textContent: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatInr(amount: number): string {
  return `₹${new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)}`;
}

function formatOrderDate(date: Date): string {
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(date);
}

function sanitizeHttpUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function buildWelcomeEmailTemplate(params: {
  customerName: string;
  storefrontUrl: string;
}): EmailTemplateOutput {
  const safeName = escapeHtml(params.customerName.trim() || "Valued Guest");
  const safeStoreUrl = sanitizeHttpUrl(params.storefrontUrl) ?? "http://localhost:3000";

  const subject = "Welcome to ATELIER";

  const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${subject}</title>
</head>
<body style="margin:0;padding:0;background-color:#F6F1EA;color:#161412;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#F6F1EA;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background-color:#FAF7F2;border:1px solid #DED5C9;">
          <tr>
            <td style="padding:32px 32px 24px 32px;border-bottom:1px solid #DED5C9;text-align:center;">
              <p style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:24px;letter-spacing:0.28em;color:#161412;">ATELIER</p>
              <p style="margin:8px 0 0 0;font-size:10px;letter-spacing:0.22em;text-transform:uppercase;color:#8C7A6B;">Modern Luxury &amp; Curated Living</p>
            </td>
          </tr>

          <tr>
            <td style="padding:36px 32px;">
              <p style="margin:0 0 12px 0;font-size:11px;letter-spacing:0.2em;text-transform:uppercase;color:#8C7A6B;">Private Client Welcome</p>
              <h1 style="margin:0 0 18px 0;font-family:Georgia,'Times New Roman',serif;font-size:28px;font-weight:400;line-height:1.25;color:#161412;">Welcome, ${safeName}.</h1>
              <p style="margin:0 0 16px 0;font-size:14px;line-height:1.7;color:#4A423B;">
                Thank you for creating your account with ATELIER. Your personal profile is now active across our six curated departments: Clothing, Watches, Footwear, Home &amp; Living, Beauty Products, and Bags.
              </p>
              <p style="margin:0 0 28px 0;font-size:14px;line-height:1.7;color:#4A423B;">
                You can now save favourite pieces to your wishlist, enjoy seamless checkout, and access your order history and downloadable invoices at any time.
              </p>

              <table role="presentation" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="background-color:#161412;">
                    <a href="${escapeHtml(safeStoreUrl)}" style="display:inline-block;padding:14px 28px;font-size:11px;font-weight:600;letter-spacing:0.22em;text-transform:uppercase;color:#F6F1EA;text-decoration:none;">
                      Explore Collection
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:22px 32px;border-top:1px solid #DED5C9;background-color:#EFE7DC;text-align:center;">
              <p style="margin:0;font-size:11px;line-height:1.6;color:#5C5147;">
                ATELIER House · Curated Fashion, Horology &amp; Living
              </p>
              <p style="margin:4px 0 0 0;font-size:11px;color:#8C7A6B;">
                This is an automated message confirming your new ATELIER account.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const textContent = [
    "ATELIER — Modern Luxury & Curated Living",
    "",
    `Welcome, ${params.customerName.trim() || "Valued Guest"}.`,
    "",
    "Thank you for creating your account with ATELIER.",
    "Your personal profile is now active across Clothing, Watches, Footwear, Home & Living, Beauty Products, and Bags.",
    "",
    `Explore the collection: ${safeStoreUrl}`,
    "",
    "ATELIER House",
  ].join("\n");

  return { subject, htmlContent, textContent };
}

export function buildOrderConfirmationEmailTemplate(params: {
  customerName: string;
  order: OrderDocument;
  invoiceNumber: string;
  storefrontUrl: string;
}): EmailTemplateOutput {
  const { order, invoiceNumber } = params;
  const safeName = escapeHtml(params.customerName.trim() || order.shippingAddress.fullName);
  const safeStoreUrl = sanitizeHttpUrl(params.storefrontUrl) ?? "http://localhost:3000";
  const orderDate = formatOrderDate(order.createdAt ?? new Date());
  const paymentMethodLabel = formatPaymentMethodLabel(order.paymentMethod);
  const paymentStatusLabel =
    order.paymentStatus === "paid"
      ? "Paid"
      : order.paymentMethod === "cod"
        ? "Pending (Pay on Delivery)"
        : "Pending";

  const discountAmount = order.discount ?? 0;

  const subject = `Order Confirmed · ${order.orderNumber} — ATELIER`;

  const itemRowsHtml = order.items
    .map((item) => {
      const safeItemName = escapeHtml(item.name);
      const variantParts = [item.color, item.size].filter(Boolean).map((v) => escapeHtml(String(v)));
      const variantLine =
        variantParts.length > 0
          ? `<p style="margin:3px 0 0 0;font-size:11px;color:#8C7A6B;">${variantParts.join(" · ")}</p>`
          : "";
      const imgUrl = sanitizeHttpUrl(item.image);
      const imageCell = imgUrl
        ? `<td width="64" valign="top" style="padding:12px 12px 12px 0;border-bottom:1px solid #EAE2D7;">
            <img src="${escapeHtml(imgUrl)}" alt="${safeItemName}" width="56" height="70" style="display:block;width:56px;height:70px;object-fit:cover;background-color:#EFE7DC;" />
           </td>`
        : "";

      return `<tr>
        ${imageCell}
        <td valign="top" style="padding:12px 8px 12px 0;border-bottom:1px solid #EAE2D7;">
          <p style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:15px;color:#161412;">${safeItemName}</p>
          ${variantLine}
          <p style="margin:4px 0 0 0;font-size:12px;color:#5C5147;">Qty: ${item.quantity} × ${formatInr(item.unitPrice)}</p>
        </td>
        <td valign="top" align="right" style="padding:12px 0;border-bottom:1px solid #EAE2D7;white-space:nowrap;font-size:13px;font-weight:600;color:#161412;">
          ${formatInr(item.lineTotal)}
        </td>
      </tr>`;
    })
    .join("");

  const shippingDisplay =
    order.shippingCharge === 0 ? "Complimentary" : formatInr(order.shippingCharge);

  const discountRowHtml =
    discountAmount > 0
      ? `<tr>
          <td style="padding:4px 0;font-size:13px;color:#5C5147;">Discount</td>
          <td align="right" style="padding:4px 0;font-size:13px;color:#161412;">-${formatInr(discountAmount)}</td>
        </tr>`
      : "";

  const addr = order.shippingAddress;
  const orderDetailUrl = `${safeStoreUrl.replace(/\/+$/, "")}/orders/${encodeURIComponent(String(order._id))}`;

  const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F6F1EA;color:#161412;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#F6F1EA;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;background-color:#FAF7F2;border:1px solid #DED5C9;">
          <tr>
            <td style="padding:28px 32px 22px 32px;border-bottom:1px solid #DED5C9;text-align:center;">
              <p style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:24px;letter-spacing:0.28em;color:#161412;">ATELIER</p>
              <p style="margin:8px 0 0 0;font-size:10px;letter-spacing:0.22em;text-transform:uppercase;color:#8C7A6B;">Order Confirmation &amp; Tax Invoice</p>
            </td>
          </tr>

          <tr>
            <td style="padding:32px;">
              <p style="margin:0 0 10px 0;font-size:11px;letter-spacing:0.2em;text-transform:uppercase;color:#8C7A6B;">Order Confirmed</p>
              <h1 style="margin:0 0 14px 0;font-family:Georgia,'Times New Roman',serif;font-size:26px;font-weight:400;line-height:1.25;color:#161412;">
                Thank you for your order, ${safeName}.
              </h1>
              <p style="margin:0 0 24px 0;font-size:14px;line-height:1.65;color:#4A423B;">
                Your order <strong>${escapeHtml(order.orderNumber)}</strong> has been confirmed. Your official ATELIER PDF invoice (<strong>${escapeHtml(invoiceNumber)}</strong>) is attached to this email.
              </p>

              <!-- Order Meta Box -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#EFE7DC;border:1px solid #DED5C9;margin-bottom:24px;">
                <tr>
                  <td style="padding:16px 18px;font-size:12px;line-height:1.7;color:#161412;">
                    <strong>Order Number:</strong> ${escapeHtml(order.orderNumber)}<br />
                    <strong>Invoice Number:</strong> ${escapeHtml(invoiceNumber)}<br />
                    <strong>Order Date:</strong> ${escapeHtml(orderDate)}<br />
                    <strong>Payment Method:</strong> ${escapeHtml(paymentMethodLabel)} (${escapeHtml(paymentStatusLabel)})<br />
                    <strong>Estimated Delivery:</strong> ${escapeHtml(order.estimatedDelivery)}
                  </td>
                </tr>
              </table>

              <!-- Items -->
              <p style="margin:0 0 8px 0;font-size:11px;letter-spacing:0.2em;text-transform:uppercase;color:#8C7A6B;">Order Summary</p>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #DED5C9;">
                ${itemRowsHtml}
              </table>

              <!-- Totals -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:16px;padding-bottom:20px;border-bottom:1px solid #DED5C9;">
                <tr>
                  <td style="padding:4px 0;font-size:13px;color:#5C5147;">Subtotal</td>
                  <td align="right" style="padding:4px 0;font-size:13px;color:#161412;">${formatInr(order.subtotal)}</td>
                </tr>
                <tr>
                  <td style="padding:4px 0;font-size:13px;color:#5C5147;">Shipping</td>
                  <td align="right" style="padding:4px 0;font-size:13px;color:#161412;">${shippingDisplay}</td>
                </tr>
                ${discountRowHtml}
                <tr>
                  <td style="padding:10px 0 0 0;font-family:Georgia,'Times New Roman',serif;font-size:17px;color:#161412;border-top:1px solid #DED5C9;">Total</td>
                  <td align="right" style="padding:10px 0 0 0;font-family:Georgia,'Times New Roman',serif;font-size:17px;font-weight:600;color:#161412;border-top:1px solid #DED5C9;">${formatInr(order.total)}</td>
                </tr>
              </table>

              <!-- Delivery Address -->
              <p style="margin:20px 0 6px 0;font-size:11px;letter-spacing:0.2em;text-transform:uppercase;color:#8C7A6B;">Delivery Address</p>
              <p style="margin:0 0 24px 0;font-size:13px;line-height:1.65;color:#4A423B;">
                ${escapeHtml(addr.fullName)}<br />
                ${escapeHtml(addr.houseApartment)}, ${escapeHtml(addr.streetArea)}<br />
                ${escapeHtml(addr.city)}, ${escapeHtml(addr.state)} — ${escapeHtml(addr.pinCode)}<br />
                Phone: ${escapeHtml(addr.phone)}
              </p>

              <table role="presentation" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="background-color:#161412;">
                    <a href="${escapeHtml(orderDetailUrl)}" style="display:inline-block;padding:13px 26px;font-size:11px;font-weight:600;letter-spacing:0.22em;text-transform:uppercase;color:#F6F1EA;text-decoration:none;">
                      View Order Details
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:20px 32px;border-top:1px solid #DED5C9;background-color:#EFE7DC;text-align:center;">
              <p style="margin:0;font-size:11px;line-height:1.6;color:#5C5147;">
                Your PDF invoice is attached to this email and also available anytime under My Orders.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const itemsText = order.items
    .map((item) => {
      const variant = [item.color, item.size].filter(Boolean).join(" / ");
      return `- ${item.name}${variant ? ` (${variant})` : ""} × ${item.quantity} @ ${formatInr(item.unitPrice)} = ${formatInr(item.lineTotal)}`;
    })
    .join("\n");

  const textContent = [
    "ATELIER — Order Confirmation",
    "",
    `Thank you for your order, ${params.customerName.trim() || addr.fullName}.`,
    `Order Number: ${order.orderNumber}`,
    `Invoice Number: ${invoiceNumber}`,
    `Order Date: ${orderDate}`,
    `Payment Method: ${paymentMethodLabel} (${paymentStatusLabel})`,
    `Estimated Delivery: ${order.estimatedDelivery}`,
    "",
    "Items:",
    itemsText,
    "",
    `Subtotal: ${formatInr(order.subtotal)}`,
    `Shipping: ${shippingDisplay}`,
    ...(discountAmount > 0 ? [`Discount: -${formatInr(discountAmount)}`] : []),
    `Total: ${formatInr(order.total)}`,
    "",
    "Delivery Address:",
    `${addr.fullName}`,
    `${addr.houseApartment}, ${addr.streetArea}`,
    `${addr.city}, ${addr.state} - ${addr.pinCode}`,
    `Phone: ${addr.phone}`,
    "",
    "Your official PDF invoice is attached to this email.",
    `View your order: ${orderDetailUrl}`,
  ].join("\n");

  return { subject, htmlContent, textContent };
}

export function buildPasswordResetEmailTemplate(params: {
  customerName: string;
  resetUrl: string;
  expiresInMinutes: number;
}): EmailTemplateOutput {
  const safeName = escapeHtml(params.customerName.trim() || "Valued Guest");
  const safeResetUrl = sanitizeHttpUrl(params.resetUrl) ?? "http://localhost:3000/forgot-password";
  const subject = "Reset Your ATELIER Password";

  const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${subject}</title>
</head>
<body style="margin:0;padding:0;background-color:#FBF9F6;color:#1B1C1A;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#FBF9F6;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background-color:#FFFFFF;border:1px solid #D8C4A8;">
          <tr>
            <td style="padding:32px 32px 24px 32px;border-bottom:1px solid #D8C4A8;text-align:center;">
              <p style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:24px;letter-spacing:0.28em;color:#3D0014;">ATELIER</p>
              <p style="margin:8px 0 0 0;font-size:10px;letter-spacing:0.22em;text-transform:uppercase;color:#615E58;">Account Security</p>
            </td>
          </tr>

          <tr>
            <td style="padding:36px 32px;">
              <p style="margin:0 0 12px 0;font-size:11px;letter-spacing:0.2em;text-transform:uppercase;color:#5A1428;">Password Reset</p>
              <h1 style="margin:0 0 18px 0;font-family:Georgia,'Times New Roman',serif;font-size:26px;font-weight:400;line-height:1.25;color:#1B1C1A;">Reset Your Password</h1>
              <p style="margin:0 0 16px 0;font-size:14px;line-height:1.7;color:#615E58;">
                Hello ${safeName},
              </p>
              <p style="margin:0 0 24px 0;font-size:14px;line-height:1.7;color:#615E58;">
                We received a request to reset the password for your ATELIER customer account. Use the button below to choose a new password. This link is valid for ${params.expiresInMinutes} minutes and can be used only once.
              </p>

              <table role="presentation" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="background-color:#3D0014;">
                    <a href="${escapeHtml(safeResetUrl)}" style="display:inline-block;padding:14px 28px;font-size:11px;font-weight:600;letter-spacing:0.22em;text-transform:uppercase;color:#FFFFFF;text-decoration:none;">
                      Reset Password
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin:24px 0 0 0;font-size:12px;line-height:1.6;color:#615E58;">
                If you did not request a password reset, you can safely ignore this email—your existing password remains unchanged.
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding:20px 32px;border-top:1px solid #D8C4A8;background-color:#E8E2DA;text-align:center;">
              <p style="margin:0;font-size:11px;line-height:1.6;color:#615E58;">
                ATELIER House · Automated Account Security Notice
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const textContent = [
    "ATELIER — Reset Your Password",
    "",
    `Hello ${params.customerName.trim() || "Valued Guest"},`,
    "",
    "We received a request to reset the password for your ATELIER customer account.",
    `This link is valid for ${params.expiresInMinutes} minutes and can be used only once:`,
    safeResetUrl,
    "",
    "If you did not request a password reset, you can safely ignore this email.",
  ].join("\n");

  return { subject, htmlContent, textContent };
}
