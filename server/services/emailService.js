const nodemailer = require('nodemailer');

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const getSenderEmail = () => {
  if (process.env.EMAIL_USER && process.env.EMAIL_USER.trim()) {
    return process.env.EMAIL_USER.trim();
  }
  return '';
};

/**
 * Returns a Nodemailer transporter only when SMTP credentials are present.
 * On Render free tier, outbound SMTP (port 465/587) is blocked, so this
 * returns null by default unless EMAIL_USER + EMAIL_PASS are both set.
 */
const createTransporter = () => {
  const emailUser = getSenderEmail();
  const emailPass = (process.env.EMAIL_PASS || process.env.GMAIL_APP_PASSWORD || '').trim().replace(/\s+/g, '');

  if (emailUser && emailPass) {
    return nodemailer.createTransport({
      service: 'gmail',
      auth: { user: emailUser, pass: emailPass },
    });
  }
  return null;
};

// ---------------------------------------------------------------------------
// HTTPS delivery methods (work on Render free tier — no outbound SMTP needed)
// ---------------------------------------------------------------------------

/**
 * Sends via Brevo HTTP API (port 443).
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
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    const errBody = await response.text();
    throw new Error(`Brevo API ${response.status}: ${errBody}`);
  }

  const data = await response.json();
  return data.messageId || 'brevo-sent';
};

/**
 * Sends via Google Apps Script webhook (port 443).
 * The Apps Script calls GmailApp.sendEmail internally.
 */
const sendViaWebhook = async ({ webhookUrl, toEmail, subject, text, html }) => {
  const response = await fetch(webhookUrl.trim(), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ to: toEmail, subject, text, html }),
    // Apps Script redirects; follow them
    redirect: 'follow',
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    const errBody = await response.text();
    throw new Error(`Webhook ${response.status}: ${errBody}`);
  }

  return 'webhook-sent';
};

// ---------------------------------------------------------------------------
// Main exported function
// ---------------------------------------------------------------------------

/**
 * Sends a 6-digit OTP verification email.
 *
 * Priority order:
 *   1. Brevo HTTP API  (if BREVO_API_KEY is set)
 *   2. Google Apps Script webhook (if EMAIL_WEBHOOK_URL is set)
 *   3. Nodemailer SMTP  (if EMAIL_USER + EMAIL_PASS are set — blocked on Render free)
 *   4. Simulate (dev only — returns success: true, simulated: true)
 */
