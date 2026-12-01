import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import prisma from "@/lib/prisma";
import { verifyOtpResetToken } from "@/lib/otp";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const otp = typeof body?.otp === "string" ? body.otp.trim() : "";
    const newPassword = typeof body?.newPassword === "string" ? body.newPassword : "";

    if (!email || !otp || !newPassword) {
      return NextResponse.json(
        { error: "Email, kode OTP, dan password baru wajib diisi." },
        { status: 400 }
      );
    }

    if (newPassword.length < 6) {
      return NextResponse.json(
        { error: "Password baru minimal 6 karakter." },
        { status: 400 }
      );
    }

    const token = req.cookies.get("otp_reset_token")?.value;
    if (!token) {
      return NextResponse.json(
        { error: "Sesi OTP tidak ditemukan atau sudah kedaluwarsa. Silakan kirim ulang OTP." },
        { status: 400 }
      );
    }

    const isValid = await verifyOtpResetToken(token, email, otp);
    if (!isValid) {
      return NextResponse.json(
        { error: "Kode OTP salah atau sudah kedaluwarsa." },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return NextResponse.json({ error: "Akun admin tidak ditemukan." }, { status: 404 });
    }

    const password_hash = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: user.id },
      data: { password_hash },
    });

    const response = NextResponse.json({
      success: true,
      message: "Password berhasil diperbarui. Silakan login dengan password baru Anda.",
    });

    response.cookies.delete("otp_reset_token");
    return response;
  } catch (error: any) {
    console.error("Reset password error:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat memperbarui password." },
      { status: 500 }
    );
  }
}
