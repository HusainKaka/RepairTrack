import nodemailer from "nodemailer";
import { env } from "../config/env.js";

export interface MailMessage {
  to: string;
  from?: string;
  replyTo?: string;
  subject: string;
  text: string;
  html?: string;
  attachments?: Array<{ filename: string; content: Buffer; contentType: string; cid?: string }>;
}

export interface MailProvider {
  send(message: MailMessage): Promise<{ providerId: string }>;
}

export class MailNotAccepted extends Error { }

class SmtpMailProvider implements MailProvider {
  private readonly transport = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    requireTLS: true,
    disableFileAccess: true,
    disableUrlAccess: true,
    auth: env.SMTP_USER && env.SMTP_PASSWORD ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined
  });

  async send(message: MailMessage): Promise<{ providerId: string }> {
    const result = await this.transport.sendMail({ from: env.SMTP_FROM, ...message }).catch((error: { responseCode?: number }) => {
      if (error.responseCode && error.responseCode >= 400 && error.responseCode < 600) throw new MailNotAccepted();
      throw error;
    });
    if (!result.accepted.length) throw new MailNotAccepted();
    return { providerId: result.messageId };
  }
}

class UnconfiguredMailProvider implements MailProvider {
  async send(): Promise<{ providerId: string }> {
    throw new MailNotAccepted("Email provider is not configured");
  }
}

export const mailProvider: MailProvider = env.SMTP_HOST ? new SmtpMailProvider() : new UnconfiguredMailProvider();

