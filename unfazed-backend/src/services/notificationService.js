
import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT),
  secure: Number(process.env.SMTP_PORT) === 465,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS
  }
});

export async function notify(event, payload = {}) {
  try {
    const recipient = payload.email;

    if (!recipient) {
      console.log(`[notification:${event}] No recipient email provided.`);
      return { queued: false, reason: 'No recipient email' };
    }

    const subject = payload.subject || 'Unfazed Notification';

    const message = payload.message ||
      `You have a new notification from Unfazed: ${event}`;

    await transporter.sendMail({
      from: process.env.EMAIL_FROM,
      to: recipient,
      subject,
      text: message
    });

    console.log(`[notification:${event}] Email sent to ${recipient}`);

    return { queued: true, event };

  } catch (error) {
    console.error(`[notification:${event}] Email failed:`, error.message);

    return { queued: false, event, error: error.message };
  }
}
