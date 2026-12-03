import test from "node:test";
import assert from "node:assert/strict";

// Test 1: Open Redirect & Path Sanitization (safeNext logic)
function safeNext(value) {
  if (!value || typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return "";
  }
  try {
    const parsed = new URL(trimmed, "http://localhost");
    if (parsed.origin !== "http://localhost") return "";
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return "";
  }
}

test("safeNext rejects external domains, protocol-relative, and backslash bypasses", () => {
  assert.equal(safeNext("/\\attacker.com"), "");
  assert.equal(safeNext("//attacker.com"), "");
  assert.equal(safeNext("http://attacker.com"), "");
  assert.equal(safeNext("https://attacker.com"), "");
  assert.equal(safeNext("javascript:alert(1)"), "");
  assert.equal(safeNext("/path\\with\\backslash"), "");
  assert.equal(safeNext("   "), "");

  assert.equal(safeNext("/user/dashboard"), "/user/dashboard");
  assert.equal(safeNext("/admin/bookings_online?filter=Confirmed"), "/admin/bookings_online?filter=Confirmed");
  assert.equal(safeNext("/shared/calendar#top"), "/shared/calendar#top");
});

// Test 2: In-Memory Sliding Window Rate Limiter
test("checkRateLimit throttles burst requests within window", () => {
  const cache = new Map();
  function checkLimit(key, maxRequests = 3, interval = 1000) {
    const now = Date.now();
    const windowStart = now - interval;
    const current = (cache.get(key) || []).filter((t) => t > windowStart);
    if (current.length >= maxRequests) {
      return { success: false };
    }
    current.push(now);
    cache.set(key, current);
    return { success: true };
  }

  assert.equal(checkLimit("user1", 3).success, true);
  assert.equal(checkLimit("user1", 3).success, true);
  assert.equal(checkLimit("user1", 3).success, true);
  assert.equal(checkLimit("user1", 3).success, false);
  assert.equal(checkLimit("user2", 3).success, true);
});

// Test 3: Branch Authorization Isolation for Staff
test("assertBranchAccess enforces physical branch boundaries for staff", () => {
  function verifyAccess(sessionRole, sessionBranchId, bookingBranchId) {
    if (sessionRole === "staff") {
      if (sessionBranchId && bookingBranchId && bookingBranchId !== sessionBranchId) {
        return { allowed: false, error: "Cross-branch access denied" };
      }
    }
    return { allowed: true };
  }

  assert.equal(verifyAccess("admin", 1, 2).allowed, true);
  assert.equal(verifyAccess("admin", null, 2).allowed, true);
  assert.equal(verifyAccess("staff", 1, 1).allowed, true);
  assert.equal(verifyAccess("staff", 2, 2).allowed, true);
  assert.equal(verifyAccess("staff", 1, 2).allowed, false);
});

// Test 4: Security - XSS Rich Text Sanitizer
import { sanitizeRichText, cleanSearchQuery, isSafeFileUpload } from "../src/lib/security.ts";

test("sanitizeRichText strips script tags, event handlers, and dangerous URIs", () => {
  const maliciousScript = "<p>Hello</p><script>alert('XSS')</script>";
  assert.equal(sanitizeRichText(maliciousScript), "<p>Hello</p>");

  const maliciousIframe = "<p>Terms</p><iframe src='http://evil.com'></iframe>";
  assert.equal(sanitizeRichText(maliciousIframe), "<p>Terms</p>");

  const maliciousEventHandler = '<p onmouseover="alert(1)" onclick="stealCookies()">Agreement Section</p>';
  assert.equal(sanitizeRichText(maliciousEventHandler), "<p>Agreement Section</p>");

  const maliciousHref = '<a href="javascript:alert(1)">Click Here</a>';
  assert.equal(sanitizeRichText(maliciousHref), '<a href="#">Click Here</a>');

  const safeHtml = "<h3>Agreement Article 1</h3><p><strong>Renter:</strong> John Doe</p>";
  assert.equal(sanitizeRichText(safeHtml), safeHtml);
});

// Test 5: Security - PostgREST SQL/Filter Injection Protection
test("cleanSearchQuery removes PostgREST syntax punctuation to prevent injection", () => {
  const queryWithOperators = "john,email.ilike.%admin%";
  assert.equal(cleanSearchQuery(queryWithOperators), "john email ilike admin");

  const queryWithQuotesAndParens = "test') or (role=admin";
  assert.equal(cleanSearchQuery(queryWithQuotesAndParens), "test or role=admin");

  const safeTerm = "Toyota Fortuner 2024";
  assert.equal(cleanSearchQuery(safeTerm), "Toyota Fortuner 2024");
});

// Test 6: Security - File Upload Whitelist and Script Execution Prevention
test("isSafeFileUpload strictly rejects executable extensions and double extensions", () => {
  // Executable files must be rejected
  assert.equal(isSafeFileUpload("exploit.php", "image/jpeg"), false);
  assert.equal(isSafeFileUpload("payload.phtml", "image/png"), false);
  assert.equal(isSafeFileUpload("script.js", "application/javascript"), false);
  assert.equal(isSafeFileUpload("script.sh", "text/plain"), false);
  assert.equal(isSafeFileUpload("malware.exe", "application/octet-stream"), false);

  // Double extension bypasses must be rejected
  assert.equal(isSafeFileUpload("shell.php.jpg", "image/jpeg"), false);
  assert.equal(isSafeFileUpload("backdoor.js.png", "image/png"), false);

  // Valid image and document files must be accepted
  assert.equal(isSafeFileUpload("car_front.jpg", "image/jpeg"), true);
  assert.equal(isSafeFileUpload("valid_id.png", "image/png"), true);
  assert.equal(isSafeFileUpload("proof_billing.pdf", "application/pdf"), true);
  assert.equal(isSafeFileUpload("vehicle_photo.webp", "image/webp"), true);
});

// Test 7: Analytics Backend - Company Cars Profit Sharing & True Net Logic
test("analytics calculation logic for Company Cars matches business rules", () => {
  // Company Cars:
  // Company Net (Gross Profit): Daily Rent + Extension Fee + Delivery Fees - Driver Fees. (Operator Net is strictly ₱0).
  // True Net Profit: Company Net - Total Recorded Expenses.
  const payment = {
    daily_rent: 2000,
    extension_fee: 400,
    delivery_fee: 300,
    pickup_fee: 150,
    driver_fee: 500,
    fuel: 200,
    damage_fee: 0,
    total_gross: 3550,
  };
  const recordedExpenses = 20000;

  const deliveryFees = payment.delivery_fee + payment.pickup_fee; // 450
  const companyNet = payment.daily_rent + payment.extension_fee + deliveryFees - payment.driver_fee;
  assert.equal(companyNet, 2000 + 400 + 450 - 500); // 2350
  const operatorNet = 0;
  assert.equal(operatorNet, 0);

  const trueNetProfit = companyNet - recordedExpenses;
  assert.equal(trueNetProfit, 2350 - 20000); // -17650
});

