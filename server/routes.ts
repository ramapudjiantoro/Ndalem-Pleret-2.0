import type { Express } from "express";
import type { Server } from "http";
import { storage } from "./storage";
import { insertBookingSchema, insertInquirySchema } from "@shared/schema";
import { bookedPricePerNight, computePricing } from "@shared/pricing";
import { sendBookingReceived, sendBookingConfirmation, verifyEmailConfig } from "./email";
import { createBookingCalendarEvents, deleteBookingCalendarEvents } from "./calendar";
import { sendPushToAll, initPush, isPushReady, getPublicKey } from "./push";
import { z } from "zod";

// ─── Simple admin auth middleware ─────────────────────────────────────────────
const ADMIN_PASSWORD_ENV = process.env.ADMIN_PASSWORD || "ndalem2025";

async function adminAuth(req: any, res: any, next: any) {
  const token = req.headers["x-admin-token"] as string | undefined;
  if (!token) return res.status(401).json({ message: "Unauthorized" });
  try {
    const activePassword = await storage.getAdminPassword();
    if (token !== activePassword) return res.status(401).json({ message: "Unauthorized" });
    next();
  } catch {
    res.status(500).json({ message: "Auth error" });
  }
}

// ─── Night calculation helper ─────────────────────────────────────────────────
function calcNights(checkIn: string, checkOut: string): number {
  const d1 = new Date(checkIn);
  const d2 = new Date(checkOut);
  return Math.round((d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24));
}

