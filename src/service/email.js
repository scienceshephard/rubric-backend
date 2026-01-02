export const sendEmail = async ({ to, subject, html }) => {
  // Mock email service
  console.log(`[Mock Email] To: ${to}, Subject: ${subject}`);
  console.log(`HTML: ${html.substring(0, 100)}...`);
  
  // In production, use nodemailer or similar
  return { success: true, message: 'Email sent (mock)' };
};