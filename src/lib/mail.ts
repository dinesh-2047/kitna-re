import nodemailer from "nodemailer";
export function mail(to: string, subject: string, text: string) {
  return nodemailer
    .createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_PORT === "465",
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
        : undefined,
      disableFileAccess: true,
      disableUrlAccess: true,
    })
    .sendMail({ from: process.env.SMTP_FROM, to, subject, text });
}
