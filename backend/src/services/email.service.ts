import { env } from "../config/env.js";
import { Order, type OrderDocument } from "../models/order.model.js";
import { User } from "../models/user.model.js";
import {
  buildOrderConfirmationEmailTemplate,
  buildPasswordResetEmailTemplate,
  buildWelcomeEmailTemplate,
} from "./emailTemplates.service.js";
import { generateOrderInvoicePdf } from "./invoice.service.js";

const BREVO_SMTP_ENDPOINT = "https://api.brevo.com/v3/smtp/email";
const BREVO_TIMEOUT_MS = 10_000;
const MAX_RETRY_ATTEMPTS = 2;
const RETRYABLE_HTTP_STATUSES = new Set([429, 500, 502, 503, 504]);

export interface EmailAttachment {
  name: string;
  contentBase64: string;
}

export interface SendEmailInput {
  toEmail: string;
  toName: string;
  subject: string;
  htmlContent: string;
  textContent: string;
  attachments?: EmailAttachment[];
}

export interface SendEmailResult {
  sent: boolean;
  skipped?: boolean;
  messageId?: string;
  error?: string;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableStatus(status: number): boolean {
  return RETRYABLE_HTTP_STATUSES.has(status);
}

/**
 * Reusable Brevo Transactional Email API client with bounded retries and timeout.
 * Never throws on provider failure so caller workflows remain resilient.
 */
export async function sendBrevoTransactionalEmail(
  input: SendEmailInput,
): Promise<SendEmailResult> {
  const { apiKey, senderEmail, senderName } = env.brevo;
  if (!apiKey || !senderEmail) {
    return {
      sent: false,
      skipped: true,
      error: "Brevo email credentials (BREVO_API_KEY / BREVO_SENDER_EMAIL) are not configured.",
    };
  }

  const payload: Record<string, unknown> = {
    sender: {
      name: senderName,
      email: senderEmail,
    },
    to: [
      {
        email: input.toEmail,
        name: input.toName,
      },
    ],
    subject: input.subject,
    htmlContent: input.htmlContent,
    textContent: input.textContent,
  };

  if (input.attachments && input.attachments.length > 0) {
    payload.attachment = input.attachments.map((att) => ({
      name: att.name,
      content: att.contentBase64,
    }));
  }

  const serializedBody = JSON.stringify(payload);
  let lastError = "Unable to deliver email via Brevo.";

  for (let attempt = 0; attempt <= MAX_RETRY_ATTEMPTS; attempt++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), BREVO_TIMEOUT_MS);

    try {
      const response = await fetch(BREVO_SMTP_ENDPOINT, {
        method: "POST",
        headers: {
          "api-key": apiKey,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: serializedBody,
        signal: controller.signal,
      });

      if (response.ok) {
        const body = (await response.json().catch(() => ({}))) as {
          messageId?: string;
        };
        return {
          sent: true,
          messageId: body.messageId,
        };
      }

      const errorBody = (await response.json().catch(() => ({}))) as {
        message?: string;
        code?: string;
      };
      lastError = errorBody.message
        ? `Brevo HTTP ${response.status}: ${errorBody.message}`
        : `Brevo HTTP ${response.status}`;

      if (!isRetryableStatus(response.status) || attempt === MAX_RETRY_ATTEMPTS) {
        return { sent: false, error: lastError };
      }
    } catch (error: unknown) {
      if (error instanceof DOMException && error.name === "AbortError") {
        lastError = "Brevo request timed out.";
      } else {
        lastError =
          error instanceof Error ? error.message : "Network error contacting Brevo.";
      }

      if (attempt === MAX_RETRY_ATTEMPTS) {
        return { sent: false, error: lastError };
      }
    } finally {
      clearTimeout(timeoutId);
    }

    await sleep(500 * Math.pow(2, attempt));
  }

  return { sent: false, error: lastError };
}

/**
 * Sends a one-time welcome email to a newly registered customer.
 * Uses MongoDB atomic status claiming so retries or subsequent logins never duplicate.
 */
