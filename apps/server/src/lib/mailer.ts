import nodemailer from 'nodemailer';

export interface Mailer { send(to: string, subject: string, text: string, replyTo?: string): Promise<void>; close(): void }

export function createMailer(smtpUrl: string, from: string): Mailer {
  const transport = nodemailer.createTransport(smtpUrl);
  return {
    async send(to, subject, text, replyTo) {
      await transport.sendMail({ from, to, subject, text, ...(replyTo ? { replyTo } : {}) });
    },
    close: () => transport.close(),
  };
}