const sendOtpEmail = async (toEmail, otpCode, userName = 'Student') => {
  console.log(`[emailService] sendOtpEmail → ${toEmail}`);

  const brevoApiKey = process.env.BREVO_API_KEY;
  const emailWebhookUrl = process.env.EMAIL_WEBHOOK_URL;
  const senderEmail = getSenderEmail();

  console.log(`[emailService] BREVO_API_KEY: ${brevoApiKey ? 'set' : 'NOT set'}`);
  console.log(`[emailService] EMAIL_WEBHOOK_URL: ${emailWebhookUrl ? 'set' : 'NOT set'}`);
  console.log(`[emailService] EMAIL_USER: ${senderEmail ? senderEmail : 'NOT set'}`);

  // ── HTML email template ───────────────────────────────────────────────────
  const htmlTemplate = `
  <!DOCTYPE html>
  <html>
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Verify Your Peervo Account</title>
  </head>
  <body style="margin:0;padding:0;background-color:#020617;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f8fafc;">
    <table align="center" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width:600px;margin:40px auto;background-color:#0f172a;border-radius:24px;border:1px solid #1e293b;overflow:hidden;box-shadow:0 25px 50px -12px rgba(0,0,0,.5);">
      <tr>
        <td style="padding:36px 40px 20px 40px;text-align:center;background:linear-gradient(135deg,rgba(79,70,229,.15),rgba(147,51,234,.15));border-bottom:1px solid #1e293b;">
          <div style="display:inline-block;width:48px;height:48px;line-height:48px;background:linear-gradient(135deg,#4f46e5,#9333ea);border-radius:14px;color:#fff;font-size:24px;font-weight:800;text-align:center;margin-bottom:12px;">P</div>
          <h1 style="margin:0;color:#fff;font-size:24px;font-weight:800;">Peervo</h1>
          <p style="margin:6px 0 0 0;color:#94a3b8;font-size:13px;">Student Portfolio &amp; Collaboration Platform</p>
        </td>
      </tr>
      <tr>
        <td style="padding:40px;">
          <h2 style="margin:0 0 16px 0;color:#fff;font-size:20px;font-weight:700;">Account Verification</h2>
          <p style="margin:0 0 24px 0;color:#cbd5e1;font-size:15px;line-height:1.6;">
            Hi <strong style="color:#fff;">${userName}</strong>, welcome to Peervo! Use the 6-digit code below to confirm your email and activate your account.
          </p>
          <div style="background-color:#020617;border:1px solid #312e81;border-radius:16px;padding:24px;text-align:center;margin:30px 0;">
            <span style="display:block;color:#818cf8;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:1.5px;margin-bottom:8px;">Your Verification Code</span>
            <div style="font-family:'Courier New',Courier,monospace;font-size:38px;font-weight:800;letter-spacing:10px;color:#fff;padding-left:10px;">${otpCode}</div>
            <span style="display:block;color:#64748b;font-size:12px;margin-top:10px;">⏱️ Expires in <strong>10 minutes</strong></span>
          </div>
          <p style="margin:0 0 16px 0;color:#94a3b8;font-size:13px;line-height:1.5;">
            🔒 <strong>Security Notice:</strong> If you did not attempt to register, please ignore this email.
          </p>
        </td>
      </tr>
      <tr>
        <td style="padding:24px 40px;background-color:#020617;border-top:1px solid #1e293b;text-align:center;">
          <p style="margin:0;color:#475569;font-size:12px;">&copy; ${new Date().getFullYear()} Peervo Platform. All rights reserved.</p>
        </td>
      </tr>
    </table>
  </body>
  </html>`;

  const subject = `🔐 Your Peervo Verification Code: ${otpCode}`;
  const text = `Your Peervo verification code is: ${otpCode}. It expires in 10 minutes.`;

  // ── 1. Try Brevo ──────────────────────────────────────────────────────────
  if (brevoApiKey && brevoApiKey.trim() && senderEmail) {
    try {
      console.log('[emailService] Attempting Brevo...');
      const messageId = await sendViaBrevo({ apiKey: brevoApiKey, senderEmail, toEmail, subject, text, html: htmlTemplate });
      console.log(`[emailService] ✅ Sent via Brevo to ${toEmail} (${messageId})`);
      return { success: true, messageId };
    } catch (error) {
      console.error(`[emailService] ❌ Brevo failed: ${error.message}`);
      // fall through to next method
    }
  }

  // ── 2. Try Google Apps Script webhook ─────────────────────────────────────
  if (emailWebhookUrl && emailWebhookUrl.trim()) {
    try {
      console.log('[emailService] Attempting Apps Script webhook...');
      const messageId = await sendViaWebhook({ webhookUrl: emailWebhookUrl, toEmail, subject, text, html: htmlTemplate });
      console.log(`[emailService] ✅ Sent via Webhook to ${toEmail}`);
      return { success: true, messageId };
    } catch (error) {
      console.error(`[emailService] ❌ Webhook failed: ${error.message}`);
      // fall through to next method
    }
  }

  // ── 3. Try Nodemailer SMTP ────────────────────────────────────────────────
  const transporter = createTransporter();
  if (transporter) {
    try {
      console.log('[emailService] Attempting SMTP (Nodemailer)...');
      const info = await transporter.sendMail({
        from: `"Peervo Verification" <${senderEmail}>`,
        to: toEmail,
        subject,
        text,
        html: htmlTemplate,
      });
      console.log(`[emailService] ✅ Sent via SMTP to ${toEmail} (${info.messageId})`);
      return { success: true, messageId: info.messageId };
    } catch (error) {
      console.error(`[emailService] ❌ SMTP failed: ${error.message}`);
    }
  }

  // ── 4. Simulate (dev only) ────────────────────────────────────────────────
  if (process.env.NODE_ENV !== 'production') {
    console.log(`[emailService] 📨 [DEV SIMULATION] OTP for ${toEmail}: ${otpCode}`);
    return { success: true, simulated: true, otpCode };
  }

  // All methods failed in production
  console.error('[emailService] ❌ All email delivery methods exhausted. No email sent.');
  return { success: false, error: 'All email delivery methods failed' };
};

module.exports = { sendOtpEmail };