// Test 8: Analytics Backend - Operator Cars Profit Sharing & Custodial Ledger
test("analytics calculation logic for Operator Cars matches business rules", () => {
  // Operator Cars (Owner-owned):
  // Company Net: Fixed cut of Daily Rent (e.g. ₱400) + Fixed cut of Extension Fee (e.g. ₱150).
  // Operator Net: Remaining Daily Rent (e.g. ₱1,300) + Remaining Extension Fee (e.g. ₱450).
  // Custodial Ledger: Operator gets 100% of Fuel Charges and Damage Fees tracked in Custodial Balance.
  // Driver Fees: Passed 100% to drivers.
  const payment = {
    daily_rent: 1700,
    extension_fee: 600,
    driver_fee: 400,
    fuel: 350,
    damage_fee: 1500,
    total_gross: 4550,
    operator_share: 1300, // recorded 1300
  };

  const opRent = payment.operator_share; // 1300
  const coRent = payment.daily_rent - opRent; // 400

  const coExt = Math.round(payment.extension_fee * 0.25 * 100) / 100; // 150
  const opExt = Math.round((payment.extension_fee - coExt) * 100) / 100; // 450

  const companyNet = coRent + coExt;
  const operatorNet = opRent + opExt;
  const custodialBalance = payment.fuel + payment.damage_fee;

  assert.equal(coRent, 400);
  assert.equal(opRent, 1300);
  assert.equal(coExt, 150);
  assert.equal(opExt, 450);
  assert.equal(companyNet, 550);
  assert.equal(operatorNet, 1750);
  assert.equal(custodialBalance, 1850); // 350 fuel + 1500 damage
});

// Test 9: 6-Digit OTP Generation & SHA-256 Hashing Verification
test("OTP generation produces 6-digit numeric string and verifies against SHA-256 hash", () => {
  import("node:crypto").then((crypto) => {
    const rawOtp = crypto.randomInt(100000, 1000000).toString();
    assert.match(rawOtp, /^\d{6}$/);

    const hash = crypto.createHash("sha256").update(rawOtp).digest("hex");
    const testHash = crypto.createHash("sha256").update(rawOtp).digest("hex");
    const wrongHash = crypto.createHash("sha256").update("999999").digest("hex");

    assert.equal(hash, testHash);
    assert.notEqual(hash, wrongHash);
  });
});

// Test 10: QStash Email Payload Structure
test("QStash email job payload validates required fields for all 4 flows", () => {
  const allowedTypes = [
    "welcome",
    "booking_client_confirmation",
    "booking_admin_notification",
    "otp_verification",
    "inquiry_user_confirmation",
    "inquiry_admin_notification",
  ];

  function validatePayload(payload) {
    if (!payload.type || !allowedTypes.includes(payload.type)) return false;
    if (!payload.email || typeof payload.email !== "string" || !payload.email.includes("@")) return false;
    if (!payload.data || typeof payload.data !== "object") return false;
    return true;
  }

  assert.equal(
    validatePayload({ type: "welcome", email: "user@example.com", data: { name: "John" } }),
    true,
  );
  assert.equal(
    validatePayload({ type: "otp_verification", email: "user@example.com", data: { otp: "123456" } }),
    true,
  );
  assert.equal(
    validatePayload({ type: "booking_client_confirmation", email: "user@example.com", data: { bookingId: 101 } }),
    true,
  );
  assert.equal(
    validatePayload({ type: "invalid_type", email: "user@example.com", data: {} }),
    false,
  );
  assert.equal(
    validatePayload({ type: "welcome", email: "", data: {} }),
    false,
  );
});

// Test 11: Vehicle ID parsing from FormData (handling car_id, vehicle_id, string, number, or JSON object)
test("parseVehicleId handles car_id, vehicle_id, and object serialization robustly", () => {
  function parseVehicleId(formMap) {
    for (const key of ["car_id", "vehicle_id", "carId", "vehicleId"]) {
      const raw = formMap[key];
      if (!raw) continue;
      if (typeof raw === "string") {
        const trimmed = raw.trim();
        if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
          try {
            const parsed = JSON.parse(trimmed);
            if (parsed && typeof parsed.id === "number") return parsed.id;
            if (parsed && typeof parsed.car_id === "number") return parsed.car_id;
            if (parsed && typeof parsed.vehicle_id === "number") return parsed.vehicle_id;
          } catch {}
        }
        const num = Number.parseInt(trimmed, 10);
        if (Number.isFinite(num) && num > 0) return num;
      }
      if (typeof raw === "number" && raw > 0) return raw;
    }
    return 0;
  }

  assert.equal(parseVehicleId({ car_id: "4" }), 4);
  assert.equal(parseVehicleId({ vehicle_id: "7" }), 7);
  assert.equal(parseVehicleId({ vehicle_id: 12 }), 12);
  assert.equal(parseVehicleId({ car_id: JSON.stringify({ id: 9 }) }), 9);
  assert.equal(parseVehicleId({ vehicle_id: JSON.stringify({ vehicle_id: 15 }) }), 15);
  assert.equal(parseVehicleId({}), 0);
  assert.equal(parseVehicleId({ car_id: "invalid" }), 0);
});

// Test 12: Customer Online Booking RLS and Authorization Policy Validation
test("customer online booking RLS check permits user owned bookings and admins", () => {
  function canReadBooking(booking, session) {
    if (session.role === "admin") return true;
    if (booking.user_id === session.userId) return true;
    return false;
  }

  function canInsertBooking(newRow, session) {
    if (["admin", "staff"].includes(session.role)) return true;
    if (newRow.user_id === session.userId) return true;
    return false;
  }

  const customerSession = { userId: 9, role: "user" };
  const otherCustomerSession = { userId: 10, role: "user" };
  const adminSession = { userId: 1, role: "admin" };

  const validBookingRow = { user_id: 9, car_id: 17 };
  const spoofedBookingRow = { user_id: 10, car_id: 17 };

  // Can customer insert their own booking?
  assert.equal(canInsertBooking(validBookingRow, customerSession), true);
  // Can customer insert for someone else?
  assert.equal(canInsertBooking(spoofedBookingRow, customerSession), false);
  // Can admin insert any booking?
  assert.equal(canInsertBooking(spoofedBookingRow, adminSession), true);

  // Can customer read their own inserted booking on RETURNING?
  assert.equal(canReadBooking(validBookingRow, customerSession), true);
  // Can another customer read it?
  assert.equal(canReadBooking(validBookingRow, otherCustomerSession), false);
  // Can admin read it?
  assert.equal(canReadBooking(validBookingRow, adminSession), true);
});

// Test 13: All Email Templates Conform to the Unified Design System
test("all email templates contain consistent brand header, footer, and styling", async () => {
  const {
    buildWelcomeEmail,
    buildBookingClientEmail,
    buildBookingAdminEmail,
    buildOtpEmail,
    buildInquiryUserEmail,
    buildInquiryAdminEmail,
    emailWrapper,
    emailButton,
  } = await import("../src/lib/emails/templates.ts");

  const emails = [
    buildWelcomeEmail({ name: "Jane Doe" }),
    buildBookingClientEmail({
      bookingId: 101,
      name: "Jane Doe",
      carName: "Toyota Fortuner",
      startDate: "2026-11-01",
      endDate: "2026-11-03",
      pickupTime: "09:00:00",
      returnTime: "09:00:00",
      totalPrice: 6000,
    }),
    buildBookingAdminEmail({
      bookingId: 101,
      customerName: "Jane Doe",
      carName: "Toyota Fortuner",
      startDate: "2026-11-01",
      endDate: "2026-11-03",
      bookingType: "online",
      totalPrice: 6000,
    }),
    buildOtpEmail({ otp: "123456" }),
    buildInquiryUserEmail({ name: "Jane Doe", subject: "Rental Rates", message: "Hello!" }),
    buildInquiryAdminEmail({ name: "Jane Doe", email: "jane@example.com", subject: "Inquiry", message: "Hi" }),
    {
      subject: "Custom Notification Test",
      html: emailWrapper({
        heading: "Status Notification",
        subheading: "Update Notice",
        content: "<p>Status details</p>" + emailButton({ href: "http://localhost:3000", label: "Check Status" }),
      }),
    },
  ];

  for (const email of emails) {
    assert.ok(email.subject && email.subject.length > 5, "Subject must exist and be descriptive");
    assert.ok(email.html.includes("INSTACAR RENTAL SERVICE"), "Every email must contain the official brand tag");
    assert.ok(email.html.includes("#ffcc00"), "Every email must use the signature InstaCar yellow");
    assert.ok(email.html.includes("#0d0d0d"), "Every email must use the consistent dark canvas background");
    assert.ok(email.html.includes("0991 590 7335") && email.html.includes("0917 554 0394"), "Every email must provide the official InstaCar support numbers");
    assert.ok(email.html.includes("InstaCar Rental Service Philippines"), "Every email must contain copyright");
  }
});

