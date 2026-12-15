import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly apiKey = process.env.BREVO_API_KEY;
  private readonly senderName = process.env.BREVO_SENDER_NAME || 'The Virtue College';
  private readonly senderEmail = process.env.BREVO_SENDER_EMAIL;

  constructor() {
    if (!this.apiKey || !this.senderEmail) {
      this.logger.warn('⚠️ BREVO_API_KEY or BREVO_SENDER_EMAIL missing — emails will fail.');
    } else {
      this.logger.log(`Email service ready via Brevo (sender: ${this.senderEmail})`);
    }
  }

  async sendEmail(to: string, subject: string, html: string) {
    if (!this.apiKey || !this.senderEmail) {
      throw new Error('Email not configured: set BREVO_API_KEY and BREVO_SENDER_EMAIL on Render');
    }

    this.logger.log(`Attempting to send email to: ${to}`);

    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'accept': 'application/json',
        'api-key': this.apiKey,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        sender: { name: this.senderName, email: this.senderEmail },
        to: [{ email: to }],
        subject,
        htmlContent: html,
      }),
    });

    if (!res.ok) {
      const text = await res.text();
      this.logger.error(`❌ Brevo rejected email to ${to} (${res.status}): ${text}`);
      throw new Error(`Failed to send email: ${res.status} ${text}`);
    }

    const data = await res.json();
    this.logger.log(`✅ Email sent successfully to ${to}. Message ID: ${data.messageId}`);
    return data;
  }

  async sendParentWelcomeEmail(parentEmail: string, parentName: string, password: string) {
    const subject = 'Welcome to The Virtue College Parent Portal';
    const html = `
      <div style="font-family: Arial, sans-serif; padding: 20px; border: 1px solid #ddd; border-radius: 5px;">
        <h2 style="color: #5C4033;">Welcome to The Virtue College, ${parentName}!</h2>
        <p>Your parent portal account has been successfully created.</p>
        
        <div style="background-color: #f9f9f9; padding: 15px; border-radius: 5px; margin: 20px 0;">
          <p><strong>Login Email:</strong> ${parentEmail}</p>
          <p><strong>Temporary Password:</strong> ${password}</p>
        </div>
        
        <p style="color: red; font-size: 12px;">Please change your password after your first login for security purposes.</p>
        <p>Best regards,<br>The Virtue College Administration</p>
      </div>
    `;

    return this.sendEmail(parentEmail, subject, html);
  }
}