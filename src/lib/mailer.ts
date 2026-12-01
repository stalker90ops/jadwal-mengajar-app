import nodemailer from "nodemailer";

export async function sendOtpEmail(toEmail: string, adminName: string, otpCode: string) {
  const host = process.env.SMTP_HOST || "smknegeri2parepare.sch.id";
  const port = Number(process.env.SMTP_PORT || "465");
  const secure = process.env.SMTP_SECURE !== "false" && port === 465;
  const user = process.env.EMAIL_USER;
  const pass = process.env.EMAIL_PASS;

  if (!user || !pass) {
    throw new Error("Konfigurasi email pengirim (EMAIL_USER / EMAIL_PASS) belum diatur di server.");
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: {
      user,
      pass,
    },
  });

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
      <h2 style="margin: 0 0 12px; color: #1e293b; font-size: 18px;">Reset Password Admin Kurikulum</h2>
      <p style="margin: 0 0 16px; color: #475569; font-size: 14px; line-height: 1.5;">
        Halo <strong>${adminName || "Admin"}</strong>,<br/>
        Kami menerima permintaan reset password untuk akun Admin SI-JADWAL Anda. Gunakan kode OTP berikut untuk melanjutkan:
      </p>
      <div style="background: #f1f5f9; border: 1px dashed #94a3b8; border-radius: 10px; padding: 16px; text-align: center; margin: 16px 0;">
        <div style="font-size: 28px; font-weight: bold; letter-spacing: 8px; color: #1d4ed8; font-family: monospace;">
          ${otpCode}
        </div>
        <div style="font-size: 12px; color: #64748b; margin-top: 6px;">
          Berlaku selama 10 menit. Jangan bagikan kode ini kepada siapa pun.
        </div>
      </div>
      <p style="margin: 16px 0 0; color: #94a3b8; font-size: 12px;">
        Jika Anda tidak merasa melakukan permintaan ini, abaikan email ini.
      </p>
    </div>
  `;

  await transporter.sendMail({
    from: `"SI-JADWAL SMKN 2 Parepare" <${user}>`,
    to: toEmail,
    subject: `Kode OTP Reset Password Admin: ${otpCode}`,
    text: `Kode OTP Reset Password Admin SI-JADWAL Anda adalah: ${otpCode} (berlaku 10 menit).`,
    html,
  });
}
