const nodemailer = require('nodemailer');

const getSenderEmail = () => {
  if (process.env.EMAIL_USER && process.env.EMAIL_USER.trim()) {
    return process.env.EMAIL_USER.trim();
  }
  return '';
};

/**
 * Creates and configures Nodemailer Transporter
 */
const createTransporter = () => {
  const emailUser = getSenderEmail();
  const emailPass = process.env.EMAIL_PASS || process.env.GMAIL_APP_PASSWORD;

  if (emailUser && emailPass && emailPass.trim()) {
    return nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: emailUser,
        pass: emailPass.trim().replace(/\s+/g, ''), // remove accidental spaces in app password
      },
    });
  }

  // Return null if no app password configured
  return null;
};

/**
 * Sends email via Brevo HTTP API (port 443 - works on Render free tier where SMTP is blocked)
 */
const sendViaBrevo = async ({ apiKey, senderEmail, toEmail, subject, text, html }) => {
  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'accept': 'application/json',
      'content-type': 'application/json',
      'api-key': apiKey.trim(),
    },
    body: JSON.stringify({
      sender: { name: 'Peervo Verification', email: senderEmail },
      to: [{ email: toEmail }],
      subject,
      textContent: text,
      htmlContent: html,
    }),
  });

  if (!response.ok) {
    const errBody = await response.text();
    throw new Error(`Brevo API ${response.status}: ${errBody}`);
  }

  const data = await response.json();
  return data.messageId || 'brevo-sent';
};

/**
 * Sends email via Google Apps Script HTTPS webhook (uses user's Gmail over port 443)
 */
const sendViaWebhook = async ({ webhookUrl, toEmail, subject, text, html }) => {
  const response = await fetch(webhookUrl.trim(), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ to: toEmail, subject, text, html }),
  });

  if (!response.ok) {
    const errBody = await response.text();
    throw new Error(`Webhook ${response.status}: ${errBody}`);
  }

  return 'webhook-sent';
};

/**
 * Sends a 6-digit OTP verification email to user
 */