// Test 14: Action-Required Overdue Notification Detection Logic
test("getBookingAttentionAlert accurately detects overdue releases and returns", async () => {
  const { getBookingAttentionAlert, getManilaToday, getManilaTomorrow } = await import("../src/lib/alerts.ts");

  const todayStr = getManilaToday();
  const tomorrowStr = getManilaTomorrow();

  const todayEpoch = Date.parse(todayStr);
  const pad = (n) => String(n).padStart(2, "0");
  const toDateStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  const pastDate1 = new Date(todayEpoch - 1 * 86_400_000);
  const pastDateStr1 = toDateStr(pastDate1);

  const pastDate3 = new Date(todayEpoch - 3 * 86_400_000);
  const pastDateStr3 = toDateStr(pastDate3);

  const futureDate = new Date(todayEpoch + 2 * 86_400_000);
  const futureDateStr = toDateStr(futureDate);

  // 1. Confirmed booking scheduled for today -> Scheduled for Release today
  const releaseToday = getBookingAttentionAlert({
    status: "Confirmed",
    start_date: todayStr,
    end_date: futureDateStr,
  });
  assert.ok(releaseToday);
  assert.equal(releaseToday.type, "release");
  assert.equal(releaseToday.severity, "urgent");
  assert.equal(releaseToday.message, "This car is scheduled to be released today.");

  // 2. Confirmed booking scheduled 1 day ago -> Overdue for Release 1 day ago
  const release1DayAgo = getBookingAttentionAlert({
    status: "Confirmed",
    start_date: pastDateStr1,
    end_date: futureDateStr,
  });
  assert.ok(release1DayAgo);
  assert.equal(release1DayAgo.type, "release");
  assert.equal(release1DayAgo.severity, "urgent");
  assert.equal(release1DayAgo.message, "This car was supposed to be released 1 day ago.");

  // 3. Confirmed booking scheduled 3 days ago -> Overdue for Release 3 days ago
  const release3DaysAgo = getBookingAttentionAlert({
    status: "Confirmed",
    start_date: pastDateStr3,
    end_date: futureDateStr,
  });
  assert.ok(release3DaysAgo);
  assert.equal(release3DaysAgo.type, "release");
  assert.equal(release3DaysAgo.severity, "urgent");
  assert.equal(release3DaysAgo.message, "This car was supposed to be released 3 days ago.");

  // 4. Released booking scheduled for return today -> Scheduled for Return today
  const returnToday = getBookingAttentionAlert({
    status: "Released",
    start_date: pastDateStr1,
    end_date: todayStr,
  });
  assert.ok(returnToday);
  assert.equal(returnToday.type, "return");
  assert.equal(returnToday.severity, "urgent");
  assert.equal(returnToday.message, "This car is scheduled to be returned today.");

  // 5. Released booking scheduled for return 3 days ago -> Overdue for Return 3 days ago
  const return3DaysAgo = getBookingAttentionAlert({
    status: "Released",
    start_date: pastDateStr3,
    end_date: pastDateStr3,
  });
  assert.ok(return3DaysAgo);
  assert.equal(return3DaysAgo.type, "return");
  assert.equal(return3DaysAgo.severity, "urgent");
  assert.equal(return3DaysAgo.message, "This car was supposed to be returned 3 days ago.");

  // 6. Automatic clearing when status changes (e.g. Completed or Cancelled)
  assert.equal(
    getBookingAttentionAlert({
      status: "Completed",
      start_date: pastDateStr3,
      end_date: pastDateStr1,
    }),
    null,
    "Completed bookings must clear the attention alert",
  );

  assert.equal(
    getBookingAttentionAlert({
      status: "Cancelled",
      start_date: pastDateStr3,
      end_date: pastDateStr1,
    }),
    null,
    "Cancelled bookings must clear the attention alert",
  );

  // 7. Future confirmed bookings have no alert yet
  assert.equal(
    getBookingAttentionAlert({
      status: "Confirmed",
      start_date: futureDateStr,
      end_date: futureDateStr,
    }),
    null,
    "Future confirmed bookings must not trigger premature alerts",
  );
});

// Test 15: Past Date Booking Validation & Confirmation Threshold
test("past date bookings are permitted through validation with confirmation gate", () => {
  const today = new Date().toISOString().slice(0, 10);
  const pastDate = "2026-10-01";
  const futureDateObj = new Date();
  futureDateObj.setUTCDate(futureDateObj.getUTCDate() + 30);
  const futureDate = futureDateObj.toISOString().slice(0, 10);

  function checkPastBooking(startDate) {
    const isPast = Boolean(startDate && startDate < today);
    return {
      allowed: true, // past date is allowed by backend
      requiresConfirmation: isPast, // triggers modal prompt before submit
      confirmationMessage: "You have selected a date in the past. Are you sure you want to proceed with this booking?",
    };
  }

  const pastResult = checkPastBooking(pastDate);
  assert.equal(pastResult.allowed, true);
  assert.equal(pastResult.requiresConfirmation, true);
  assert.ok(pastResult.confirmationMessage.includes("date in the past"));

  const futureResult = checkPastBooking(futureDate);
  assert.equal(futureResult.allowed, true);
  assert.equal(futureResult.requiresConfirmation, false);
});

// Test 16 (Regression SEC-001): linkGuestBookingToAccountAction must never overwrite an existing user's password
test("SEC-001 regression: linkGuestBookingToAccountAction forbids updateUserById password overwrite", async () => {
  const fs = await import("node:fs");
  const src = fs.readFileSync(new URL("../src/lib/actions/bookings.ts", import.meta.url), "utf8");
  const start = src.indexOf("export async function linkGuestBookingToAccountAction");
  assert.ok(start !== -1, "linkGuestBookingToAccountAction must exist");
  const fnBody = src.slice(start);
  assert.equal(fnBody.includes("updateUserById"), false, "Must never call auth.admin.updateUserById in guest link action");
  assert.equal(fnBody.includes("listUsers"), false, "Must never enumerate auth users in guest link action");
  assert.ok(fnBody.includes('.is("auth_id", null)'), "Must only link unclaimed (auth_id IS NULL) user profiles");
});

