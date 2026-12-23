import { Resend } from "resend";

const ALLOWED_RESEND_ERROR_NAMES = new Set([
  "Error",
  "ResendError",
  "APIError",
  "ValidationError",
  "FetchError",
  "NetworkError",
  "TimeoutError",
  "ApplicationError",
]);

function logResendFailure(error, category) {
  const diagnostic = { category };

  if (ALLOWED_RESEND_ERROR_NAMES.has(error?.name)) {
    diagnostic.name = error.name;
  }

  if (Number.isInteger(error?.status) && error.status >= 100 && error.status <= 599) {
    diagnostic.status = error.status;
  }

  if (Number.isInteger(error?.statusCode) && error.statusCode >= 100 && error.statusCode <= 599) {
    diagnostic.statusCode = error.statusCode;
  }

  console.error("CUSTOMER OTP RESEND ERROR", diagnostic);
}

export async function sendCustomerOtp(email, code) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;

  if (!apiKey || !from) {
    throw new Error("OTP email service is not configured.");
  }

  const resend = new Resend(apiKey);
  let response;
  try {
    response = await resend.emails.send({
      from,
      to: [email],
      subject: "Your ReadyTech verification code",
      html: `
        <div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#172033">
          <h2>Verify your email</h2>
          <p>Use this code to continue your ReadyTech subscription request:</p>
          <div style="font-size:32px;font-weight:bold;letter-spacing:8px;padding:18px;background:#f1f5f9;text-align:center">
            ${code}
          </div>
          <p>This code expires in 10 minutes and can only be used once.</p>
          <p>If you did not request this code, you can ignore this email.</p>
        </div>
      `,
    });
  } catch (error) {
    logResendFailure(error, "send_exception");
    throw new Error("OTP email delivery failed.");
  }

  if (response?.error || !response?.data?.id) {
    if (response?.error) {
      logResendFailure(response.error, "provider_error");
    } else {
      logResendFailure(undefined, "missing_email_id");
    }
    throw new Error("OTP email delivery failed.");
  }

  return response.data.id;
}
