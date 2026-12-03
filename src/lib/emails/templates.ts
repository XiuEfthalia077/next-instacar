/**
 * HTML Email Templates for InstaCar.
 *
 * Professional, brand-aligned (Yellow #ffcc00 on Dark #0d0d0d / #161616)
 * responsive transactional templates with plain-text versions.
 *
 * All emails share the same typography, layout shell, color scheme,
 * table structures, button styles, and footer branding.
 */

const SUPPORT_NUMBERS = "0991 590 7335 / 0917 554 0394";

export function escapeEmailHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function emailWrapper({
  heading,
  subheading,
  content,
}: {
  heading: string;
  subheading?: string;
  content: string;
}): string {
  const year = new Date().getFullYear();
  const safeHeading = escapeEmailHtml(heading);
  const safeSubheading = subheading ? escapeEmailHtml(subheading) : undefined;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${safeHeading}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #0d0d0d; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; color: #ffffff; -webkit-font-smoothing: antialiased;">
  <div style="background-color: #0d0d0d; width: 100%; padding: 32px 12px; box-sizing: border-box;">
    <div style="max-width: 600px; margin: 0 auto; background-color: #161616; border-radius: 16px; overflow: hidden; border: 1px solid #282828; box-shadow: 0 12px 35px rgba(0,0,0,0.6);">
      <!-- Brand Header -->
      <div style="background: linear-gradient(135deg, #ffcc00 0%, #e6b800 100%); padding: 36px 24px; text-align: center;">
        <p style="margin: 0 0 6px 0; font-size: 11px; font-weight: 800; letter-spacing: 3px; text-transform: uppercase; color: #1a1a1a;">
          INSTACAR RENTAL SERVICE
        </p>
        <h1 style="margin: 0; font-size: 24px; font-weight: 900; color: #000000; text-transform: uppercase; letter-spacing: 0.5px; line-height: 1.2;">
          ${safeHeading}
        </h1>
        ${
          safeSubheading
            ? `<p style="margin: 8px 0 0 0; font-size: 13px; font-weight: 700; color: #222222;">${safeSubheading}</p>`
            : ""
        }
      </div>

      <!-- Body Content -->
      <div style="padding: 32px 28px; line-height: 1.65; color: #cccccc; font-size: 15px;">
        ${content}

        <!-- Unified Footer -->
        <div style="margin-top: 36px; padding-top: 24px; border-top: 1px solid #282828; text-align: center; font-size: 12px; color: #777777; line-height: 1.6;">
          <p style="margin: 0 0 8px 0;">
            Need immediate assistance? Contact InstaCar at <strong style="color: #ffcc00;">${SUPPORT_NUMBERS}</strong>
          </p>
          <p style="margin: 0; text-transform: uppercase; letter-spacing: 0.5px; font-size: 11px; color: #555555;">
            &copy; ${year} InstaCar Rental Service Philippines. All rights reserved.
          </p>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

export function emailButton({
  href,
  label,
  outline = false,
}: {
  href: string;
  label: string;
  outline?: boolean;
}): string {
  const style = outline
    ? "display: inline-block; border: 2px solid #ffcc00; color: #ffcc00; background-color: transparent; font-weight: 800; font-size: 13px; padding: 13px 32px; border-radius: 12px; text-decoration: none; text-transform: uppercase; letter-spacing: 1px;"
    : "display: inline-block; background-color: #ffcc00; color: #000000; font-weight: 800; font-size: 13px; padding: 14px 34px; border-radius: 12px; text-decoration: none; text-transform: uppercase; letter-spacing: 1px; box-shadow: 0 4px 15px rgba(255, 204, 0, 0.35);";

  return `
  <div style="text-align: center; margin: 30px 0;">
    <a href="${href}" target="_blank" style="${style}">
      ${label}
    </a>
  </div>`;
}

/* -------------------------------------------------------------------------- */
/* Feature A: Welcome Email                                                   */
/* -------------------------------------------------------------------------- */

export function buildWelcomeEmail({
  name,
  loginUrl = "https://instacar.vercel.app/login",
}: {
  name: string;
  loginUrl?: string;
}) {
  const safeName = name || "Valued Customer";

  const content = `
    <p style="font-size: 18px; margin: 0 0 14px 0; color: #ffffff;">Hello <strong style="color: #ffffff;">${safeName}</strong>,</p>
    <p style="color: #cccccc; margin: 0 0 20px 0;">
      Welcome to <strong>InstaCar</strong>! We are thrilled to have you join our premier vehicle rental network. Whether you are traveling for business, planning a weekend getaway, or exploring the islands, we have the ideal ride ready for you.
    </p>

    <div style="background-color: #1a1a1a; border-left: 4px solid #ffcc00; border-radius: 10px; padding: 20px 22px; margin: 24px 0;">
      <h3 style="margin: 0 0 12px 0; font-size: 14px; color: #ffcc00; font-weight: 800; text-transform: uppercase; letter-spacing: 1px;">
        What you can do right now:
      </h3>
      <ul style="margin: 0; padding-left: 20px; color: #dddddd; font-size: 14px; line-height: 1.8;">
        <li><strong>Browse Diverse Fleet:</strong> Sedans, SUVs, MPVs, and premium vans.</li>
        <li><strong>Flexible Rentals:</strong> Hourly, daily, and long-term self-drive or with driver.</li>
        <li><strong>Fast Bookings:</strong> Instant online checkout and reservation tracking.</li>
        <li><strong>24/7 Road Support:</strong> Cleaned, inspected, and fully insured vehicles.</li>
      </ul>
    </div>

    <p style="color: #cccccc; margin: 20px 0 0 0;">
      Click the button below to sign in to your dashboard, manage your profile, and rent your first vehicle.
    </p>

    ${emailButton({ href: loginUrl, label: "Explore Vehicles & Book" })}
  `;

  return {
    subject: "Welcome to InstaCar — Your Premium Rental Experience Awaits",
    html: emailWrapper({
      heading: "Welcome to InstaCar!",
      subheading: "Your journey starts here",
      content,
    }),
    text: `Hello ${safeName},\n\nWelcome to InstaCar! We are excited to have you join our rental community.\n\nSign in to book your first car: ${loginUrl}\n\n- The InstaCar Team`,
  };
}

/* -------------------------------------------------------------------------- */
/* Feature B: Booking Notifications                                           */
/* -------------------------------------------------------------------------- */

export function buildBookingClientEmail({
  bookingId,
  name,
  carName,
  startDate,
  endDate,
  pickupTime,
  returnTime,
  fulfillmentType,
  deliveryAddress,
  totalPrice,
  dashboardUrl = "https://instacar.vercel.app/user/mybookings",
}: {
  bookingId: number;
  name: string;
  carName: string;
  startDate: string;
  endDate: string;
  pickupTime: string;
  returnTime: string;
  fulfillmentType?: string;
  deliveryAddress?: string | null;
  totalPrice: number;
  dashboardUrl?: string;
}) {
  const safeName = name || "Customer";
  const refCode = `BK-${bookingId}`;
  const formattedTotal = Number(totalPrice).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  const content = `
    <p style="font-size: 18px; margin: 0 0 14px 0; color: #ffffff;">Hello <strong style="color: #ffffff;">${safeName}</strong>,</p>
    <p style="color: #cccccc; margin: 0 0 20px 0;">
      Thank you for choosing InstaCar! We have successfully received your booking. Here are your reservation details:
    </p>

    <div style="background-color: #1a1a1a; border: 1px solid #282828; border-radius: 14px; padding: 22px 24px; margin: 24px 0;">
      <table style="width: 100%; border-collapse: collapse;">
        <tr>
          <td style="color: #888888; font-size: 12px; text-transform: uppercase; font-weight: 700; letter-spacing: 1px; padding: 8px 0; border-bottom: 1px solid #262626;">
            Booking Reference
          </td>
          <td style="color: #ffcc00; font-size: 15px; font-weight: 800; text-align: right; padding: 8px 0; border-bottom: 1px solid #262626;">
            #${refCode}
          </td>
        </tr>
        <tr>
          <td style="color: #888888; font-size: 13px; padding: 10px 0 4px 0;">Selected Vehicle</td>
          <td style="color: #ffffff; font-size: 15px; font-weight: 800; text-align: right; padding: 10px 0 4px 0;">${carName}</td>
        </tr>
        <tr>
          <td style="color: #888888; font-size: 13px; padding: 6px 0;">Pickup Schedule</td>
          <td style="color: #ffffff; font-size: 14px; font-weight: 600; text-align: right; padding: 6px 0;">${startDate} &bull; ${pickupTime}</td>
        </tr>
        <tr>
          <td style="color: #888888; font-size: 13px; padding: 6px 0;">Return Schedule</td>
          <td style="color: #ffffff; font-size: 14px; font-weight: 600; text-align: right; padding: 6px 0;">${endDate} &bull; ${returnTime}</td>
        </tr>
        <tr>
          <td style="color: #888888; font-size: 13px; padding: 6px 0;">Fulfillment Type</td>
          <td style="color: #ffffff; font-size: 14px; font-weight: 600; text-align: right; padding: 6px 0;">${fulfillmentType || "Pickup"}</td>
        </tr>
        ${
          deliveryAddress
            ? `
        <tr>
          <td style="color: #888888; font-size: 13px; padding: 6px 0;">Delivery Address</td>
          <td style="color: #ffffff; font-size: 14px; font-weight: 600; text-align: right; padding: 6px 0;">${deliveryAddress}</td>
        </tr>
        `
            : ""
        }
        <tr>
          <td style="color: #ffffff; font-size: 15px; font-weight: 800; padding: 16px 0 0 0; border-top: 1px solid #262626;">
            Total Price
          </td>
          <td style="color: #ffcc00; font-size: 22px; font-weight: 900; text-align: right; padding: 16px 0 0 0; border-top: 1px solid #262626;">
            &#8369;${formattedTotal}
          </td>
        </tr>
      </table>
    </div>

    <p style="color: #cccccc; font-size: 14px; margin: 20px 0 0 0;">
      Our team is currently reviewing your documents and preparing the vehicle. You can monitor your booking status and upload any additional requirements from your portal.
    </p>

    ${emailButton({ href: dashboardUrl, label: "Track Booking Details" })}
  `;

  return {
    subject: `Booking Confirmation #${refCode} — InstaCar`,
    html: emailWrapper({
      heading: "Booking Received",
      subheading: `Reference Code: #${refCode}`,
      content,
    }),
    text: `Hello ${safeName},\n\nYour booking #${refCode} for ${carName} from ${startDate} to ${endDate} has been recorded.\nTotal: PHP ${formattedTotal}\n\nTrack booking: ${dashboardUrl}`,
  };
}

export function buildBookingAdminEmail({
  bookingId,
  customerName,
  customerEmail,
  customerPhone,
  carName,
  startDate,
  endDate,
  bookingType,
  totalPrice,
  adminUrl = "https://instacar.vercel.app/admin/bookings_online",
}: {
  bookingId: number;
  customerName: string;
  customerEmail?: string | null;
  customerPhone?: string | null;
  carName: string;
  startDate: string;
  endDate: string;
  bookingType: "online" | "manual";
  totalPrice: number;
  adminUrl?: string;
}) {
  const refCode = `BK-${bookingId}`;
  const formattedTotal = Number(totalPrice).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  const content = `
    <p style="font-size: 18px; margin: 0 0 14px 0; color: #ffffff;">Admin Dispatch Notification</p>
    <p style="color: #cccccc; margin: 0 0 20px 0;">
      A new <strong>${bookingType.toUpperCase()}</strong> booking has been created in the InstaCar platform.
    </p>

    <div style="background-color: #1a1a1a; border: 1px solid #282828; border-radius: 14px; padding: 22px 24px; margin: 24px 0;">
      <table style="width: 100%; border-collapse: collapse;">
        <tr>
          <td style="color: #888888; font-size: 12px; text-transform: uppercase; font-weight: 700; letter-spacing: 1px; padding: 8px 0; border-bottom: 1px solid #262626;">
            Booking Reference
          </td>
          <td style="color: #ffcc00; font-size: 15px; font-weight: 800; text-align: right; padding: 8px 0; border-bottom: 1px solid #262626;">
            #${refCode}
          </td>
        </tr>
        <tr>
          <td style="color: #888888; font-size: 13px; padding: 10px 0 4px 0;">Customer Name</td>
          <td style="color: #ffffff; font-size: 14px; font-weight: 700; text-align: right; padding: 10px 0 4px 0;">${customerName}</td>
        </tr>
        ${
          customerEmail
            ? `
        <tr>
          <td style="color: #888888; font-size: 13px; padding: 6px 0;">Customer Email</td>
          <td style="color: #ffffff; font-size: 14px; font-weight: 600; text-align: right; padding: 6px 0;">${customerEmail}</td>
        </tr>
        `
            : ""
        }
        ${
          customerPhone
            ? `
        <tr>
          <td style="color: #888888; font-size: 13px; padding: 6px 0;">Customer Phone</td>
          <td style="color: #ffffff; font-size: 14px; font-weight: 600; text-align: right; padding: 6px 0;">${customerPhone}</td>
        </tr>
        `
            : ""
        }
        <tr>
          <td style="color: #888888; font-size: 13px; padding: 6px 0;">Vehicle</td>
          <td style="color: #ffffff; font-size: 14px; font-weight: 700; text-align: right; padding: 6px 0;">${carName}</td>
        </tr>
        <tr>
          <td style="color: #888888; font-size: 13px; padding: 6px 0;">Schedule</td>
          <td style="color: #ffffff; font-size: 14px; font-weight: 600; text-align: right; padding: 6px 0;">${startDate} to ${endDate}</td>
        </tr>
        <tr>
          <td style="color: #ffffff; font-size: 15px; font-weight: 800; padding: 16px 0 0 0; border-top: 1px solid #262626;">
            Total Price
          </td>
          <td style="color: #ffcc00; font-size: 22px; font-weight: 900; text-align: right; padding: 16px 0 0 0; border-top: 1px solid #262626;">
            &#8369;${formattedTotal}
          </td>
        </tr>
      </table>
    </div>

    ${emailButton({ href: adminUrl, label: "View in Admin Dashboard" })}
  `;

  return {
    subject: `[Admin Alert] New ${bookingType.toUpperCase()} Booking #${refCode} — ${customerName}`,
    html: emailWrapper({
      heading: "New Booking Alert",
      subheading: `Reference #${refCode}`,
      content,
    }),
    text: `New booking #${refCode} by ${customerName} for ${carName} (${startDate} to ${endDate}). Total: PHP ${formattedTotal}. View: ${adminUrl}`,
  };
}

/* -------------------------------------------------------------------------- */
/* Feature C: Forgot Password & OTP Email                                     */
/* -------------------------------------------------------------------------- */

export function buildOtpEmail({
  otp,
  expiresInMinutes = 10,
  name,
}: {
  otp: string;
  expiresInMinutes?: number;
  name?: string;
}) {
  const greeting = name ? `Hello <strong style="color: #ffffff;">${name}</strong>,` : "Hello,";

  const content = `
    <p style="font-size: 18px; margin: 0 0 14px 0; color: #ffffff;">${greeting}</p>
    <p style="color: #cccccc; margin: 0 0 20px 0;">
      We received a request to reset your InstaCar account password. Use the 6-digit verification code below to complete the reset process:
    </p>

    <!-- OTP Display Box -->
    <div style="background-color: #121212; border: 2px dashed #ffcc00; border-radius: 14px; padding: 26px 20px; margin: 26px 0; text-align: center;">
      <span style="font-size: 12px; font-weight: 800; color: #888888; text-transform: uppercase; letter-spacing: 2px; display: block;">
        YOUR ONE-TIME PASSCODE (OTP)
      </span>
      <div style="font-size: 38px; font-weight: 900; letter-spacing: 8px; color: #ffcc00; margin: 12px 0; font-family: 'Courier New', Courier, monospace;">
        ${otp}
      </div>
      <span style="font-size: 12px; color: #999999;">
        Valid for <strong style="color: #ffffff;">${expiresInMinutes} minutes</strong>
      </span>
    </div>

    <!-- Security Warning -->
    <div style="background-color: #1a1a1a; border-left: 4px solid #ef4444; border-radius: 8px; padding: 14px 18px; margin: 24px 0;">
      <p style="margin: 0; font-size: 13px; color: #fca5a5; line-height: 1.5;">
        <strong>Security Notice:</strong> Never share this OTP with anyone. InstaCar staff will never ask for your code. If you did not make this request, you can safely ignore this email.
      </p>
    </div>
  `;

  return {
    subject: `Your InstaCar Password Reset Code: ${otp}`,
    html: emailWrapper({
      heading: "Password Reset Code",
      subheading: "One-Time Verification Passcode",
      content,
    }),
    text: `Your InstaCar password reset code is: ${otp}. It will expire in ${expiresInMinutes} minutes. If you did not request this, please ignore this email.`,
  };
}

/* -------------------------------------------------------------------------- */
/* Feature D: Landing Page Contact / Inquiry Emails                           */
/* -------------------------------------------------------------------------- */

export function buildInquiryUserEmail({
  name,
  subject,
  message,
}: {
  name: string;
  subject: string;
  message: string;
}) {
  const safeName = name || "Customer";

  const content = `
    <p style="font-size: 18px; margin: 0 0 14px 0; color: #ffffff;">Hello <strong style="color: #ffffff;">${safeName}</strong>,</p>
    <p style="color: #cccccc; margin: 0 0 20px 0;">
      Thank you for reaching out to InstaCar Philippines! We have received your inquiry regarding <strong>&ldquo;${subject}&rdquo;</strong>.
    </p>

    <div style="background-color: #1a1a1a; border-left: 4px solid #ffcc00; border-radius: 10px; padding: 20px 22px; margin: 24px 0;">
      <span style="color: #ffcc00; font-size: 12px; text-transform: uppercase; font-weight: 800; letter-spacing: 1px; display: block; margin-bottom: 8px;">
        Summary of your message:
      </span>
      <p style="color: #e5e5e5; font-style: italic; margin: 0; line-height: 1.6; font-size: 14px;">
        &ldquo;${message}&rdquo;
      </p>
    </div>

    <p style="color: #cccccc; font-size: 14px; margin: 20px 0 0 0;">
      Our support team typically responds within <strong>2 to 4 business hours</strong> (8:00 AM – 8:00 PM PHT). For urgent dispatch requests, feel free to call our direct hotline at <strong style="color: #ffcc00;">${SUPPORT_NUMBERS}</strong>.
    </p>
  `;

  return {
    subject: `We've Received Your Inquiry — InstaCar Support`,
    html: emailWrapper({
      heading: "Inquiry Received",
      subheading: "Thank you for contacting us",
      content,
    }),
    text: `Hello ${safeName},\n\nWe have received your inquiry: "${subject}". Our team will respond shortly.\nFor urgent inquiries, contact InstaCar at ${SUPPORT_NUMBERS}.\n\nThank you for choosing InstaCar!`,
  };
}

export function buildInquiryAdminEmail({
  name,
  email,
  subject,
  message,
  createdAt = new Date().toISOString(),
}: {
  name: string;
  email: string;
  subject: string;
  message: string;
  createdAt?: string;
}) {
  const content = `
    <p style="font-size: 18px; margin: 0 0 14px 0; color: #ffffff;">New Website Inquiry</p>
    <p style="color: #cccccc; margin: 0 0 20px 0;">
      A customer has submitted a new inquiry through the landing page contact form.
    </p>

    <div style="background-color: #1a1a1a; border: 1px solid #282828; border-radius: 14px; padding: 22px 24px; margin: 24px 0;">
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 16px;">
        <tr>
          <td style="color: #888888; font-size: 12px; text-transform: uppercase; font-weight: 700; letter-spacing: 1px; padding: 6px 0;">Sender Name</td>
          <td style="color: #ffffff; font-size: 14px; font-weight: 700; text-align: right; padding: 6px 0;">${name}</td>
        </tr>
        <tr>
          <td style="color: #888888; font-size: 12px; text-transform: uppercase; font-weight: 700; letter-spacing: 1px; padding: 6px 0;">Sender Email</td>
          <td style="color: #ffcc00; font-size: 14px; font-weight: 600; text-align: right; padding: 6px 0;">
            <a href="mailto:${email}" style="color: #ffcc00; text-decoration: none;">${email}</a>
          </td>
        </tr>
        <tr>
          <td style="color: #888888; font-size: 12px; text-transform: uppercase; font-weight: 700; letter-spacing: 1px; padding: 6px 0;">Subject</td>
          <td style="color: #ffffff; font-size: 14px; font-weight: 600; text-align: right; padding: 6px 0;">${subject}</td>
        </tr>
        <tr>
          <td style="color: #888888; font-size: 12px; text-transform: uppercase; font-weight: 700; letter-spacing: 1px; padding: 6px 0;">Received At</td>
          <td style="color: #ffffff; font-size: 13px; font-weight: 500; text-align: right; padding: 6px 0;">${createdAt}</td>
        </tr>
      </table>

      <div style="border-top: 1px solid #282828; padding-top: 14px;">
        <span style="color: #888888; font-size: 12px; text-transform: uppercase; font-weight: 700; letter-spacing: 1px; display: block; margin-bottom: 8px;">
          Message Content:
        </span>
        <div style="background-color: #121212; border: 1px solid #222222; padding: 14px 16px; border-radius: 8px; color: #ffffff; font-size: 14px; line-height: 1.6; white-space: pre-wrap;">
          ${message}
        </div>
      </div>
    </div>

    ${emailButton({ href: `mailto:${email}?subject=Re: ${encodeURIComponent(subject)}`, label: "Reply via Email" })}
  `;

  return {
    subject: `[Website Inquiry] ${subject} — from ${name}`,
    html: emailWrapper({
      heading: "Customer Inquiry",
      subheading: `From ${name} (${email})`,
      content,
    }),
    text: `New website inquiry from ${name} (${email}):\nSubject: ${subject}\n\n${message}`,
  };
}

/* -------------------------------------------------------------------------- */
/* Task 6 & Section 13: Account, Document & Booking Lifecycle Emails          */
/* -------------------------------------------------------------------------- */

export function buildEmailVerificationEmail({
  name,
  verificationUrl,
  otp,
  expiresInMinutes = 30,
  isEmailChange = false,
}: {
  name?: string;
  verificationUrl?: string;
  otp?: string;
  expiresInMinutes?: number;
  isEmailChange?: boolean;
}) {
  const safeName = escapeEmailHtml(name || "Valued Customer");
  const title = isEmailChange ? "Verify Your New Email Address" : "Verify Your Email Address";
  const subheading = isEmailChange
    ? "Confirm your updated InstaCar login email"
    : "Complete your InstaCar registration";
  const intro = isEmailChange
    ? "We received a request to change the registered email address on your InstaCar account. Please verify your new email address before signing in with it."
    : "Thank you for registering with InstaCar! Please verify your active email address to complete your registration and access your account.";

  const otpBlock = otp
    ? `
    <div style="background-color: #121212; border: 2px dashed #ffcc00; border-radius: 14px; padding: 22px 20px; margin: 22px 0; text-align: center;">
      <span style="font-size: 12px; font-weight: 800; color: #888888; text-transform: uppercase; letter-spacing: 2px; display: block;">
        EMAIL VERIFICATION CODE
      </span>
      <div style="font-size: 36px; font-weight: 900; letter-spacing: 8px; color: #ffcc00; margin: 10px 0; font-family: 'Courier New', Courier, monospace;">
        ${escapeEmailHtml(otp)}
      </div>
      <span style="font-size: 12px; color: #999999;">
        Valid for <strong style="color: #ffffff;">${expiresInMinutes} minutes</strong>
      </span>
    </div>`
    : "";

  const buttonBlock = verificationUrl
    ? emailButton({
        href: verificationUrl,
        label: isEmailChange ? "Verify New Email" : "Verify Email Address",
      })
    : "";

  const content = `
    <p style="font-size: 18px; margin: 0 0 14px 0; color: #ffffff;">Hello <strong>${safeName}</strong>,</p>
    <p style="color: #cccccc; margin: 0 0 18px 0;">${intro}</p>
    ${otpBlock}
    ${buttonBlock}
    <p style="color: #999999; font-size: 13px; margin: 16px 0 0 0;">
      Unverified email addresses cannot log in to InstaCar. If you did not request this, you can safely ignore this message or contact us at <strong style="color: #ffcc00;">${SUPPORT_NUMBERS}</strong>.
    </p>
  `;

  return {
    subject: isEmailChange
      ? "InstaCar — Verify Your New Email Address"
      : "InstaCar — Verify Your Email Address",
    html: emailWrapper({
      heading: title,
      subheading,
      content,
    }),
    text: `Hello ${name || "Valued Customer"},\n\n${intro}${otp ? `\n\nVerification Code: ${otp} (valid for ${expiresInMinutes} minutes)` : ""}${verificationUrl ? `\n\nVerify here: ${verificationUrl}` : ""}\n\nNeed help? Contact InstaCar at ${SUPPORT_NUMBERS}.`,
  };
}

export function buildAccountApprovedEmail({
  name,
  loginUrl = "https://www.instacarbookings.com/login",
}: {
  name: string;
  loginUrl?: string;
}) {
  const safeName = escapeEmailHtml(name || "Valued Customer");
  const content = `
    <p style="font-size: 18px; margin: 0 0 14px 0; color: #ffffff;">Hello <strong>${safeName}</strong>,</p>
    <p style="color: #cccccc; margin: 0 0 18px 0;">
      Great news! Your InstaCar account and verification documents are now <strong style="color: #34d399;">VERIFIED / APPROVED</strong>.
    </p>
    <div style="background-color: #1a1a1a; border-left: 4px solid #10b981; border-radius: 10px; padding: 18px 20px; margin: 20px 0;">
      <p style="margin: 0; color: #dddddd; font-size: 14px;">
        Your 2 Valid IDs and Proof of Billing are verified on file. You can now proceed with online vehicle bookings anytime without re-uploading your identity documents.
      </p>
    </div>
    ${emailButton({ href: loginUrl, label: "Book a Vehicle Now" })}
  `;
  return {
    subject: "InstaCar — Your Account Has Been Verified / Approved!",
    html: emailWrapper({
      heading: "Account Verified / Approved",
      subheading: "You are now verified to rent with InstaCar",
      content,
    }),
    text: `Hello ${name || "Valued Customer"}, your InstaCar account is now VERIFIED / APPROVED! Log in at ${loginUrl} to book your vehicle. Questions? Call ${SUPPORT_NUMBERS}.`,
  };
}

export function buildAccountRejectedEmail({
  name,
  remarks,
  documentsUrl = "https://www.instacarbookings.com/user/profile?tab=documents",
}: {
  name: string;
  remarks?: string | null;
  documentsUrl?: string;
}) {
  const safeName = escapeEmailHtml(name || "Valued Customer");
  const rawRemarks = remarks || "One or more submitted documents require a clearer copy.";
  const safeRemarks = escapeEmailHtml(rawRemarks);
  const content = `
    <p style="font-size: 18px; margin: 0 0 14px 0; color: #ffffff;">Hello <strong>${safeName}</strong>,</p>
    <p style="color: #cccccc; margin: 0 0 18px 0;">
      Our verification team reviewed your account documents and found an issue that requires your attention before we can approve your account.
    </p>
    <div style="background-color: #1a1a1a; border-left: 4px solid #f43f5e; border-radius: 10px; padding: 18px 20px; margin: 20px 0;">
      <p style="margin: 0 0 6px 0; font-size: 11px; text-transform: uppercase; letter-spacing: 1px; color: #fb7185; font-weight: 800;">
        Admin Remarks
      </p>
      <p style="margin: 0; color: #ffffff; font-size: 14px;">${safeRemarks}</p>
    </div>
    <p style="color: #cccccc; margin: 0 0 12px 0;">
      You can log in to your account and replace the flagged document(s) under <strong>My Documents</strong>.
    </p>
    ${emailButton({ href: documentsUrl, label: "Update My Documents" })}
  `;
  return {
    subject: "InstaCar — Action Required on Your Account Verification",
    html: emailWrapper({
      heading: "Verification Action Required",
      subheading: "Please review admin remarks and re-upload",
      content,
    }),
    text: `Hello ${name || "Valued Customer"}, your InstaCar verification requires an update. Admin Remarks: ${rawRemarks}. Update your documents at ${documentsUrl} or contact ${SUPPORT_NUMBERS}.`,
  };
}

export function buildDocumentReplacementEmail({
  name,
  documentLabel,
  remarks,
  documentsUrl = "https://www.instacarbookings.com/user/profile?tab=documents",
}: {
  name: string;
  documentLabel: string;
  remarks: string;
  documentsUrl?: string;
}) {
  const safeName = escapeEmailHtml(name || "Valued Customer");
  const safeDocLabel = escapeEmailHtml(documentLabel || "Verification Document");
  const rawRemarks = remarks || "Please upload a clearer, readable copy of this document.";
  const safeRemarks = escapeEmailHtml(rawRemarks);
  const content = `
    <p style="font-size: 18px; margin: 0 0 14px 0; color: #ffffff;">Hello <strong>${safeName}</strong>,</p>
    <p style="color: #cccccc; margin: 0 0 18px 0;">
      Your submitted document (<strong>${safeDocLabel}</strong>) was marked as <strong style="color: #fb7185;">REJECTED / FOR REPLACEMENT</strong>.
    </p>
    <div style="background-color: #1a1a1a; border-left: 4px solid #f43f5e; border-radius: 10px; padding: 18px 20px; margin: 20px 0;">
      <p style="margin: 0 0 6px 0; font-size: 11px; text-transform: uppercase; letter-spacing: 1px; color: #fb7185; font-weight: 800;">
        Admin Remark
      </p>
      <p style="margin: 0; color: #ffffff; font-size: 14px;">${safeRemarks}</p>
    </div>
    ${emailButton({ href: documentsUrl, label: "Replace / Re-upload Document" })}
  `;
  return {
    subject: `InstaCar — Document Replacement Requested (${documentLabel})`,
    html: emailWrapper({
      heading: "Document Replacement Needed",
      subheading: `${documentLabel} • Rejected / For Replacement`,
      content,
    }),
    text: `Hello ${name || "Valued Customer"}, your ${documentLabel} was marked REJECTED / FOR REPLACEMENT. Admin Remark: ${rawRemarks}. Re-upload at ${documentsUrl} or call ${SUPPORT_NUMBERS}.`,
  };
}

export function buildDocumentReuploadedCustomerEmail({
  name,
  documentLabel,
  version,
  documentsUrl = "https://www.instacarbookings.com/user/profile?tab=documents",
}: {
  name: string;
  documentLabel: string;
  version?: number;
  documentsUrl?: string;
}) {
  const safeName = escapeEmailHtml(name || "Valued Customer");
  const safeDocLabel = escapeEmailHtml(documentLabel || "Verification Document");
  const versionText = version ? ` (Revision v${version})` : "";
  const content = `
    <p style="font-size: 18px; margin: 0 0 14px 0; color: #ffffff;">Hello <strong>${safeName}</strong>,</p>
    <p style="color: #cccccc; margin: 0 0 18px 0;">
      We have received your updated document for <strong>${safeDocLabel}${escapeEmailHtml(versionText)}</strong>. Its verification status is now <strong style="color: #fbbf24;">PENDING REVIEW</strong>.
    </p>
    <div style="background-color: #1a1a1a; border-left: 4px solid #ffcc00; border-radius: 10px; padding: 18px 20px; margin: 20px 0;">
      <p style="margin: 0; color: #dddddd; font-size: 14px;">
        Our verification team has been notified and will review your new submission shortly. For faster verification, please contact us at <strong style="color: #ffcc00;">${SUPPORT_NUMBERS}</strong>.
      </p>
    </div>
    ${emailButton({ href: documentsUrl, label: "View My Documents" })}
  `;
  return {
    subject: `InstaCar — Document Re-uploaded (${documentLabel})`,
    html: emailWrapper({
      heading: "Document Received",
      subheading: `${documentLabel} • Pending Review`,
      content,
    }),
    text: `Hello ${name || "Valued Customer"}, we received your re-uploaded ${documentLabel}${versionText}. Status: PENDING REVIEW. For faster verification, call ${SUPPORT_NUMBERS}. View at ${documentsUrl}.`,
  };
}

export function buildDocumentReuploadedAdminEmail({
  customerName,
  customerEmail,
  userId,
  documentLabel,
  version,
  adminUrl = "https://www.instacarbookings.com/admin/users?role=user",
}: {
  customerName: string;
  customerEmail?: string | null;
  userId?: number;
  documentLabel: string;
  version?: number;
  adminUrl?: string;
}) {
  const safeCustomer = escapeEmailHtml(customerName || "Customer");
  const safeDocLabel = escapeEmailHtml(documentLabel || "Verification Document");
  const versionText = version ? `v${version}` : "Updated";
  const content = `
    <p style="font-size: 18px; margin: 0 0 14px 0; color: #ffffff;">Document Re-upload Notification</p>
    <p style="color: #cccccc; margin: 0 0 18px 0;">
      <strong>${safeCustomer}</strong> has re-uploaded a verification document and is awaiting admin/staff review.
    </p>
    <div style="background-color: #1a1a1a; border: 1px solid #282828; border-radius: 12px; padding: 18px 20px; margin: 20px 0;">
      <p style="margin: 4px 0; color: #dddddd; font-size: 13px;"><strong>Customer:</strong> ${safeCustomer}${userId ? ` (ID #${userId})` : ""}</p>
      ${customerEmail ? `<p style="margin: 4px 0; color: #dddddd; font-size: 13px;"><strong>Email:</strong> ${escapeEmailHtml(customerEmail)}</p>` : ""}
      <p style="margin: 4px 0; color: #ffcc00; font-size: 13px;"><strong>Document:</strong> ${safeDocLabel} (${escapeEmailHtml(versionText)})</p>
      <p style="margin: 4px 0; color: #fbbf24; font-size: 13px;"><strong>Status:</strong> PENDING REVIEW</p>
    </div>
    ${emailButton({ href: adminUrl, label: "Review Document in Admin" })}
  `;
  return {
    subject: `[Admin Alert] Document Re-uploaded — ${customerName || "Customer"} (${documentLabel})`,
    html: emailWrapper({
      heading: "Document Re-uploaded",
      subheading: `${documentLabel} • Action Needed`,
      content,
    }),
    text: `Customer ${customerName || "Customer"} re-uploaded ${documentLabel} (${versionText}). Review at ${adminUrl}.`,
  };
}

export function buildBookingPendingVerificationEmail({
  name,
  bookingId,
  carName,
  startDate,
  endDate,
  pickupTime,
  returnTime,
  fulfillmentType,
  deliveryAddress,
  totalAmount,
  dashboardUrl = "https://www.instacarbookings.com/user/mybookings",
}: {
  name: string;
  bookingId: number;
  carName: string;
  startDate: string;
  endDate: string;
  pickupTime?: string;
  returnTime?: string;
  fulfillmentType?: string;
  deliveryAddress?: string | null;
  totalAmount: number;
  dashboardUrl?: string;
}) {
  const safeName = escapeEmailHtml(name || "Valued Customer");
  const safeCar = escapeEmailHtml(carName || "Vehicle");
  const scheduleStart = pickupTime ? `${startDate} • ${pickupTime}` : startDate;
  const scheduleEnd = returnTime ? `${endDate} • ${returnTime}` : endDate;
  const content = `
    <p style="font-size: 18px; margin: 0 0 14px 0; color: #ffffff;">Hello <strong>${safeName}</strong>,</p>
    <p style="color: #cccccc; margin: 0 0 18px 0;">
      <strong>BOOKING SUBMITTED SUCCESSFULLY!</strong> Your booking (<strong>#BK-${bookingId}</strong>) and submitted requirements are currently under review by our staff.
    </p>
    <div style="background-color: #1a1a1a; border: 1px solid #282828; border-radius: 12px; padding: 18px 20px; margin: 20px 0;">
      <p style="margin: 0 0 8px 0; color: #ffcc00; font-weight: 800; font-size: 14px;">${safeCar}</p>
      <p style="margin: 4px 0; color: #dddddd; font-size: 13px;"><strong>Pick-up:</strong> ${escapeEmailHtml(scheduleStart)}</p>
      <p style="margin: 4px 0; color: #dddddd; font-size: 13px;"><strong>Return:</strong> ${escapeEmailHtml(scheduleEnd)}</p>
      ${fulfillmentType ? `<p style="margin: 4px 0; color: #dddddd; font-size: 13px;"><strong>Fulfillment:</strong> ${escapeEmailHtml(fulfillmentType)}</p>` : ""}
      ${deliveryAddress ? `<p style="margin: 4px 0; color: #dddddd; font-size: 13px;"><strong>Location:</strong> ${escapeEmailHtml(deliveryAddress)}</p>` : ""}
      <p style="margin: 4px 0; color: #dddddd; font-size: 13px;"><strong>Total Rental Amount:</strong> ₱${Number(totalAmount).toLocaleString("en-PH", { minimumFractionDigits: 2 })}</p>
      <p style="margin: 4px 0; color: #fbbf24; font-size: 13px;"><strong>Status:</strong> PENDING VERIFICATION</p>
    </div>
    <p style="color: #cccccc; font-size: 13px;">
      Please wait for our staff to verify your documents and payment and confirm your booking. For faster confirmation, please contact us: <strong style="color: #ffcc00;">${SUPPORT_NUMBERS}</strong>.
    </p>
    ${emailButton({ href: dashboardUrl, label: "Track Booking Status" })}
  `;
  return {
    subject: `InstaCar — Booking #BK-${bookingId} Submitted (Pending Verification)`,
    html: emailWrapper({
      heading: "Booking Submitted",
      subheading: `Reference #BK-${bookingId} • Pending Verification`,
      content,
    }),
    text: `BOOKING SUBMITTED SUCCESSFULLY! Your booking #BK-${bookingId} (${carName}, ${scheduleStart} to ${scheduleEnd}) is currently PENDING VERIFICATION. Please wait for our staff to verify your documents and payment. For faster confirmation, contact us: ${SUPPORT_NUMBERS}.`,
  };
}

export function buildBookingConfirmedByStaffEmail({
  name,
  bookingId,
  carName,
  startDate,
  endDate,
  fulfillmentType,
  dashboardUrl = "https://www.instacarbookings.com/user/mybookings",
}: {
  name: string;
  bookingId: number;
  carName: string;
  startDate: string;
  endDate: string;
  fulfillmentType: string;
  dashboardUrl?: string;
}) {
  const safeName = escapeEmailHtml(name || "Valued Customer");
  const safeCar = escapeEmailHtml(carName || "Vehicle");
  const content = `
    <p style="font-size: 18px; margin: 0 0 14px 0; color: #ffffff;">Hello <strong>${safeName}</strong>,</p>
    <p style="color: #cccccc; margin: 0 0 18px 0;">
      Your booking <strong style="color: #34d399;">#BK-${bookingId}</strong> has been verified and <strong>CONFIRMED</strong> by our staff!
    </p>
    <div style="background-color: #1a1a1a; border-left: 4px solid #10b981; border-radius: 12px; padding: 18px 20px; margin: 20px 0;">
      <p style="margin: 0 0 8px 0; color: #ffcc00; font-weight: 800; font-size: 14px;">${safeCar}</p>
      <p style="margin: 4px 0; color: #dddddd; font-size: 13px;"><strong>Rental Period:</strong> ${escapeEmailHtml(startDate)} to ${escapeEmailHtml(endDate)}</p>
      <p style="margin: 4px 0; color: #dddddd; font-size: 13px;"><strong>Fulfillment:</strong> ${escapeEmailHtml(fulfillmentType)}</p>
      <p style="margin: 4px 0; color: #34d399; font-size: 13px;"><strong>Status:</strong> CONFIRMED</p>
    </div>
    <p style="color: #cccccc; font-size: 13px;">
      Need any adjustments or delivery coordination? Reach us anytime at <strong style="color: #ffcc00;">${SUPPORT_NUMBERS}</strong>.
    </p>
    ${emailButton({ href: dashboardUrl, label: "View Booking Details" })}
  `;
  return {
    subject: `InstaCar — Booking #BK-${bookingId} Confirmed!`,
    html: emailWrapper({
      heading: "Booking Confirmed",
      subheading: `Reference #BK-${bookingId} • Ready for Your Trip`,
      content,
    }),
    text: `Hello ${name || "Valued Customer"}, your InstaCar booking #BK-${bookingId} (${carName}, ${startDate} to ${endDate}) has been CONFIRMED by our staff! Questions? Call ${SUPPORT_NUMBERS}.`,
  };
}

export function buildPaymentReceivedEmail({
  name,
  bookingId,
  amount,
  paymentMethod = "Cash / Transfer",
  referenceNumber,
  remainingBalance,
  notes,
  dashboardUrl = "https://www.instacarbookings.com/user/mybookings",
}: {
  name: string;
  bookingId: number;
  amount: number;
  paymentMethod?: string;
  referenceNumber?: string | null;
  remainingBalance?: number | null;
  notes?: string | null;
  dashboardUrl?: string;
}) {
  const safeName = escapeEmailHtml(name || "Valued Customer");
  const formattedAmount = Number(amount).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const formattedRemaining =
    remainingBalance !== undefined && remainingBalance !== null
      ? Number(remainingBalance).toLocaleString("en-PH", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })
      : null;

  const content = `
    <p style="font-size: 18px; margin: 0 0 14px 0; color: #ffffff;">Hello <strong>${safeName}</strong>,</p>
    <p style="color: #cccccc; margin: 0 0 18px 0;">
      We have received and recorded your payment for booking <strong style="color: #34d399;">#BK-${bookingId}</strong>.
    </p>
    <div style="background-color: #1a1a1a; border-left: 4px solid #10b981; border-radius: 12px; padding: 18px 20px; margin: 20px 0;">
      <p style="margin: 4px 0; color: #34d399; font-size: 18px; font-weight: 900;">₱${formattedAmount} Received</p>
      <p style="margin: 4px 0; color: #dddddd; font-size: 13px;"><strong>Payment Method:</strong> ${escapeEmailHtml(paymentMethod)}</p>
      ${referenceNumber ? `<p style="margin: 4px 0; color: #dddddd; font-size: 13px;"><strong>Reference #:</strong> ${escapeEmailHtml(referenceNumber)}</p>` : ""}
      ${formattedRemaining !== null ? `<p style="margin: 4px 0; color: #ffcc00; font-size: 13px;"><strong>Remaining Balance:</strong> ₱${formattedRemaining}</p>` : ""}
      ${notes ? `<p style="margin: 6px 0 0 0; color: #aaaaaa; font-size: 12px;"><strong>Notes:</strong> ${escapeEmailHtml(notes)}</p>` : ""}
    </div>
    ${emailButton({ href: dashboardUrl, label: "View Payment & Booking" })}
  `;
  return {
    subject: `InstaCar — Payment Received for Booking #BK-${bookingId}`,
    html: emailWrapper({
      heading: "Payment Received",
      subheading: `Reference #BK-${bookingId}`,
      content,
    }),
    text: `Hello ${name || "Valued Customer"}, we received your payment of PHP ${formattedAmount} via ${paymentMethod} for booking #BK-${bookingId}.${formattedRemaining !== null ? ` Remaining balance: PHP ${formattedRemaining}.` : ""} Contact ${SUPPORT_NUMBERS} for assistance.`,
  };
}

