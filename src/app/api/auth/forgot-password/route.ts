import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { generateOtpCode, signOtpResetToken } from "@/lib/otp";
import { sendOtpEmail } from "@/lib/mailer";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";

    if (!email) {
      return NextResponse.json({ error: "Email wajib diisi." }, { status: 400 });
    }

    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      return NextResponse.json(
        { error: "Email tersebut tidak terdaftar sebagai Admin Kurikulum." },
        { status: 404 }
      );
    }

    const otpCode = generateOtpCode();
    const resetToken = await signOtpResetToken(user.email, otpCode);

    await sendOtpEmail(user.email, user.name, otpCode);

    const response = NextResponse.json({
      success: true,
      message: `Kode OTP 6 digit telah dikirim ke ${user.email}. Berlaku 10 menit.`,
    });

    response.cookies.set("otp_reset_token", resetToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 10,
      path: "/",
    });

    return response;
  } catch (error: any) {
    console.error("Forgot password OTP error:", error);
    return NextResponse.json(
      { error: error?.message || "Gagal mengirim email OTP. Periksa pengaturan SMTP." },
      { status: 500 }
    );
  }
}