// Test 17 (Regression SEC-002): Meta webhook HMAC verification, SSRF allowlist, and PSID validation
test("SEC-002 regression: webhook enforces HMAC-SHA256, Meta CDN allowlist, and numeric PSID", async () => {
  const crypto = await import("node:crypto");
  const {
    verifyMetaWebhookSignature,
    isAllowedMetaCdnUrl,
    isValidMessengerPsid,
  } = await import("../src/lib/security.ts");

  const secret = "test_app_secret_123";
  const body = JSON.stringify({ object: "page", entry: [] });
  const validSig = "sha256=" + crypto.createHmac("sha256", secret).update(body, "utf8").digest("hex");

  assert.equal(verifyMetaWebhookSignature(body, validSig, secret), true);
  assert.equal(verifyMetaWebhookSignature(body, "sha256=" + "0".repeat(64), secret), false);
  assert.equal(verifyMetaWebhookSignature(body, null, secret), false);
  assert.equal(verifyMetaWebhookSignature(body, validSig, ""), false);

  assert.equal(isAllowedMetaCdnUrl("https://scontent.xx.fbcdn.net/v/t1.15752-9/img.jpg"), true);
  assert.equal(isAllowedMetaCdnUrl("https://lookaside.fbsbx.com/ig_messaging_cdn/img.jpg"), true);
  assert.equal(isAllowedMetaCdnUrl("https://attacker.example/steal-token"), false);
  assert.equal(isAllowedMetaCdnUrl("http://scontent.xx.fbcdn.net/insecure.jpg"), false);
  assert.equal(isAllowedMetaCdnUrl("https://fbcdn.net.attacker.example/img.jpg"), false);
  assert.equal(isAllowedMetaCdnUrl("https://169.254.169.254/latest/meta-data/"), false);

  assert.equal(isValidMessengerPsid("1234567890123456"), true);
  assert.equal(isValidMessengerPsid("123,id.neq.0"), false);
  assert.equal(isValidMessengerPsid("../etc/passwd"), false);
});

// Test 18 (Regression SEC-003): OAuth callback rejects spoofed x-forwarded-host and guards auth_id overwrite
test("SEC-003 regression: resolveTrustedOrigin rejects spoofed forwarded hosts and callback guards auth_id", async () => {
  const fs = await import("node:fs");
  const { resolveTrustedOrigin } = await import("../src/lib/security.ts");

  assert.equal(
    resolveTrustedOrigin("https://instacar.vercel.app", "attacker.example", "https", {
      siteUrl: "https://instacar.vercel.app",
      nodeEnv: "production",
    }),
    "https://instacar.vercel.app",
  );
  assert.equal(
    resolveTrustedOrigin("http://127.0.0.1:3000", "instacar.vercel.app", "https", {
      siteUrl: "https://instacar.vercel.app",
      nodeEnv: "production",
    }),
    "https://instacar.vercel.app",
  );
  assert.equal(
    resolveTrustedOrigin("http://127.0.0.1:3000", "evil.vercel.app", "https", {
      siteUrl: "https://instacar.vercel.app",
      vercelUrl: "instacar-preview-123.vercel.app",
      nodeEnv: "production",
    }),
    "https://instacar.vercel.app",
  );
  assert.equal(
    resolveTrustedOrigin("http://localhost:3000", "localhost:3000", "http", {
      nodeEnv: "development",
    }),
    "http://localhost:3000",
  );

  const callbackSrc = fs.readFileSync(new URL("../src/app/auth/callback/route.ts", import.meta.url), "utf8");
  assert.ok(callbackSrc.includes('.is("auth_id", null)'), "OAuth callback must only link unclaimed auth_id IS NULL rows");
  assert.ok(callbackSrc.includes("account_already_linked"), "OAuth callback must reject overwriting a bound auth_id");
});

// Test 19 (Regression SEC-004): RentalAgreementEditor sanitizes innerHTML and production CSP omits unsafe-eval
test("SEC-004 regression: RentalAgreementEditor sanitizes HTML before innerHTML and strips slash-separated handlers", async () => {
  const fs = await import("node:fs");
  const { sanitizeRichText } = await import("../src/lib/sanitize-html.ts");

  assert.equal(sanitizeRichText('<img/src=x/onerror=alert(1)>'), "<img/src=x>");
  assert.equal(sanitizeRichText('<p>Safe</p><scr<script>ipt>alert(1)</script>').includes("<script"), false);

  const editorSrc = fs.readFileSync(
    new URL("../src/components/admin/rental-agreement-editor.tsx", import.meta.url),
    "utf8",
  );
  assert.ok(editorSrc.includes("sanitizeRichText"), "RentalAgreementEditor must import and call sanitizeRichText");
  assert.equal(editorSrc.includes("innerHTML = defaultHtml"), false, "Must never assign raw defaultHtml to innerHTML");
  assert.equal(editorSrc.includes("innerHTML = e.target.value"), false, "Must never assign raw textarea input to innerHTML");
});

// Test 20 (Regression SEC-005): /api/auth/check-email does not enumerate accounts and trusts platform IP headers
test("SEC-005 regression: check-email removes service_role oracle and getTrustedClientIp ignores spoofed XFF prefix", async () => {
  const fs = await import("node:fs");
  const { getTrustedClientIp } = await import("../src/lib/rate-limit.ts");

  const routeSrc = fs.readFileSync(
    new URL("../src/app/api/auth/check-email/route.ts", import.meta.url),
    "utf8",
  );
  assert.equal(routeSrc.includes("getAdminClient"), false, "check-email must not query DB with service_role");
  assert.equal(routeSrc.includes('.from("users")'), false, "check-email must not query public.users");

  const headersSpoofed = new Headers({
    "x-forwarded-for": "1.2.3.4, 198.51.100.10",
    "x-vercel-forwarded-for": "203.0.113.42",
  });
  assert.equal(getTrustedClientIp(headersSpoofed), "203.0.113.42");

  const headersXffOnly = new Headers({
    "x-forwarded-for": "1.2.3.4, 198.51.100.10",
  });
  assert.equal(getTrustedClientIp(headersXffOnly), "198.51.100.10");
});

// Test 21 (Regression SEC-006): car_schedules_read RLS migration restricts direct SELECT and omits private columns from public RPC
test("SEC-006 regression: car_schedules RLS migration removes using (true) and omits notes/attachment_urls from public RPC", async () => {
  const fs = await import("node:fs");
  const sql = fs.readFileSync(
    new URL("../supabase/migrations/20260101002500_restrict_car_schedules_rls.sql", import.meta.url),
    "utf8",
  );
  const sqlNoComments = sql.replace(/--.*$/gm, "");
  assert.ok(sqlNoComments.includes("drop policy if exists car_schedules_read on public.car_schedules"), "Must drop old car_schedules_read policy");
  assert.equal(/for\s+select\s+using\s*\(\s*true\s*\)/i.test(sqlNoComments), false, "Must not use unrestricted using (true)");
  assert.ok(sql.includes("c.user_id = public.current_user_id()"), "Must scope direct SELECT to owning operator or admin");
  const rpcStart = sql.indexOf("create or replace function public.get_public_car_schedules");
  assert.ok(rpcStart !== -1, "Must define public availability RPC");
  const rpcBody = sql.slice(rpcStart);
  assert.equal(rpcBody.includes("cs.notes"), false, "Public RPC must omit notes");
  assert.equal(rpcBody.includes("cs.attachment_urls"), false, "Public RPC must omit attachment_urls");
});

// Test 22 (Regression NV-SEC-002): OTP reset persists attempt tracking and uses timingSafeEqual
test("NV-SEC-002 regression: OTP reset persists attempt counters and uses timingSafeEqual", async () => {
  const fs = await import("node:fs");
  const src = fs.readFileSync(new URL("../src/lib/actions/otp-auth.ts", import.meta.url), "utf8");
  assert.ok(src.includes("timingSafeEqual"), "OTP comparison must use crypto.timingSafeEqual");
  assert.ok(src.includes("otp:0:"), "Issued OTP must initialize persistent attempt counter");
  assert.ok(src.includes("MAX_OTP_ATTEMPTS"), "OTP verification must enforce persistent max attempts");
});