export function buildPaymentIssueEmail({
  name,
  bookingId,
  issueRemarks,
  carName,
  dashboardUrl = "https://www.instacarbookings.com/user/mybookings",
}: {
  name: string;
  bookingId: number;
  issueRemarks: string;
  carName?: string | null;
  dashboardUrl?: string;
}) {
  const safeName = escapeEmailHtml(name || "Valued Customer");
  const rawRemarks = issueRemarks || "We could not verify your uploaded payment receipt. Please re-upload a clear receipt or contact our staff.";
  const safeRemarks = escapeEmailHtml(rawRemarks);

  const content = `
    <p style="font-size: 18px; margin: 0 0 14px 0; color: #ffffff;">Hello <strong>${safeName}</strong>,</p>
    <p style="color: #cccccc; margin: 0 0 18px 0;">
      There is an issue with the payment verification for your booking <strong>#BK-${bookingId}</strong>${carName ? ` (${escapeEmailHtml(carName)})` : ""}.
    </p>
    <div style="background-color: #1a1a1a; border-left: 4px solid #f43f5e; border-radius: 10px; padding: 18px 20px; margin: 20px 0;">
      <p style="margin: 0 0 6px 0; font-size: 11px; text-transform: uppercase; letter-spacing: 1px; color: #fb7185; font-weight: 800;">
        Payment Verification Remarks
      </p>
      <p style="margin: 0; color: #ffffff; font-size: 14px;">${safeRemarks}</p>
    </div>
    <p style="color: #cccccc; font-size: 13px;">
      Please contact our team immediately at <strong style="color: #ffcc00;">${SUPPORT_NUMBERS}</strong> or check your booking dashboard to resolve this and avoid reservation delays.
    </p>
    ${emailButton({ href: dashboardUrl, label: "View Booking Details" })}
  `;
  return {
    subject: `InstaCar — Payment Verification Issue on Booking #BK-${bookingId}`,
    html: emailWrapper({
      heading: "Payment Verification Issue",
      subheading: `Action Required • #BK-${bookingId}`,
      content,
    }),
    text: `Hello ${name || "Valued Customer"}, there is a payment verification issue for booking #BK-${bookingId}. Remarks: ${rawRemarks}. Please contact ${SUPPORT_NUMBERS} or check ${dashboardUrl}.`,
  };
}

