const BREVO_API_URL = "https://api.brevo.com/v3/smtp/email";

function normalizeRecipients(recipients) {
  if (!recipients) {
    throw new Error("No email recipient provided");
  }

  const list = Array.isArray(recipients) ? recipients : [recipients];

  return list.flatMap((recipient) => {
    if (typeof recipient === "string") {
      return recipient.split(",").map((email) => ({
        email: email.trim(),
      }));
    }

    if (recipient.address) {
      return [
        {
          email: recipient.address,
          ...(recipient.name && { name: recipient.name }),
        },
      ];
    }

    return [recipient];
  });
}

const transporter = {
  async sendMail(mailOptions) {
    const apiKey = process.env.BREVO_API_KEY;
    const senderEmail = process.env.BREVO_SENDER_EMAIL;

    if (!apiKey) {
      throw new Error("BREVO_API_KEY is missing");
    }

    if (!senderEmail) {
      throw new Error("BREVO_SENDER_EMAIL is missing");
    }

    const payload = {
      sender: {
        name: "PROQUIRE",
        email: senderEmail,
      },
      to: normalizeRecipients(mailOptions.to),
      subject: mailOptions.subject,
      ...(mailOptions.html && {
        htmlContent: mailOptions.html,
      }),
      ...(mailOptions.text && {
        textContent: mailOptions.text,
      }),
      ...(mailOptions.replyTo && {
        replyTo: {
          email: mailOptions.replyTo.address || mailOptions.replyTo,
        },
      }),
    };

    const response = await fetch(BREVO_API_URL, {
      method: "POST",
      headers: {
        accept: "application/json",
        "api-key": apiKey,
        "content-type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const responseText = await response.text();

    let result = {};

    try {
      result = responseText ? JSON.parse(responseText) : {};
    } catch {
      result = { message: responseText };
    }

    if (!response.ok) {
      throw new Error(`Brevo email error: ${JSON.stringify(result)}`);
    }

    return {
      messageId: result.messageId,
      response: "Email accepted by Brevo",
    };
  },
};

module.exports = transporter;