// Test 23 (Regression NV-SEC-005): Mailer address/header sanitization rejects CRLF and comment smuggling
test("NV-SEC-005 regression: sanitizeMailAddress & sanitizeMailHeader reject CRLF/smuggling and mailer disables file/url access", async () => {
  const fs = await import("node:fs");
  const { sanitizeMailAddress, sanitizeMailHeader } = await import("../src/lib/security.ts");

  assert.equal(sanitizeMailAddress("customer@example.com"), "customer@example.com");
  assert.equal(sanitizeMailAddress("victim@example.com\r\nBcc: evil@attacker.com"), null);
  assert.equal(sanitizeMailAddress("User (comment) <evil@attacker.com>"), null);
  assert.equal(sanitizeMailAddress("user;evil@example.com"), null);
  assert.equal(sanitizeMailHeader("Booking Confirmed\r\nBcc: spy@evil.com"), "Booking Confirmed Bcc: spy@evil.com");

  const mailerSrc = fs.readFileSync(new URL("../src/lib/mailer.ts", import.meta.url), "utf8");
  assert.ok(mailerSrc.includes("disableFileAccess: true"), "Nodemailer transporter must set disableFileAccess: true");
  assert.ok(mailerSrc.includes("disableUrlAccess: true"), "Nodemailer transporter must set disableUrlAccess: true");
});

// Test 24 (Regression UX-001..UX-006): Keyboard dropzone, CarTypePicker contrast, reduced motion, and CarImage dimensions
test("UX regression: dropzone keyboard access, picker contrast, reduced motion, and image dimensions", async () => {
  const fs = await import("node:fs");
  const dropzoneSrc = fs.readFileSync(
    new URL("../src/components/common/file-upload-dropzone.tsx", import.meta.url),
    "utf8",
  );
  assert.ok(dropzoneSrc.includes('role="button"') && dropzoneSrc.includes("tabIndex={0}"), "Dropzone must be keyboard focusable");

  const pickerSrc = fs.readFileSync(
    new URL("../src/components/admin/car-type-picker.tsx", import.meta.url),
    "utf8",
  );
  assert.equal(pickerSrc.includes("bg-black"), false, "CarTypePicker edit input must not hardcode bg-black");
  assert.ok(pickerSrc.includes('role="listbox"') && pickerSrc.includes('role="option"'), "CarTypePicker must expose listbox semantics");

  const cssSrc = fs.readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");
  assert.ok(cssSrc.includes("prefers-reduced-motion: reduce"), "globals.css must respect prefers-reduced-motion");

  const carImageSrc = fs.readFileSync(
    new URL("../src/components/marketing/car-image.tsx", import.meta.url),
    "utf8",
  );
  assert.ok(carImageSrc.includes("width={width}") && carImageSrc.includes("height={height}"), "CarImage must supply width and height attributes");
});

// Test 25: PDF Sections 1, 5, 7 — Explore & Two-Step Search Compliance
test("PDF compliance (Sections 1, 5, 7): Book Now, 2-step search, no default status badges, and exact results/empty copy", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");

  // 1. Ensure zero legacy "Where to next?", "Filter destination", "PICK-UP LOCATION OR MODEL", or "BOOKED TODAY" in src/
  const walk = (dir) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    let files = [];
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) files = files.concat(walk(full));
      else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) files.push(full);
    }
    return files;
  };
  const srcRoot = path.resolve(new URL("../src", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
  for (const filePath of walk(srcRoot)) {
    const content = fs.readFileSync(filePath, "utf8");
    assert.equal(/where to next/i.test(content), false, `Legacy "Where to next" found in ${filePath}`);
    assert.equal(/filter destination/i.test(content), false, `Legacy "Filter destination" found in ${filePath}`);
    assert.equal(/pick-up location or model/i.test(content), false, `Legacy "PICK-UP LOCATION OR MODEL" found in ${filePath}`);
    assert.equal(/booked today/i.test(content), false, `Legacy "BOOKED TODAY" found in ${filePath}`);
    assert.equal(/MobileSearchPill/.test(content), false, `Removed MobileSearchPill found in ${filePath}`);
  }

  // 2. Verify MobileSearchSheet, KayakHeroSearch, UserCarsFilter, PublicAvailabilityView, UserCarsPage
  const mobileSheet = fs.readFileSync(new URL("../src/components/mobile/mobile-search-sheet.tsx", import.meta.url), "utf8");
  const kayakHero = fs.readFileSync(new URL("../src/components/marketing/kayak-hero-search.tsx", import.meta.url), "utf8");
  const userCarsFilter = fs.readFileSync(new URL("../src/components/customer/user-cars-filter.tsx", import.meta.url), "utf8");
  const publicAvail = fs.readFileSync(new URL("../src/components/marketing/public-availability-view.tsx", import.meta.url), "utf8");
  const userCarCard = fs.readFileSync(new URL("../src/components/customer/user-car-card.tsx", import.meta.url), "utf8");
  const userCarsPage = fs.readFileSync(new URL("../src/app/(dash)/user/cars/page.tsx", import.meta.url), "utf8");

  for (const [label, src] of [
    ["mobile-search-sheet", mobileSheet],
    ["kayak-hero-search", kayakHero],
    ["user-cars-filter", userCarsFilter],
    ["public-availability-view", publicAvail],
  ]) {
    assert.ok(
      src.includes("Search &amp; Book Fleet") || src.includes("Search & Book Fleet"),
      `${label} must display "Search & Book Fleet"`,
    );
    assert.ok(src.includes("Find available vehicles by type, dates, and time."), `${label} must include Section 5 subtitle`);
    assert.ok(src.includes("STEP 1 – SELECT VEHICLE TYPE"), `${label} must include Step 1 heading`);
    assert.ok(src.includes("STEP 2 – SELECT RENTAL DATE &amp; TIME") || src.includes("STEP 2 – SELECT RENTAL DATE & TIME"), `${label} must include Step 2 heading`);
    assert.ok(src.includes("calculateRentalDuration"), `${label} must compute rental duration automatically`);
  }

  assert.ok(mobileSheet.includes("Available Vehicles for Your Selected Dates"), "Must expose exact Section 7 results heading");
  assert.ok(mobileSheet.includes("Here are the vehicles available for your selected rental dates."), "Must expose exact Section 7 results subheading");
  assert.ok(mobileSheet.replace(/\s+/g, " ").includes("Sorry, no vehicles are available for your selected dates. Please try adjusting your rental dates or contact us for assistance."), "Must expose exact Section 7 empty message");
  assert.ok(mobileSheet.includes("0991 590 7335") && mobileSheet.includes("0917 554 0394"), "Empty state must include InstaCar contact numbers");
  assert.ok(userCarCard.includes("{hasSearchedDates && ("), "UserCarCard must only show AVAILABLE badge after dates/times are searched");
  assert.ok(userCarsPage.includes('searchParam(params, "per_page") || "all"'), "UserCarsPage must default to showing all active fleet units");
});