const sendOtpEmail = async (toEmail, otpCode, userName = 'Student') => {
  const transporter = createTransporter();
  const senderEmail = getSenderEmail();
  const brevoApiKey = process.env.BREVO_API_KEY;
  const emailWebhookUrl = process.env.EMAIL_WEBHOOK_URL;

  const htmlTemplate = `
  <!DOCTYPE html>
  <html>
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Verify Your Peervo Account</title>
  </head>
  <body style="margin: 0; padding: 0; background-color: #020617; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #f8fafc;">
    <table align="center" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 600px; margin: 40px auto; background-color: #0f172a; border-radius: 24px; border: 1px solid #1e293b; overflow: hidden; box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5);">
      <!-- Header with Gradient Accent -->
      <tr>
        <td style="padding: 36px 40px 20px 40px; text-align: center; background: linear-gradient(135deg, rgba(79, 70, 229, 0.15), rgba(147, 51, 234, 0.15)); border-bottom: 1px solid #1e293b;">
          <div style="display: inline-block; width: 48px; height: 48px; line-height: 48px; background: linear-gradient(135deg, #4f46e5, #9333ea); border-radius: 14px; color: #ffffff; font-size: 24px; font-weight: 800; text-align: center; margin-bottom: 12px; box-shadow: 0 10px 20px -5px rgba(79, 70, 229, 0.4);">
            P
          </div>
          <h1 style="margin: 0; color: #ffffff; font-size: 24px; font-weight: 800; letter-spacing: -0.5px;">Peervo</h1>
          <p style="margin: 6px 0 0 0; color: #94a3b8; font-size: 13px; font-weight: 500;">Student Portfolio & Collaboration Platform</p>
        </td>
      </tr>

      <!-- Body Content -->
      <tr>
        <td style="padding: 40px;">
          <h2 style="margin: 0 0 16px 0; color: #ffffff; font-size: 20px; font-weight: 700;">Account Verification</h2>
          <p style="margin: 0 0 24px 0; color: #cbd5e1; font-size: 15px; line-height: 1.6;">
            Hi <strong style="color: #ffffff;">${userName}</strong>, welcome to Peervo! Please use the 6-digit verification code below to confirm your real email address and activate your account.
          </p>

          <!-- OTP Code Box -->
          <div style="background-color: #020617; border: 1px solid #312e81; border-radius: 16px; padding: 24px; text-align: center; margin: 30px 0;">
            <span style="display: block; color: #818cf8; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.5px; margin-bottom: 8px;">Your Verification Code</span>
            <div style="font-family: 'Courier New', Courier, monospace; font-size: 38px; font-weight: 800; letter-spacing: 10px; color: #ffffff; text-shadow: 0 0 20px rgba(99, 102, 241, 0.5); padding-left: 10px;">
              ${otpCode}
            </div>
            <span style="display: block; color: #64748b; font-size: 12px; margin-top: 10px;">⏱️ Code expires in <strong>10 minutes</strong></span>
          </div>

          <p style="margin: 0 0 16px 0; color: #94a3b8; font-size: 13px; line-height: 1.5;">
            🔒 <strong>Security Notice:</strong> If you did not attempt to register an account on Peervo, please ignore this email. Never share your verification code with anyone.
          </p>
        </td>
      </tr>

      <!-- Footer -->
      <tr>
        <td style="padding: 24px 40px; background-color: #020617; border-top: 1px solid #1e293b; text-align: center;">
          <p style="margin: 0; color: #475569; font-size: 12px;">
            &copy; ${new Date().getFullYear()} Peervo Platform. All rights reserved.
          </p>
        </td>
      </tr>
    </table>
  </body>
  </html>
  `;

  const subject = `🔐 Your Peervo Verification Code: ${otpCode}`;
  const text = `Your Peervo verification code is: ${otpCode}. It expires in 10 minutes.`;

  // 1. Prefer HTTPS email providers on cloud hosts (Render free tier blocks outbound SMTP ports)
  if (brevoApiKey && brevoApiKey.trim() && senderEmail) {
    try {
      const messageId = await sendViaBrevo({
        apiKey: brevoApiKey,
        senderEmail,
        toEmail,
        subject,
        text,
        html: htmlTemplate,
      });
      console.log(`✅ Verification email sent via Brevo to ${toEmail} (Message ID: ${messageId})`);
      return { success: true, messageId };
    } catch (error) {
      console.error(`❌ Brevo failed for ${toEmail}:`, error.message);
      return { success: false, error: error.message };
    }
  }

  if (emailWebhookUrl && emailWebhookUrl.trim()) {
    try {
      const messageId = await sendViaWebhook({
        webhookUrl: emailWebhookUrl,
        toEmail,
        subject,
        text,
        html: htmlTemplate,
      });
      console.log(`✅ Verification email sent via Webhook to ${toEmail}`);
      return { success: true, messageId };
    } catch (error) {
      console.error(`❌ Email webhook failed for ${toEmail}:`, error.message);
      return { success: false, error: error.message };
    }
  }

  if (!transporter) {
    if (process.env.NODE_ENV !== 'production') {
      console.log(`📨 [EMAIL SIMULATION] Verification OTP for ${toEmail}: ${otpCode}`);
    }
    return { success: true, simulated: true, otpCode };
  }

  try {
    const info = await transporter.sendMail({
      from: `"Peervo Verification" <${senderEmail}>`,
      to: toEmail,
      subject,
      text,
      html: htmlTemplate,
    });

    console.log(`✅ Verification email sent to ${toEmail} (Message ID: ${info.messageId})`);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error(`❌ Failed to send verification email to ${toEmail}:`, error.message);
    if (process.env.NODE_ENV !== 'production') {
      console.log(`📨 [EMAIL DELIVERY FAILED] Development OTP for ${toEmail}: ${otpCode}`);
    }
    return { success: false, error: error.message, fallbackCode: otpCode };
  }
};

module.exports = { sendOtpEmail };
