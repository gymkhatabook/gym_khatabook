export type OtpEmailPurpose = 'signup_verification' | 'password_reset';

interface SendBrevoEmailParams {
  toEmail: string;
  toName?: string;
  subject: string;
  htmlContent: string;
  textContent: string;
}

const BREVO_ENDPOINT = 'https://api.brevo.com/v3/smtp/email';

export async function sendBrevoEmail({
  toEmail,
  toName,
  subject,
  htmlContent,
  textContent,
}: SendBrevoEmailParams): Promise<void> {
  const apiKey = process.env.BREVO_API_KEY?.trim();
  const senderEmail = process.env.BREVO_SENDER_EMAIL?.trim();
  const senderName = process.env.BREVO_SENDER_NAME?.trim() || 'Gym KhataBook';

  if (!apiKey || !senderEmail) {
    throw new Error(
      'Brevo email configuration missing. Please set BREVO_API_KEY and BREVO_SENDER_EMAIL in your environment.'
    );
  }

  const response = await fetch(BREVO_ENDPOINT, {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      'api-key': apiKey,
    },
    body: JSON.stringify({
      sender: {
        email: senderEmail,
        name: senderName,
      },
      to: [
        {
          email: toEmail,
          ...(toName ? { name: toName } : {}),
        },
      ],
      subject,
      htmlContent,
      textContent,
    }),
  });

  if (!response.ok) {
    let detail = `Brevo API error (${response.status})`;
    try {
      const errBody = (await response.json()) as { message?: string; code?: string };
      if (errBody?.message) {
        detail = `Brevo error: ${errBody.message}`;
      }
    } catch {
      // Ignore JSON parse error on non-JSON error responses
    }
    throw new Error(detail);
  }
}

export async function sendOtpEmail(params: {
  email: string;
  otp: string;
  purpose: OtpEmailPurpose;
  gymName?: string;
  expiryMinutes?: number;
}): Promise<void> {
  const expiryMinutes = params.expiryMinutes ?? 10;
  const isReset = params.purpose === 'password_reset';

  const subject = isReset
    ? `${params.otp} is your Gym KhataBook password reset code`
    : `${params.otp} is your Gym KhataBook verification code`;

  const heading = isReset ? 'Reset your Gym KhataBook password' : 'Verify your Gym KhataBook email';
  const greeting = params.gymName ? `Hello ${params.gymName},` : 'Hello,';
  const intro = isReset
    ? 'Use the 6-digit verification code below to reset your Gym KhataBook owner account password.'
    : 'Welcome to Gym KhataBook! Enter the 6-digit verification code below to verify your email and activate your dashboard.';

  const htmlContent = `
<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:24px;background-color:#0B0B0D;color:#FFFFFF;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
    <div style="max-width:520px;margin:0 auto;background-color:#161619;border:1px solid #27272A;border-radius:14px;padding:28px;">
      <div style="font-size:18px;font-weight:800;letter-spacing:-0.02em;margin-bottom:18px;color:#FFFFFF;">
        Gym <span style="color:#F27D3B;">KhataBook</span>
      </div>
      <h1 style="margin:0 0 12px;font-size:20px;font-weight:700;color:#FFFFFF;">${heading}</h1>
      <p style="margin:0 0 10px;font-size:14px;line-height:1.6;color:#A1A1AA;">${greeting}</p>
      <p style="margin:0 0 22px;font-size:14px;line-height:1.6;color:#A1A1AA;">${intro}</p>
      <div style="background-color:#0B0B0D;border:1px solid #27272A;border-radius:12px;padding:18px;text-align:center;margin-bottom:22px;">
        <span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:32px;font-weight:800;letter-spacing:8px;color:#F27D3B;">${params.otp}</span>
      </div>
      <p style="margin:0 0 8px;font-size:13px;color:#A1A1AA;">
        This code expires in <strong style="color:#FFFFFF;">${expiryMinutes} minutes</strong>.
      </p>
      <p style="margin:0;font-size:12px;color:#71717A;">
        If you did not request this code, you can safely ignore this email.
      </p>
    </div>
  </body>
</html>`.trim();

  const textContent = [
    heading,
    '',
    greeting,
    intro,
    '',
    `Your 6-digit OTP code: ${params.otp}`,
    `This code expires in ${expiryMinutes} minutes.`,
    '',
    'If you did not request this, you can safely ignore this email.',
  ].join('\n');

  await sendBrevoEmail({
    toEmail: params.email,
    toName: params.gymName,
    subject,
    htmlContent,
    textContent,
  });
}