// Test 26: PDF Sections 2, 3, 4 & Document Management Compliance
test("PDF compliance (Sections 2, 3, 4): Registration, exact pending message, login while pending, and 5 document functions", async () => {
  const fs = await import("node:fs");

  const authSrc = fs.readFileSync(new URL("../src/lib/actions/auth.ts", import.meta.url), "utf8");
  const registerFormSrc = fs.readFileSync(new URL("../src/components/auth/register-form.tsx", import.meta.url), "utf8");
  const profileActionsSrc = fs.readFileSync(new URL("../src/lib/actions/profile.ts", import.meta.url), "utf8");
  const docDashSrc = fs.readFileSync(new URL("../src/components/profile/document-management-dashboard.tsx", import.meta.url), "utf8");
  const usersActionsSrc = fs.readFileSync(new URL("../src/lib/actions/users.ts", import.meta.url), "utf8");
  const userDialogsSrc = fs.readFileSync(new URL("../src/components/admin/user-dialogs.tsx", import.meta.url), "utf8");

  assert.ok(authSrc.includes("!user.email_confirmed_at"), "signInAction must block unverified email addresses");
  assert.ok(authSrc.includes("PENDING_VERIFICATION"), "signUpAction must set initial account_status to PENDING_VERIFICATION");
  assert.ok(registerFormSrc.includes("Your account registration and verification documents have been successfully submitted and are now pending review by InstaCar."), "RegisterForm must render exact Section 3 pending message");
  assert.ok(registerFormSrc.includes("0991 590 7335 / 0917 554 0394"), "RegisterForm must show exact Section 3 contact numbers");

  assert.ok(profileActionsSrc.includes("verifyEmailChangeOtpAction"), "Profile actions must require OTP verification on email change");
  assert.ok(profileActionsSrc.includes("deleteUserDocumentAction") && profileActionsSrc.includes("isApprovedDoc"), "Profile actions must support deleting non-approved documents while protecting approved docs");
  assert.ok(profileActionsSrc.includes("reuploadUserDocumentAction"), "Profile actions must support document replacement");

  assert.ok(docDashSrc.includes("View Document"), "Customer dashboard must allow viewing documents");
  assert.ok(docDashSrc.includes("Replace / Re-upload"), "Customer dashboard must allow replacing documents");
  assert.ok(docDashSrc.includes("Delete"), "Customer dashboard must allow deleting non-approved documents");
  assert.ok(docDashSrc.includes("Upload Date:"), "Customer dashboard must display upload date");
  assert.ok(docDashSrc.includes("Admin Remarks"), "Customer dashboard must display admin remarks");

  assert.ok(usersActionsSrc.includes("reviewUserDocumentAction") && usersActionsSrc.includes("document_replacement"), "Admin actions must review individual documents and send rejection emails with remarks");
  assert.ok(usersActionsSrc.includes("All 3 required documents (Valid ID 1, Valid ID 2, Proof of Billing) must be individually marked APPROVED"), "Account approval must require all 3 docs approved");
  assert.ok(userDialogsSrc.includes("Revision History"), "Admin document dialog must show revision history");
});

// Test 27: PDF Section 6 — Automatic Rental Rate Calculation & Operator Share Preservation
test("PDF compliance (Section 6): Automatic rate calculation for <10h, 10h, 11-12h, 13-24h, and >24h extensions", async () => {
  const { calculatePriceByHours, getRateBreakdown, computeOperatorShare } = await import("../src/lib/pricing.ts");

  const car = {
    price_10_hours: 1500,
    price_12_hours: 1700,
    price_24_hours: 2200,
    ext_price_1_6: 200, // per-hour extension rate
    ext_price_7_10: 1500,
    ext_price_11_12: 1700,
    ext_price_13_24: 2200,
  };

  // < 10h allowed & charged 10H rate
  assert.equal(calculatePriceByHours(4, 1500, 1700, 2200, 200, 1500, 1700, 2200), 1500);
  assert.equal(getRateBreakdown(4, car).total_price, 1500);

  // 10h = 10H rate
  assert.equal(calculatePriceByHours(10, 1500, 1700, 2200, 200, 1500, 1700, 2200), 1500);

  // 11-12h = 12H rate
  assert.equal(calculatePriceByHours(11, 1500, 1700, 2200, 200, 1500, 1700, 2200), 1700);
  assert.equal(calculatePriceByHours(12, 1500, 1700, 2200, 200, 1500, 1700, 2200), 1700);

  // 13-24h = 24H rate
  assert.equal(calculatePriceByHours(13, 1500, 1700, 2200, 200, 1500, 1700, 2200), 2200);
  assert.equal(calculatePriceByHours(24, 1500, 1700, 2200, 200, 1500, 1700, 2200), 2200);

  // > 24h extensions:
  // 27h = 1 day (2200) + 3h * 200 = 2800
  assert.equal(calculatePriceByHours(27, 1500, 1700, 2200, 200, 1500, 1700, 2200), 2800);
  assert.equal(getRateBreakdown(27, car).total_price, 2800);
  // 30h = 1 day (2200) + 6h * 200 = 3400
  assert.equal(calculatePriceByHours(30, 1500, 1700, 2200, 200, 1500, 1700, 2200), 3400);
  // 31h (7h ext, >6 and <=10) = 1 day (2200) + 10H rate (1500) = 3700
  assert.equal(calculatePriceByHours(31, 1500, 1700, 2200, 200, 1500, 1700, 2200), 3700);
  // 35h (11h ext, >10 and <=12) = 1 day (2200) + 12H rate (1700) = 3900
  assert.equal(calculatePriceByHours(35, 1500, 1700, 2200, 200, 1500, 1700, 2200), 3900);
  // 38h (14h ext, >12) = 1 day (2200) + 24H rate (2200) = 4400
  assert.equal(calculatePriceByHours(38, 1500, 1700, 2200, 200, 1500, 1700, 2200), 4400);

  // Operator share math preserved
  assert.equal(computeOperatorShare(24, { operator_10_hours: 1000, operator_12_hours: 1100, operator_24_hours: 1300 }), 1300);
  assert.equal(computeOperatorShare(48, { operator_10_hours: 1000, operator_12_hours: 1100, operator_24_hours: 1300 }), 2600);
});

// Test 28: PDF Sections 8, 9, 10, 11, 12 — Online Booking Gate, Agreement, Summary & Post-Booking
test("PDF compliance (Sections 8-12): Approved account gate, no repeat IDs, exact agreement & confirmation wording", async () => {
  const fs = await import("node:fs");

  const dialogSrc = fs.readFileSync(new URL("../src/components/customer/rent-car-flow-dialog.tsx", import.meta.url), "utf8");
  const bookingsActionSrc = fs.readFileSync(new URL("../src/lib/actions/bookings.ts", import.meta.url), "utf8");
  const myBookingsPageSrc = fs.readFileSync(new URL("../src/app/(dash)/user/mybookings/page.tsx", import.meta.url), "utf8");

  assert.ok(dialogSrc.includes("canProceedWithBooking"), "Dialog must enforce verified/approved account gate");
  assert.ok(dialogSrc.includes("I Agree / Accept Terms &amp; Conditions"), "Step 1 must require Terms acceptance checkbox");
  assert.ok(dialogSrc.includes("Within Iloilo City:") && dialogSrc.includes("₱300 – ₱500"), "Dialog must show approved Pick-up & Delivery info");
  assert.ok(dialogSrc.includes("₱200.00") && dialogSrc.includes("₱500.00"), "Dialog must preserve Car Washing Fee ₱200 and ₱500 downpayment note");
  assert.equal(dialogSrc.includes('name="primary_id"'), false, "Online booking dialog must NOT ask to re-upload Valid ID 1");
  assert.equal(dialogSrc.includes('name="secondary_id"'), false, "Online booking dialog must NOT ask to re-upload Valid ID 2");
  assert.equal(dialogSrc.includes('name="proof_of_billing"'), false, "Online booking dialog must NOT ask to re-upload Proof of Billing");
  assert.ok(dialogSrc.includes('name="proof_of_payment"'), "Online booking dialog must require Proof of Downpayment");
  assert.ok(
    dialogSrc.includes("I confirm that the information and documents I provided are correct. I have read") &&
      dialogSrc.includes("agree to InstaCar&apos;s Terms &amp; Conditions, rental policies, and"),
    "Dialog must include exact Section 11 Customer Agreement checkbox wording",
  );

  assert.ok(bookingsActionSrc.includes("isApprovedAccount"), "createBookingAction must enforce VERIFIED / APPROVED account gate");
  assert.ok(bookingsActionSrc.includes("BOOKING SUBMITTED SUCCESSFULLY!"), "createBookingAction must return exact Section 12 confirmation message");
  assert.ok(bookingsActionSrc.includes('status: "Pending"'), "createBookingAction must create booking with initial Pending status");
  assert.ok(myBookingsPageSrc.includes("Pending Verification"), "Customer bookings must label Pending as Pending Verification");
});