export async function sendWelcomeEmailForUser(userId: string): Promise<void> {
  try {
    const claimedUser = await User.findOneAndUpdate(
      {
        _id: userId,
        role: "customer",
        welcomeEmailStatus: { $in: ["pending", "failed"] },
      },
      {
        $set: { welcomeEmailStatus: "sending" },
      },
      { returnDocument: "after" },
    ).exec();

    if (!claimedUser) {
      return;
    }

    const template = buildWelcomeEmailTemplate({
      customerName: claimedUser.name,
      storefrontUrl: env.storefrontUrl,
    });

    const result = await sendBrevoTransactionalEmail({
      toEmail: claimedUser.email,
      toName: claimedUser.name,
      subject: template.subject,
      htmlContent: template.htmlContent,
      textContent: template.textContent,
    });

    if (result.sent) {
      await User.updateOne(
        { _id: claimedUser._id },
        {
          $set: {
            welcomeEmailStatus: "sent",
            welcomeEmailSentAt: new Date(),
            ...(result.messageId ? { welcomeEmailMessageId: result.messageId } : {}),
          },
          $unset: { welcomeEmailError: "" },
        },
      ).exec();
      console.info(`[email] welcome sent userId=${String(claimedUser._id)}`);
      return;
    }

    await User.updateOne(
      { _id: claimedUser._id },
      {
        $set: {
          welcomeEmailStatus: "failed",
          welcomeEmailError: (result.error ?? "Delivery failed").slice(0, 300),
        },
      },
    ).exec();
    console.warn(
      `[email] welcome not_sent userId=${String(claimedUser._id)} reason=${result.error ?? "unknown"}`,
    );
  } catch (error: unknown) {
    console.error(
      "[email] welcome unexpected error:",
      error instanceof Error ? error.message : "unknown",
    );
  }
}

/**
 * Sends an order confirmation email with PDF invoice attachment for a confirmed order.
 * Only triggers for COD orders or PAID Razorpay orders, and uses DB-backed idempotency.
 */
export async function sendOrderConfirmationEmailForOrder(
  orderId: string,
): Promise<void> {
  try {
    const claimedOrder: OrderDocument | null = await Order.findOneAndUpdate(
      {
        _id: orderId,
        orderStatus: "confirmed",
        confirmationEmailStatus: { $in: ["pending", "failed"] },
        $or: [{ paymentMethod: "cod" }, { paymentStatus: "paid" }],
      },
      {
        $set: { confirmationEmailStatus: "sending" },
      },
      { returnDocument: "after" },
    ).exec();

    if (!claimedOrder) {
      return;
    }

    const customer = await User.findById(claimedOrder.user)
      .select("name email")
      .exec();

    if (!customer || !customer.email) {
      await Order.updateOne(
        { _id: claimedOrder._id },
        {
          $set: {
            confirmationEmailStatus: "failed",
            confirmationEmailError: "Authenticated customer email record not found.",
          },
        },
      ).exec();
      return;
    }

    const invoice = await generateOrderInvoicePdf(claimedOrder);
    const template = buildOrderConfirmationEmailTemplate({
      customerName: customer.name,
      order: claimedOrder,
      invoiceNumber: invoice.invoiceNumber,
      storefrontUrl: env.storefrontUrl,
    });

    const result = await sendBrevoTransactionalEmail({
      toEmail: customer.email,
      toName: customer.name,
      subject: template.subject,
      htmlContent: template.htmlContent,
      textContent: template.textContent,
      attachments: [
        {
          name: invoice.filename,
          contentBase64: invoice.buffer.toString("base64"),
        },
      ],
    });

    if (result.sent) {
      await Order.updateOne(
        { _id: claimedOrder._id },
        {
          $set: {
            confirmationEmailStatus: "sent",
            confirmationEmailSentAt: new Date(),
            ...(result.messageId
              ? { confirmationEmailMessageId: result.messageId }
              : {}),
          },
          $unset: { confirmationEmailError: "" },
        },
      ).exec();
      console.info(
        `[email] order_confirmation sent orderId=${String(claimedOrder._id)} orderNumber=${claimedOrder.orderNumber}`,
      );
      return;
    }

    await Order.updateOne(
      { _id: claimedOrder._id },
      {
        $set: {
          confirmationEmailStatus: "failed",
          confirmationEmailError: (result.error ?? "Delivery failed").slice(0, 300),
        },
      },
    ).exec();
    console.warn(
      `[email] order_confirmation not_sent orderId=${String(claimedOrder._id)} reason=${result.error ?? "unknown"}`,
    );
  } catch (error: unknown) {
    console.error(
      "[email] order_confirmation unexpected error:",
      error instanceof Error ? error.message : "unknown",
    );
  }
}

/**
 * Sends a single-use password reset email via Brevo without logging tokens or API keys.
 */
export async function sendPasswordResetEmail(params: {
  email: string;
  name: string;
  resetUrl: string;
  expiresInMinutes: number;
}): Promise<SendEmailResult> {
  const template = buildPasswordResetEmailTemplate({
    customerName: params.name,
    resetUrl: params.resetUrl,
    expiresInMinutes: params.expiresInMinutes,
  });

  const result = await sendBrevoTransactionalEmail({
    toEmail: params.email,
    toName: params.name,
    subject: template.subject,
    htmlContent: template.htmlContent,
    textContent: template.textContent,
  });

  if (result.sent) {
    console.info("[email] password_reset sent");
  } else {
    console.warn(`[email] password_reset not_sent reason=${result.error ?? "unknown"}`);
  }

  return result;
}