export function buildBookingUpdatedEmail({
  name,
  bookingId,
  carName,
  previousCarName,
  startDate,
  endDate,
  pickupTime,
  returnTime,
  fulfillmentType,
  totalPrice,
  changeSummary,
  dashboardUrl = "https://www.instacarbookings.com/user/mybookings",
}: {
  name: string;
  bookingId: number;
  carName: string;
  previousCarName?: string | null;
  startDate: string;
  endDate: string;
  pickupTime?: string;
  returnTime?: string;
  fulfillmentType?: string;
  totalPrice?: number | null;
  changeSummary?: string | null;
  dashboardUrl?: string;
}) {
  const safeName = escapeEmailHtml(name || "Valued Customer");
  const safeCar = escapeEmailHtml(carName || "Vehicle");
  const scheduleStart = pickupTime ? `${startDate} • ${pickupTime}` : startDate;
  const scheduleEnd = returnTime ? `${endDate} • ${returnTime}` : endDate;
  const formattedTotal =
    totalPrice !== undefined && totalPrice !== null
      ? Number(totalPrice).toLocaleString("en-PH", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })
      : null;

  const content = `
    <p style="font-size: 18px; margin: 0 0 14px 0; color: #ffffff;">Hello <strong>${safeName}</strong>,</p>
    <p style="color: #cccccc; margin: 0 0 18px 0;">
      Your reservation <strong style="color: #ffcc00;">#BK-${bookingId}</strong> has been updated with revised schedule or vehicle details.
    </p>
    <div style="background-color: #1a1a1a; border-left: 4px solid #ffcc00; border-radius: 12px; padding: 18px 20px; margin: 20px 0;">
      ${previousCarName && previousCarName !== carName ? `<p style="margin: 4px 0; color: #999999; font-size: 13px;"><strong>Previous Vehicle:</strong> ${escapeEmailHtml(previousCarName)}</p>` : ""}
      <p style="margin: 4px 0; color: #ffcc00; font-weight: 800; font-size: 14px;"><strong>Vehicle:</strong> ${safeCar}</p>
      <p style="margin: 4px 0; color: #dddddd; font-size: 13px;"><strong>Pick-up:</strong> ${escapeEmailHtml(scheduleStart)}</p>
      <p style="margin: 4px 0; color: #dddddd; font-size: 13px;"><strong>Return:</strong> ${escapeEmailHtml(scheduleEnd)}</p>
      ${fulfillmentType ? `<p style="margin: 4px 0; color: #dddddd; font-size: 13px;"><strong>Fulfillment:</strong> ${escapeEmailHtml(fulfillmentType)}</p>` : ""}
      ${formattedTotal !== null ? `<p style="margin: 6px 0 0 0; color: #ffffff; font-size: 14px;"><strong>Updated Total:</strong> ₱${formattedTotal}</p>` : ""}
      ${changeSummary ? `<p style="margin: 8px 0 0 0; color: #cccccc; font-size: 12px;"><strong>Summary:</strong> ${escapeEmailHtml(changeSummary)}</p>` : ""}
    </div>
    <p style="color: #cccccc; font-size: 13px;">
      If you have any questions about these changes, please contact us at <strong style="color: #ffcc00;">${SUPPORT_NUMBERS}</strong>.
    </p>
    ${emailButton({ href: dashboardUrl, label: "Review Updated Booking" })}
  `;
  return {
    subject: `InstaCar — Booking #BK-${bookingId} Schedule / Vehicle Updated`,
    html: emailWrapper({
      heading: "Booking Updated",
      subheading: `Reference #BK-${bookingId} • Revised Details`,
      content,
    }),
    text: `Hello ${name || "Valued Customer"}, your booking #BK-${bookingId} has been updated. Vehicle: ${carName}. Schedule: ${scheduleStart} to ${scheduleEnd}.${formattedTotal !== null ? ` Updated Total: PHP ${formattedTotal}.` : ""} Contact ${SUPPORT_NUMBERS} for questions.`,
  };
}