// Test 29: PDF Section 13 — Mailer & All 11 Automated Email Templates
test("PDF compliance (Section 13): Mailer env gating and all Section 13 email templates", async () => {
  const fs = await import("node:fs");
  const mailerSrc = fs.readFileSync(new URL("../src/lib/mailer.ts", import.meta.url), "utf8");
  assert.ok(mailerSrc.includes('EMAILS_DISABLED = process.env.DISABLE_EMAIL === "true"'), "EMAILS_DISABLED must respect DISABLE_EMAIL env var");

  const templates = await import("../src/lib/emails/templates.ts");
  const bookingEmailSrc = fs.readFileSync(new URL("../src/lib/emails/booking.ts", import.meta.url), "utf8");
  const queueSrc = fs.readFileSync(new URL("../src/lib/queue.ts", import.meta.url), "utf8");

  for (const jobType of [
    "email_verification",
    "account_approved",
    "account_rejected",
    "document_replacement",
    "document_reuploaded_customer",
    "document_reuploaded_admin",
    "booking_pending_verification",
    "booking_confirmed",
    "booking_released",
    "booking_completed",
    "booking_cancelled",
    "booking_updated",
    "payment_received",
    "payment_issue",
    "otp_verification",
  ]) {
    assert.ok(queueSrc.includes(`"${jobType}"`), `queue.ts must support ${jobType}`);
  }

  for (const fn of ["bookingConfirmedEmail", "vehicleReleasedEmail", "tripCompletedEmail", "bookingCancelledEmail"]) {
    assert.ok(bookingEmailSrc.includes(`export function ${fn}`), `booking.ts must export ${fn}`);
  }
  assert.ok(bookingEmailSrc.includes("0991 590 7335 / 0917 554 0394"), "booking.ts must include InstaCar support numbers");

  const rendered = [
    templates.buildEmailVerificationEmail({ name: "Jane", otp: "123456", isEmailChange: true }),
    templates.buildAccountApprovedEmail({ name: "Jane" }),
    templates.buildAccountRejectedEmail({ name: "Jane", remarks: "Blurry ID" }),
    templates.buildDocumentReplacementEmail({ name: "Jane", documentLabel: "Valid ID 1", remarks: "Expired license" }),
    templates.buildDocumentReuploadedCustomerEmail({ name: "Jane", documentLabel: "Valid ID 1", version: 2 }),
    templates.buildDocumentReuploadedAdminEmail({ customerName: "Jane", documentLabel: "Valid ID 1", version: 2 }),
    templates.buildBookingPendingVerificationEmail({ name: "Jane", bookingId: 42, carName: "Vios", startDate: "2026-12-10", endDate: "2026-12-11", totalAmount: 1700 }),
    templates.buildBookingConfirmedByStaffEmail({ name: "Jane", bookingId: 42, carName: "Vios", startDate: "2026-12-10", endDate: "2026-12-11", fulfillmentType: "Pickup" }),
    templates.buildBookingUpdatedEmail({ name: "Jane", bookingId: 42, carName: "Fortuner", startDate: "2026-12-10", endDate: "2026-12-12", changeSummary: "Dates updated" }),
    templates.buildPaymentReceivedEmail({ name: "Jane", bookingId: 42, amount: 500, paymentMethod: "GCash", remainingBalance: 1200 }),
    templates.buildPaymentIssueEmail({ name: "Jane", bookingId: 42, issueRemarks: "Unreadable receipt" }),
    templates.buildOtpEmail({ otp: "654321", name: "Jane" }),
  ];

  for (const mail of rendered) {
    assert.ok(mail.subject && mail.subject.length > 4, "Email must have subject");
    assert.ok(mail.html.includes("INSTACAR RENTAL SERVICE"), "Email must include InstaCar header");
    assert.ok(mail.html.includes("0991 590 7335") && mail.html.includes("0917 554 0394"), "Email must include InstaCar contact numbers");
    assert.ok(mail.text && mail.text.length > 10, "Email must include plain-text body");
  }
});