export async function registerRoutes(httpServer: Server, app: Express): Promise<Server> {

  // Seed default units on startup
  await storage.seedUnitsIfEmpty();

  // Init Web Push dengan VAPID keys dari DB (jika sudah di-setup).
  // Di-await: di serverless (Netlify) request pertama tidak boleh jalan sebelum key siap.
  try {
    const keys = await storage.getVapidKeys();
    if (keys) initPush(keys);
    else console.log("ℹ️  VAPID keys not set — configure via Admin Dashboard → Settings");
  } catch { /* push opsional — abaikan */ }

  // ── Public: Inquiries ──────────────────────────────────────────────────────
  app.post("/api/inquiries", async (req, res) => {
    try {
      const input = insertInquirySchema.parse(req.body);
      const inquiry = await storage.createInquiry(input);
      res.status(201).json(inquiry);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message, field: err.errors[0].path.join(".") });
      }
      throw err;
    }
  });

  // ── Public: Units ──────────────────────────────────────────────────────────
  app.get("/api/units", async (_req, res) => {
    const [unitList, leases] = await Promise.all([storage.listUnits(), storage.getActiveLeases()]);
    // Hanya tanggal akhirnya yang publik; alasan blokir tetap internal.
    res.json(unitList.map((u) => ({ ...u, leasedUntil: leases.get(u.id) ?? null })));
  });

  // ── Admin: Update unit price ───────────────────────────────────────────────
  app.patch("/api/admin/units/:id", adminAuth, async (req, res) => {
    const id = Number(req.params.id);
    const { pricePerNight } = req.body as { pricePerNight?: unknown };
    const price = Number(pricePerNight);
    if (!Number.isInteger(price) || price <= 0) {
      return res.status(400).json({ message: "Harga harus berupa angka bulat positif" });
    }
    const unit = await storage.updateUnitPrice(id, price);
    if (!unit) return res.status(404).json({ message: "Unit tidak ditemukan" });
    res.json(unit);
  });

  // ── Public: Availability ───────────────────────────────────────────────────
  app.get("/api/availability", async (req, res) => {
    try {
      const { unitId, start, end } = req.query as Record<string, string>;
      if (!unitId || !start || !end) {
        return res.status(400).json({ message: "unitId, start, and end are required" });
      }

      const uid = parseInt(unitId, 10);
      const booked = await storage.getBookedDates(uid, start, end);
      const blocked = await storage.getBlockedDates(uid);
      const blockedDateStrings = blocked.map((b) => b.date);

      const unavailable = Array.from(new Set([...booked, ...blockedDateStrings]));
      res.json({ unitId: uid, unavailableDates: unavailable });
    } catch (err) {
      throw err;
    }
  });

  // ── Public: Create Booking ─────────────────────────────────────────────────
  app.post("/api/bookings", async (req, res) => {
    try {
      const input = insertBookingSchema.parse(req.body);
      const { unitId, checkIn, checkOut, guestCount, guestName, guestPhone, guestEmail, notes } = input;

      // Validate unit exists
      const unit = await storage.getUnit(unitId);
      if (!unit) {
        return res.status(404).json({ message: "Unit tidak ditemukan" });
      }

      // Validate dates
      const nights = calcNights(checkIn, checkOut);
      if (nights < 1) {
        return res.status(400).json({ message: "Tanggal check-out harus setelah check-in" });
      }

      // Check availability
      const available = await storage.isDateRangeAvailable(unitId, checkIn, checkOut);
      if (!available) {
        return res.status(409).json({ message: "Maaf, tanggal yang Anda pilih sudah dipesan. Silakan pilih tanggal lain." });
      }

      // Calculate total — DISKON diterapkan di sini (satu sumber: shared/pricing).
      // totalPrice disimpan = harga kamar SETELAH diskon, TANPA deposit.
      const pricing = computePricing(unit.pricePerNight, nights);
      const totalPrice = pricing.stayTotal;

      // Create booking
      const booking = await storage.createBooking({
        unitId,
        guestName,
        guestPhone,
        guestEmail,
        checkIn,
        checkOut,
        nights,
        totalPrice,
        guestCount: guestCount ?? 1,
        notes,
      });

      // Email + push dijalankan paralel dan DITUNGGU sebelum membalas: di serverless
      // (Netlify) fungsi dimatikan begitu respons terkirim, jadi kerja sesudahnya hilang.
      // Kegagalan email/push tidak boleh menggagalkan booking yang sudah tersimpan.
      await Promise.allSettled([
        // Email 1: notif "pesanan diterima + instruksi bayar" — BUKAN konfirmasi final
        sendBookingReceived({
          guestEmail: booking.guestEmail,
          bookingRef: booking.bookingRef,
          guestName: booking.guestName,
          unitName: unit.name,
          checkIn: booking.checkIn,
          checkOut: booking.checkOut,
          nights: booking.nights,
          totalPrice: booking.totalPrice,
          pricePerNight: unit.pricePerNight,
          guestCount: booking.guestCount,
        }).catch((err) => console.error("❌ Receipt email failed:", err?.message ?? err)),

        // Web Push: kirim notifikasi ke semua browser admin yang sudah subscribe
        storage.getPushSubscriptions().then(async (subs) => {
          if (subs.length === 0) return;
          const expired = await sendPushToAll(subs, {
            title: "🔔 Pesanan Baru!",
            body: `${booking.guestName} memesan ${unit.name} · ${booking.checkIn} → ${booking.checkOut} · ${booking.nights} malam`,
            tag: booking.bookingRef,
            requireInteraction: true,
            url: "/admin",
          });
          // Hapus subscription yang sudah expired (user unsubscribed dari browser)
          if (expired.length > 0) await storage.deletePushSubscriptions(expired).catch(() => {});
        }).catch((err) => console.error("Push notification failed:", err)),
      ]);

      res.status(201).json(booking);

      // Calendar events dibuat nanti saat admin konfirmasi (status → confirmed)

    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message, field: err.errors[0].path.join(".") });
      }
      throw err;
    }
  });

  // ── Public: Get Booking by Ref ─────────────────────────────────────────────
  app.get("/api/bookings/:ref", async (req, res) => {
    const booking = await storage.getBookingByRef(req.params.ref);
    if (!booking) {
      return res.status(404).json({ message: "Booking tidak ditemukan" });
    }

    // Nama unit + tarif yang disepakati (untuk breakdown harga di OrderPage).
    // adminNotes = catatan internal admin — jangan ikut ke halaman publik.
    const unit = await storage.getUnit(booking.unitId);
    const { adminNotes: _internal, ...publicBooking } = booking;
    res.json({
      ...publicBooking,
      unitName: unit?.name ?? "Unknown Unit",
      pricePerNight: bookedPricePerNight(booking),
    });
  });

  // ── Admin: Test Email ──────────────────────────────────────────────────────
  app.post("/api/admin/test-email", adminAuth, async (req, res) => {
    const { to } = req.body as { to?: string };
    if (!to) return res.status(400).json({ message: "Field 'to' (email tujuan) diperlukan" });
    try {
      await verifyEmailConfig();
      await sendBookingReceived({
        guestEmail: to,
        bookingRef: "NP-TEST-0000",
        guestName: "Test Tamu",
        unitName: "Ndalem Belakang (TEST)",
        checkIn: new Date().toISOString().slice(0, 10),
        checkOut: new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 10),
        nights: 2,
        totalPrice: 1200000,
        guestCount: 4,
      });
      res.json({ ok: true, message: `Test email sent to ${to}` });
    } catch (err: any) {
      console.error("❌ Test email failed:", err?.message ?? err);
      res.status(500).json({ ok: false, message: err?.message ?? "Unknown error" });
    }
  });

  // ── Admin: Login ───────────────────────────────────────────────────────────
  app.post("/api/admin/login", async (req, res) => {
    const { password } = req.body as { password?: string };
    if (!password) return res.status(400).json({ message: "Password diperlukan" });
    const activePassword = await storage.getAdminPassword();
    if (password !== activePassword) {
      return res.status(401).json({ message: "Password salah" });
    }
    res.json({ token: activePassword });
  });

  // ── Admin: Reset Password (lupa password — pakai master key dari env) ──────
  app.post("/api/admin/reset-password", async (req, res) => {
    const { masterKey, newPassword } = req.body as { masterKey?: string; newPassword?: string };
    if (!masterKey || !newPassword) {
      return res.status(400).json({ message: "masterKey dan newPassword diperlukan" });
    }
    // Master key SELALU env var ADMIN_PASSWORD — tidak bisa diubah lewat DB
    if (masterKey !== ADMIN_PASSWORD_ENV) {
      return res.status(401).json({ message: "Master key salah" });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ message: "Password baru minimal 6 karakter" });
    }
    await storage.setAdminPassword(newPassword);
    res.json({ ok: true, token: newPassword });
  });

  // ── Admin: Change Password (sudah login, tahu password lama) ──────────────
  app.post("/api/admin/change-password", adminAuth, async (req, res) => {
    const { currentPassword, newPassword } = req.body as { currentPassword?: string; newPassword?: string };
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ message: "currentPassword dan newPassword diperlukan" });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ message: "Password baru minimal 6 karakter" });
    }
    const activePassword = await storage.getAdminPassword();
    if (currentPassword !== activePassword) {
      return res.status(401).json({ message: "Password saat ini salah" });
    }
    await storage.setAdminPassword(newPassword);
    res.json({ ok: true });
  });

  // ── Admin: List Bookings ───────────────────────────────────────────────────
  app.get("/api/admin/bookings", adminAuth, async (_req, res) => {
    const allBookings = await storage.listBookings();
    res.json(allBookings);
  });

  // ── Admin: Check Date Availability (for editing) ──────────────────────────
  app.get("/api/admin/bookings/:id/check-dates", adminAuth, async (req, res) => {
    const id = parseInt(req.params.id, 10);
    const { checkIn, checkOut } = req.query as { checkIn?: string; checkOut?: string };

    if (!checkIn || !checkOut) {
      return res.status(400).json({ message: "checkIn dan checkOut diperlukan" });
    }

    const nights = calcNights(checkIn, checkOut);
    if (nights < 1) {
      return res.status(400).json({ message: "checkOut harus setelah checkIn", available: false });
    }

    const booking = await storage.getBookingById(id);
    if (!booking) {
      return res.status(404).json({ message: "Booking tidak ditemukan" });
    }

    const available = await storage.isDateRangeAvailable(booking.unitId, checkIn, checkOut, id);
    res.json({ available, nights });
  });

  // ── Admin: Update Booking ──────────────────────────────────────────────────
  app.patch("/api/admin/bookings/:id", adminAuth, async (req, res) => {
    const id = parseInt(req.params.id, 10);
    const { status, paymentStatus, adminNotes, checkIn, checkOut } = req.body as {
      status?: string; paymentStatus?: string; adminNotes?: string;
      checkIn?: string; checkOut?: string;
    };

    let updated;
    if (status) {
      updated = await storage.updateBookingStatus(id, status);
    }
    if (paymentStatus) {
      updated = await storage.updatePaymentStatus(id, paymentStatus);
    }
    if (adminNotes !== undefined) {
      updated = await storage.updateAdminNotes(id, adminNotes);
    }
    if (checkIn && checkOut) {
      const nights = calcNights(checkIn, checkOut);
      if (nights < 1) {
        return res.status(400).json({ message: "checkOut harus setelah checkIn" });
      }
      const booking = await storage.getBookingById(id);
      if (!booking) {
        return res.status(404).json({ message: "Booking tidak ditemukan" });
      }
      // Validate availability (excluding this booking itself)
      const available = await storage.isDateRangeAvailable(booking.unitId, checkIn, checkOut, id);
      if (!available) {
        return res.status(409).json({ message: "Tanggal bentrok dengan booking atau pemblokiran lain" });
      }
      // Ubah tanggal tetap memakai tarif yang disepakati saat booking dibuat.
      const pricing = computePricing(bookedPricePerNight(booking), nights);
      updated = await storage.updateBookingDates(id, checkIn, checkOut, nights, pricing.stayTotal);
    }
    if (!updated) {
      return res.status(404).json({ message: "Booking tidak ditemukan" });
    }

    // Email 2 + Calendar: jalankan saat admin mengubah status → "confirmed".
    // Semua DITUNGGU sebelum membalas (lihat catatan serverless di POST /api/bookings).
    if (status === "confirmed") {
      const unit = await storage.getUnit(updated.unitId);

      await Promise.allSettled([
        // Kirim email konfirmasi ke tamu
        sendBookingConfirmation({
          guestEmail: updated.guestEmail,
          bookingRef: updated.bookingRef,
          guestName: updated.guestName,
          unitName: unit?.name ?? "Ndalem Pleret",
          checkIn: updated.checkIn,
          checkOut: updated.checkOut,
          nights: updated.nights,
          totalPrice: updated.totalPrice,
          pricePerNight: bookedPricePerNight(updated),
          guestCount: updated.guestCount,
        }).catch((err) => console.error("❌ Confirmation email failed:", err?.message ?? err)),

        // Buat 3 Google Calendar events (all-day stay + check-in + check-out)
        createBookingCalendarEvents({
          bookingRef: updated.bookingRef,
          guestName: updated.guestName,
          unitName: unit?.name ?? "Ndalem Pleret",
          checkIn: updated.checkIn,
          checkOut: updated.checkOut,
          nights: updated.nights,
          guestCount: updated.guestCount,
          guestPhone: updated.guestPhone,
        }).catch((err) => console.error("❌ Google Calendar failed:", err)),
      ]);
    }

    // Google Calendar: hapus semua event jika booking dibatalkan
    if (status === "cancelled") {
      await deleteBookingCalendarEvents(updated.bookingRef)
        .catch((err) => console.error("Calendar delete failed:", err));
    }

    res.json(updated);
  });

  // ── Admin: Delete Booking ─────────────────────────────────────────────────
  app.delete("/api/admin/bookings/:id", adminAuth, async (req, res) => {
    const id = parseInt(req.params.id, 10);
    const deleted = await storage.deleteBooking(id);
    if (!deleted) {
      return res.status(404).json({ message: "Booking tidak ditemukan" });
    }

    // Hapus Google Calendar events terkait booking ini (ditunggu — lihat catatan serverless)
    await deleteBookingCalendarEvents(deleted.bookingRef)
      .catch((err) => console.error("Calendar delete on booking-delete failed:", err));

    res.status(204).send();
  });

  // ── Admin: Blocked Dates ───────────────────────────────────────────────────
  app.get("/api/admin/blocked-dates", adminAuth, async (_req, res) => {
    const blocked = await storage.getBlockedDates();
    res.json(blocked);
  });

  app.post("/api/admin/blocked-dates", adminAuth, async (req, res) => {
    const { unitId, date, reason } = req.body as { unitId: number; date: string; reason?: string };
    if (!unitId || !date) {
      return res.status(400).json({ message: "unitId dan date diperlukan" });
    }
    const blocked = await storage.blockDate(unitId, date, reason);
    res.status(201).json(blocked);
  });

  // Rentang tanggal: blokir / kosongkan dari startDate s.d. endDate (keduanya inklusif).
  // unitIds boleh berisi 1, 2, atau keduanya.
  const rangeSchema = z.object({
    unitIds: z.array(z.number().int().positive()).min(1),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    reason: z.string().max(200).optional(),
  });
  const MAX_RANGE_DAYS = 366;

  function expandDateRange(start: string, end: string): string[] {
    const out: string[] = [];
    const d = new Date(start + "T12:00:00Z");
    while (d.toISOString().slice(0, 10) <= end && out.length <= MAX_RANGE_DAYS) {
      out.push(d.toISOString().slice(0, 10));
      d.setUTCDate(d.getUTCDate() + 1);
    }
    return out;
  }

  function parseRange(body: unknown) {
    const parsed = rangeSchema.safeParse(body);
    if (!parsed.success) return { error: "Data rentang tanggal tidak valid" } as const;
    const { startDate, endDate } = parsed.data;
    if (isNaN(Date.parse(startDate)) || isNaN(Date.parse(endDate))) return { error: "Tanggal tidak valid" } as const;
    if (endDate < startDate) return { error: "Tanggal akhir tidak boleh sebelum tanggal awal" } as const;
    const dates = expandDateRange(startDate, endDate);
    if (dates.length > MAX_RANGE_DAYS) return { error: `Rentang maksimal ${MAX_RANGE_DAYS} hari` } as const;
    return { data: parsed.data, dates } as const;
  }

  app.post("/api/admin/blocked-dates/range", adminAuth, async (req, res) => {
    const r = parseRange(req.body);
    if ("error" in r) return res.status(400).json({ message: r.error });
    const { unitIds, reason } = r.data;
    let created = 0;
    for (const uid of Array.from(new Set(unitIds))) {
      const rows = await storage.blockDates(uid, r.dates, reason?.trim() || undefined);
      created += rows.length;
    }
    const requested = r.dates.length * new Set(unitIds).size;
    res.status(201).json({ created, skipped: requested - created, days: r.dates.length });
  });

  app.post("/api/admin/blocked-dates/clear-range", adminAuth, async (req, res) => {
    const r = parseRange(req.body);
    if ("error" in r) return res.status(400).json({ message: r.error });
    const { unitIds, startDate, endDate } = r.data;
    let deleted = 0;
    for (const uid of Array.from(new Set(unitIds))) {
      deleted += await storage.deleteBlockedDatesInRange(uid, startDate, endDate);
    }
    res.json({ deleted });
  });

  app.delete("/api/admin/blocked-dates/:id", adminAuth, async (req, res) => {
    const id = parseInt(req.params.id, 10);
    await storage.deleteBlockedDate(id);
    res.status(204).send();
  });

  // ── Admin: Web Push ────────────────────────────────────────────────────────
  // Kirim VAPID public key ke frontend untuk subscribe
  app.get("/api/admin/vapid-public-key", adminAuth, (_req, res) => {
    res.json({ publicKey: getPublicKey(), ready: isPushReady() });
  });

  // Setup VAPID keys dari Admin Dashboard (simpan ke DB, langsung init)
  app.post("/api/admin/vapid-setup", adminAuth, async (req, res) => {
    const { publicKey, privateKey, email } = req.body as {
      publicKey?: string; privateKey?: string; email?: string;
    };
    if (!publicKey || !privateKey) {
      return res.status(400).json({ message: "publicKey dan privateKey diperlukan" });
    }
    const vapidEmail = email ?? "cs@ndalempleret.com";
    await storage.setVapidKeys(publicKey, privateKey, vapidEmail);
    initPush({ publicKey, privateKey, email: vapidEmail }); // aktifkan langsung tanpa restart
    res.json({ ok: true, message: "VAPID keys saved and push initialized" });
  });

  // Simpan push subscription baru dari browser admin
  app.post("/api/admin/push-subscribe", adminAuth, async (req, res) => {
    const { endpoint, keys } = req.body as {
      endpoint?: string;
      keys?: { p256dh?: string; auth?: string };
    };
    if (!endpoint || !keys?.p256dh || !keys?.auth) {
      return res.status(400).json({ message: "endpoint dan keys (p256dh, auth) diperlukan" });
    }
    await storage.savePushSubscription({ endpoint, p256dh: keys.p256dh, auth: keys.auth });
    res.json({ ok: true });
  });

  // Hapus push subscription (user mematikan notifikasi)
  app.delete("/api/admin/push-unsubscribe", adminAuth, async (req, res) => {
    const { endpoint } = req.body as { endpoint?: string };
    if (!endpoint) return res.status(400).json({ message: "endpoint diperlukan" });
    await storage.deletePushSubscription(endpoint);
    res.json({ ok: true });
  });

  return httpServer;
}
