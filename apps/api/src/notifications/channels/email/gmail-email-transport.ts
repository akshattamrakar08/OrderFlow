import { createTransport, type Transporter } from 'nodemailer';
import { GMAIL_SMTP } from './email.enum';
import type { EmailMessage, EmailTransport } from './email.interface';

/** Sends through a Gmail account with an app password. */
export class GmailEmailTransport implements EmailTransport {
  private readonly transporter: Transporter;

  constructor(
    private readonly user: string,
    password: string,
    private readonly fromName: string,
  ) {
    this.transporter = createTransport({
      host: GMAIL_SMTP.host,
      port: GMAIL_SMTP.port,
      secure: true,
      auth: { user, pass: password },
    });
  }

  async send(message: EmailMessage): Promise<void> {
    await this.transporter.sendMail({
      from: { name: this.fromName, address: this.user },
      to: message.to,
      subject: message.subject,
      html: message.html,
      text: message.text,
    });
  }
}