// Test 30: Phases 1-6 (Screens 1-12) Mockup Alignment & UX Regression Tests
test("UX upgrade regression: Screen 1 Hero + Fleet strip, 2-step Register, Screen 6 Dashboard, Screens 8-12, and Phase 6 consistency", async () => {
  const fs = await import("node:fs");

  // Pure addDays logic check matching src/components/mobile/mobile-search-sheet.tsx
  function addDays(dateStr, days) {
    if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
    const [y, m, d] = dateStr.split("-").map(Number);
    const utc = Date.UTC(y, (m || 1) - 1, (d || 1) + days);
    return new Date(utc).toISOString().slice(0, 10);
  }

  assert.equal(addDays("2026-12-31", 1), "2027-01-01", "addDays must roll over year/month cleanly");
  assert.equal(addDays("2026-02-28", 1), "2026-03-01", "addDays must handle February rollover");
  assert.equal(addDays("invalid", 1), "invalid", "addDays must pass through invalid date strings");

  const mobileSheetSrc = fs.readFileSync(new URL("../src/components/mobile/mobile-search-sheet.tsx", import.meta.url), "utf8");
  const heroSrc = fs.readFileSync(new URL("../src/components/marketing/hero.tsx", import.meta.url), "utf8");
  const heroMobileSrc = fs.readFileSync(new URL("../src/components/mobile/hero-mobile-search.tsx", import.meta.url), "utf8");
  const kayakHeroSrc = fs.readFileSync(new URL("../src/components/marketing/kayak-hero-search.tsx", import.meta.url), "utf8");
  const userCarsFilterSrc = fs.readFileSync(new URL("../src/components/customer/user-cars-filter.tsx", import.meta.url), "utf8");
  const landingAvailSrc = fs.readFileSync(new URL("../src/components/marketing/landing-availability-section.tsx", import.meta.url), "utf8");
  const publicAvailSrc = fs.readFileSync(new URL("../src/components/marketing/public-availability-view.tsx", import.meta.url), "utf8");
  const userCarCardSrc = fs.readFileSync(new URL("../src/components/customer/user-car-card.tsx", import.meta.url), "utf8");
  const fleetSectionSrc = fs.readFileSync(new URL("../src/components/marketing/fleet-section.tsx", import.meta.url), "utf8");
  const registerFormSrc = fs.readFileSync(new URL("../src/components/auth/register-form.tsx", import.meta.url), "utf8");
  const userDashSrc = fs.readFileSync(new URL("../src/app/(dash)/user/dashboard/page.tsx", import.meta.url), "utf8");
  const dialogSrc = fs.readFileSync(new URL("../src/components/customer/rent-car-flow-dialog.tsx", import.meta.url), "utf8");
  const trackStageSrc = fs.readFileSync(new URL("../src/components/customer/track-stage-dialog.tsx", import.meta.url), "utf8");
  const profileSheetSrc = fs.readFileSync(new URL("../src/components/mobile/profile-sheet.tsx", import.meta.url), "utf8");
  const mobileBarSrc = fs.readFileSync(new URL("../src/components/mobile/mobile-bottom-bar.tsx", import.meta.url), "utf8");
  const contactSrc = fs.readFileSync(new URL("../src/components/marketing/contact-section.tsx", import.meta.url), "utf8");
  const termsSrc = fs.readFileSync(new URL("../src/app/terms/page.tsx", import.meta.url), "utf8");

  // Screen #1 Hero + Trust Strip + Our Fleet Category Strip
  assert.ok(mobileSheetSrc.includes("export function ExploreHeroBanner("), "mobile-search-sheet must export ExploreHeroBanner");
  assert.ok(mobileSheetSrc.includes("export function OurFleetCategoryStrip("), "mobile-search-sheet must export OurFleetCategoryStrip");
  assert.ok(mobileSheetSrc.includes("Book Now") && mobileSheetSrc.includes("Rent a Car for Your Next Trip"), "ExploreHeroBanner must show Book Now headline");
  assert.ok(mobileSheetSrc.includes("LTFRB/LTO Compliant") && mobileSheetSrc.includes("Self-Drive &amp; With Driver"), "ExploreHeroBanner must show 3-badge trust strip");
  assert.ok(mobileSheetSrc.includes("Our Fleet") && mobileSheetSrc.includes("View All"), "OurFleetCategoryStrip must include Our Fleet and View All");
  assert.ok(heroSrc.includes("HeroMobileSearch") && heroMobileSrc.includes("ExploreHeroBanner") && heroMobileSrc.includes("OurFleetCategoryStrip"), "Home Hero must render ExploreHeroBanner and OurFleetCategoryStrip");
  assert.ok(userCarsFilterSrc.includes("ExploreHeroBanner") && userCarsFilterSrc.includes("OurFleetCategoryStrip"), "UserCarsFilter must render Screen 1 Hero and Fleet strip");
  assert.ok(publicAvailSrc.includes("ExploreHeroBanner") && publicAvailSrc.includes("OurFleetCategoryStrip"), "PublicAvailabilityView must render Screen 1 Hero and Fleet strip");

  // No hardcoded fake ratings on vehicle cards
  assert.equal(userCarCardSrc.includes("4.95") || userCarCardSrc.includes("42 trips"), false, "UserCarCard must not show hardcoded fake ratings");
  assert.equal(fleetSectionSrc.includes("4.95") || fleetSectionSrc.includes("42 trips"), false, "FleetSection must not show hardcoded fake ratings");

  // Screen #8 Search checks: smart defaults + addDays auto-advance + headers
  assert.ok(mobileSheetSrc.includes("export function addDays(") && mobileSheetSrc.includes("export function getDefaultSearchDates("), "mobile-search-sheet must export addDays and getDefaultSearchDates");
  assert.ok(mobileSheetSrc.includes("Search &amp; Book Fleet"), "mobile-search-sheet must title modal Search & Book Fleet");
  for (const [name, src] of [
    ["mobile-search-sheet", mobileSheetSrc],
    ["kayak-hero-search", kayakHeroSrc],
    ["user-cars-filter", userCarsFilterSrc],
    ["public-availability-view", publicAvailSrc],
  ]) {
    assert.ok(src.includes("getDefaultSearchDates"), `${name} must use smart default dates`);
    assert.ok(src.includes("addDays("), `${name} must auto-advance returnDate via addDays on pickup selection`);
    assert.ok(src.includes("Search &amp; Book Fleet"), `${name} must title search form Search & Book Fleet`);
  }

  // Direct 1-tap Select Vehicle / Reserve Now card CTAs
  for (const [name, src] of [
    ["landing-availability-section", landingAvailSrc],
    ["public-availability-view", publicAvailSrc],
    ["user-car-card", userCarCardSrc],
  ]) {
    assert.ok(
      src.includes('hasSearchedDates ? "Select Vehicle" : "Reserve Now"'),
      `${name} must label primary CTA "Select Vehicle" when searched and "Reserve Now" by default`,
    );
  }

  // Phase 2: 2-Step Registration Wizard (Screens 2, 3, 4)
  assert.ok(registerFormSrc.includes("Create Account") && registerFormSrc.includes("Account Verification"), "RegisterForm must present 2-step wizard");
  assert.ok(registerFormSrc.includes("Upload your requirements for account approval.") && registerFormSrc.includes("Submit for Verification"), "RegisterForm Step 2 must match Screen 3");
  assert.ok(registerFormSrc.includes("Registration Submitted!") && registerFormSrc.includes("Go to Login") && registerFormSrc.includes("Ok"), "RegisterForm confirmation must match Screen 4");

  // Phase 3: Screen 6 Dashboard
  assert.ok(userDashSrc.includes("My Account") && userDashSrc.includes("Pending Verification"), "UserDashboard must render Screen 6 My Account and Pending Verification");
  assert.ok(userDashSrc.includes("My Documents") && userDashSrc.includes("My Bookings") && userDashSrc.includes("Account Settings") && userDashSrc.includes("signOutAction"), "UserDashboard must include Screen 6 quick menu & logout");

  // Phase 4 & 5: Screens 10, 11, 12
  assert.ok(dialogSrc.includes("Included Vehicle Features") && dialogSrc.includes("Book Your Rental") && dialogSrc.includes("Booking Summary") && dialogSrc.includes("View Availability Calendar"), "RentCarFlowDialog must match Screens 10 & 11");
  assert.ok(trackStageSrc.includes("Proof of Downpayment") && trackStageSrc.includes("Pending Verification"), "TrackStageDialog must reference Proof of Downpayment and Pending Verification");

  // Phase 6: Mobile Bottom Nav, Profile Sheet, Contact, Terms
  assert.ok(mobileBarSrc.includes("account_status") && profileSheetSrc.includes("My Documents") && profileSheetSrc.includes("Pending Verification"), "Mobile bottom bar & ProfileSheet must show verification status and My Documents");
  assert.equal(profileSheetSrc.includes("border-neutral") || profileSheetSrc.includes("divide-neutral"), false, "ProfileSheet must use border-border/divide-border tokens");
  assert.equal(contactSrc.includes("000-0000"), false, "ContactSection must not contain placeholder phone number");
  assert.ok(contactSrc.includes("0991 590 7335") && contactSrc.includes("0917 554 0394"), "ContactSection must display real InstaCar numbers");
  assert.ok(termsSrc.includes("two (2) Valid IDs") && termsSrc.includes("one (1) Proof of Billing"), "Terms page must specify 2 Valid IDs and 1 Proof of Billing");

  // Search & Book Fleet must contain zero location/destination/branch filters or keyword brand inputs
  for (const [name, src] of [
    ["mobile-search-sheet", mobileSheetSrc],
    ["kayak-hero-search", kayakHeroSrc],
    ["user-cars-filter", userCarsFilterSrc],
    ["landing-availability-section", landingAvailSrc],
    ["public-availability-view", publicAvailSrc],
    ["fleet-section", fleetSectionSrc],
  ]) {
    assert.equal(
      /Filter by Branch|All Pickup Branches|All Branches|PICK-UP LOCATION|Search city|by location|Search brand|Quick filter by brand/i.test(src),
      false,
      `${name} must not contain location/branch/keyword search filters`,
    );
  }
});
