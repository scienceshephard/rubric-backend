import nodemailer from 'nodemailer';


export const sendEmail = async ({ to, subject, html }) => {
  const transporter = process.env.NODE_ENV === 'production' ? nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: process.env.SMTP_PORT,
    secure: true,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    }
  }): nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.GMAIL_USER,
      pass: process.env.GMAIL_PASS,
    }
  });
  await transporter.sendMail({
    from: `"RUBRIC³" <${process.env.EMAIL_FROM}>`,
    to,
    subject,
    html,
  });
  return { success: true, message: 'Email sent successfully' };
};