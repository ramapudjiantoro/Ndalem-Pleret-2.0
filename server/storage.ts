import { bookedPricePerNight } from "@shared/pricing";
import { db as rawDb } from "./db";
import { eq, and, gt, gte, lt, lte, ne, inArray, sql } from "drizzle-orm";

// Guard: throw a friendly error if DATABASE_URL was never set
function requireDb() {
  if (!rawDb) {
    throw Object.assign(
      new Error("Database not configured. Add DATABASE_URL to your .env file."),
      { status: 503 }
    );
  }
  return rawDb;
}

const db = new Proxy({} as NonNullable<typeof rawDb>, {
  get(_target, prop) {
    const database = requireDb();
    return (database as any)[prop];
  },
});
import {
  inquiries, units, bookings, blockedDates, adminConfig, pushSubscriptions,
  type InsertInquiry, type Inquiry,
  type Unit,
  type Booking,
  type BlockedDate,
  type PushSubscription,
} from "@shared/schema";

// ─── HELPER: normalise a DB date value to "YYYY-MM-DD" string ─────────────────
// Drizzle with node-postgres may return `date` columns as a plain string
// OR as a JavaScript Date object (midnight UTC or midnight local, depending on
// driver version). This helper handles both cases safely.
function toDateStr(val: unknown): string {
  if (typeof val === "string") return val.slice(0, 10);
  if (val instanceof Date) {
    // Use UTC components to avoid timezone shift
    const y = val.getUTCFullYear();
    const m = String(val.getUTCMonth() + 1).padStart(2, "0");
    const d = String(val.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  return String(val).slice(0, 10);
}

function nextDay(ds: string): string {
  const d = new Date(ds + "T12:00:00Z"); // siang UTC: aman dari geseran zona waktu
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

// ─── HELPER: generate booking reference ──────────────────────────────────────
function generateBookingRef(): string {
  const date = new Date();
  const ymd = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}${String(date.getDate()).padStart(2, "0")}`;
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `NP-${ymd}-${rand}`;
}

// ─── INTERFACE ────────────────────────────────────────────────────────────────
export interface IStorage {
  // Inquiries
  createInquiry(inquiry: InsertInquiry): Promise<Inquiry>;

  // Units
  listUnits(): Promise<Unit[]>;
  getUnit(id: number): Promise<Unit | undefined>;
  seedUnitsIfEmpty(): Promise<void>;
  updateUnitPrice(id: number, pricePerNight: number): Promise<Unit | undefined>;
  /** unitId → tanggal terakhir sewa jangka panjang yang sedang berjalan */
  getActiveLeases(): Promise<Map<number, string>>;

  // Availability
  getBookedDates(unitId: number, start: string, end: string): Promise<string[]>;
  getBlockedDates(unitId?: number): Promise<BlockedDate[]>;
  isDateRangeAvailable(unitId: number, checkIn: string, checkOut: string, excludeBookingId?: number): Promise<boolean>;

  // Bookings
  createBooking(data: {
    unitId: number;
    guestName: string;
    guestPhone: string;
    guestEmail: string;
    checkIn: string;
    checkOut: string;
    nights: number;
    totalPrice: number;
    guestCount: number;
    notes?: string;
  }): Promise<Booking>;
  getBookingByRef(ref: string): Promise<Booking | undefined>;
  listBookings(): Promise<(Booking & { unitName: string })[]>;
  updateBookingStatus(id: number, status: string): Promise<Booking | undefined>;
  updatePaymentStatus(id: number, paymentStatus: string): Promise<Booking | undefined>;
  updateAdminNotes(id: number, adminNotes: string): Promise<Booking | undefined>;
  updateBookingDates(id: number, checkIn: string, checkOut: string, nights: number, totalPrice: number): Promise<Booking | undefined>;
  deleteBooking(id: number): Promise<{ bookingRef: string } | undefined>;

  // Helpers
  getBookingById(id: number): Promise<Booking | undefined>;

  // Admin password management
  getAdminPassword(): Promise<string>;
  setAdminPassword(newPassword: string): Promise<void>;

  // Blocked Dates
  blockDate(unitId: number, date: string, reason?: string): Promise<BlockedDate>;
  deleteBlockedDate(id: number): Promise<void>;
  /** Blokir banyak tanggal sekaligus; tanggal yang sudah diblokir dilewati. */
  blockDates(unitId: number, dates: string[], reason?: string): Promise<BlockedDate[]>;
  /** Hapus semua blokir manual unit ini di rentang [start, end] (inklusif). Mengembalikan jumlah yang dihapus. */
  deleteBlockedDatesInRange(unitId: number, start: string, end: string): Promise<number>;

  // Push Subscriptions
  savePushSubscription(data: { endpoint: string; p256dh: string; auth: string }): Promise<void>;
  getPushSubscriptions(): Promise<{ endpoint: string; keys: { p256dh: string; auth: string } }[]>;
  deletePushSubscription(endpoint: string): Promise<void>;
  deletePushSubscriptions(endpoints: string[]): Promise<void>;

  // VAPID keys (stored in adminConfig, managed from Admin Dashboard)
  getVapidKeys(): Promise<{ publicKey: string; privateKey: string; email: string } | null>;
  setVapidKeys(publicKey: string, privateKey: string, email: string): Promise<void>;
}

// ─── IMPLEMENTATION ───────────────────────────────────────────────────────────
export class DatabaseStorage implements IStorage {

  // ── Inquiries ──────────────────────────────────────────────────────────────
  async createInquiry(insertInquiry: InsertInquiry): Promise<Inquiry> {
    const [inquiry] = await db.insert(inquiries).values(insertInquiry).returning();
    return inquiry;
  }

  // ── Units ──────────────────────────────────────────────────────────────────
  async listUnits(): Promise<Unit[]> {
    // Urutan wajib tetap: beranda memasangkan foto & detail berdasarkan urutan unit.
    return db.select().from(units).where(eq(units.isActive, true)).orderBy(units.id);
  }

  // Sewa jangka panjang = blokir tanggal yang alasannya memuat kata "kontrak" (diisi di
  // admin → Kelola Tanggal; bebas: "udah di kontrak", "kontrakan p tio"; "kontraktor" tidak dihitung). Dihitung aktif hanya bila rentangnya memuat hari ini.
  async getActiveLeases(): Promise<Map<number, string>> {
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" }); // YYYY-MM-DD
    const rows = await db
      .select({ unitId: blockedDates.unitId, date: blockedDates.date })
      .from(blockedDates)
      .where(and(sql`${blockedDates.reason} ~* ${"kontrak(?!tor)"}`, gte(blockedDates.date, today)))
      .orderBy(blockedDates.date);

    const leases = new Map<number, string>();
    for (const row of rows) {
      const ds = toDateStr(row.date);
      const last = leases.get(row.unitId);
      // Lanjutkan hanya selama tanggalnya berurutan, dimulai dari hari ini.
      if (last === undefined ? ds === today : ds === nextDay(last)) leases.set(row.unitId, ds);
    }
    return leases;
  }

  async getUnit(id: number): Promise<Unit | undefined> {
    const [unit] = await db.select().from(units).where(eq(units.id, id));
    return unit;
  }

  async updateUnitPrice(id: number, pricePerNight: number): Promise<Unit | undefined> {
    const [unit] = await db
      .update(units)
      .set({ pricePerNight })
      .where(eq(units.id, id))
      .returning();
    return unit;
  }

  async seedUnitsIfEmpty(): Promise<void> {
    const existing = await db.select().from(units);

    if (existing.length === 0) {
      await db.insert(units).values([
        {
          name: "Ndalem Belakang",
          slug: "unit-a",
          description: "Rumah utuh dengan 2 kamar tidur, ruang keluarga luas, dapur lengkap, dan taman pribadi. Ideal untuk keluarga 4–6 orang.",
          pricePerNight: 600000,
          maxGuests: 6,
          bedrooms: 2,
          isActive: true,
        },
        {
          name: "Ndalem Tengah",
          slug: "unit-b",
          description: "Rumah kedua dengan nuansa yang hangat, 2 kamar tidur, area parkir luas, dan fasilitas modern yang lengkap.",
          pricePerNight: 600000,
          maxGuests: 6,
          bedrooms: 2,
          isActive: true,
        },
      ]);
      return;
    }

    // Rename units if they still use the old names
    const renames: Record<string, string> = {
      "Unit A — Ndalem Pleret": "Ndalem Belakang",
      "Unit B — Ndalem Pleret": "Ndalem Tengah",
    };
    for (const unit of existing) {
      if (renames[unit.name]) {
        await db.update(units).set({ name: renames[unit.name] }).where(eq(units.id, unit.id));
      }
    }
  }

  // ── Availability ───────────────────────────────────────────────────────────
  async getBookedDates(unitId: number, start: string, end: string): Promise<string[]> {
    const rows = await db
      .select({ checkIn: bookings.checkIn, checkOut: bookings.checkOut })
      .from(bookings)
      .where(
        and(
          eq(bookings.unitId, unitId),
          ne(bookings.status, "cancelled"),
          lt(bookings.checkIn, end),   // existing starts before window ends
          gt(bookings.checkOut, start), // existing ends after window starts
        )
      );

    const dates = new Set<string>();
    for (const row of rows) {
      // Drizzle may return `date` columns as string OR Date depending on driver version.
      // Normalise to "YYYY-MM-DD" string safely either way.
      let cur = toDateStr(row.checkIn);
      const last = toDateStr(row.checkOut);
      while (cur < last) {
        dates.add(cur);
        // Advance by 1 day using UTC noon to dodge DST/timezone shifts
        const d = new Date(cur + "T12:00:00Z");
        d.setUTCDate(d.getUTCDate() + 1);
        cur = d.toISOString().slice(0, 10);
      }
      // Note: checkOut date itself is NOT added — it's available for a new check-in
    }
    return Array.from(dates);
  }

  async getBlockedDates(unitId?: number): Promise<BlockedDate[]> {
    if (unitId !== undefined) {
      return db.select().from(blockedDates).where(eq(blockedDates.unitId, unitId));
    }
    return db.select().from(blockedDates);
  }

  // excludeBookingId: abaikan booking yang sedang diedit admin (ubah tanggal).
  async isDateRangeAvailable(
    unitId: number, checkIn: string, checkOut: string, excludeBookingId?: number,
  ): Promise<boolean> {
    // Two bookings [A,B) and [C,D) overlap iff A < D AND C < B (strict)
    // This means a guest can check in on the same day another checks out.
    const conflictBookings = await db
      .select({ id: bookings.id })
      .from(bookings)
      .where(
        and(
          eq(bookings.unitId, unitId),
          ne(bookings.status, "cancelled"),
          excludeBookingId !== undefined ? ne(bookings.id, excludeBookingId) : undefined,
          lt(bookings.checkIn, checkOut),  // existing.checkIn < new.checkOut
          gt(bookings.checkOut, checkIn),  // existing.checkOut > new.checkIn
        )
      )
      .limit(1);
    if (conflictBookings.length > 0) return false;

    // Blocked dates di malam menginap [checkIn, checkOut) — satu query untuk semua malam
    const blocked = await db
      .select({ id: blockedDates.id })
      .from(blockedDates)
      .where(
        and(
          eq(blockedDates.unitId, unitId),
          gte(blockedDates.date, checkIn),
          lt(blockedDates.date, checkOut),
        )
      )
      .limit(1);
    return blocked.length === 0;
  }

  // ── Bookings ───────────────────────────────────────────────────────────────
  async createBooking(data: {
    unitId: number;
    guestName: string;
    guestPhone: string;
    guestEmail: string;
    checkIn: string;
    checkOut: string;
    nights: number;
    totalPrice: number;
    guestCount: number;
    notes?: string;
  }): Promise<Booking> {
    const bookingRef = generateBookingRef();
    const [booking] = await db
      .insert(bookings)
      .values({
        ...data,
        bookingRef,
        status: "pending",
        paymentStatus: "pending",
      })
      .returning();
    return booking;
  }

  async getBookingByRef(ref: string): Promise<Booking | undefined> {
    const [booking] = await db
      .select()
      .from(bookings)
      .where(eq(bookings.bookingRef, ref));
    return booking;
  }

  async listBookings(): Promise<(Booking & { unitName: string })[]> {
    const rows = await db
      .select({
        id: bookings.id,
        bookingRef: bookings.bookingRef,
        unitId: bookings.unitId,
        guestName: bookings.guestName,
        guestPhone: bookings.guestPhone,
        guestEmail: bookings.guestEmail,
        checkIn: bookings.checkIn,
        checkOut: bookings.checkOut,
        nights: bookings.nights,
        totalPrice: bookings.totalPrice,
        status: bookings.status,
        paymentStatus: bookings.paymentStatus,
        guestCount: bookings.guestCount,
        notes: bookings.notes,
        adminNotes: bookings.adminNotes,
        createdAt: bookings.createdAt,
        unitName: units.name,
      })
      .from(bookings)
      .leftJoin(units, eq(bookings.unitId, units.id))
      .orderBy(bookings.createdAt);

    return rows.map((r) => ({
      ...r,
      unitName: r.unitName ?? "Unknown Unit",
      pricePerNight: bookedPricePerNight(r),
    }));
  }

  async updateBookingStatus(id: number, status: string): Promise<Booking | undefined> {
    const [updated] = await db
      .update(bookings)
      .set({ status })
      .where(eq(bookings.id, id))
      .returning();
    return updated;
  }

  async updatePaymentStatus(id: number, paymentStatus: string): Promise<Booking | undefined> {
    const [updated] = await db
      .update(bookings)
      .set({ paymentStatus })
      .where(eq(bookings.id, id))
      .returning();
    return updated;
  }


  async updateAdminNotes(id: number, adminNotes: string): Promise<Booking | undefined> {
    const [updated] = await db
      .update(bookings)
      .set({ adminNotes })
      .where(eq(bookings.id, id))
      .returning();
    return updated;
  }

  async updateBookingDates(id: number, checkIn: string, checkOut: string, nights: number, totalPrice: number): Promise<Booking | undefined> {
    const [updated] = await db
      .update(bookings)
      .set({ checkIn, checkOut, nights, totalPrice })
      .where(eq(bookings.id, id))
      .returning();
    return updated;
  }

  async getBookingById(id: number): Promise<Booking | undefined> {
    const [booking] = await db.select().from(bookings).where(eq(bookings.id, id));
    return booking;
  }

  async deleteBooking(id: number): Promise<{ bookingRef: string } | undefined> {
    const [deleted] = await db
      .delete(bookings)
      .where(eq(bookings.id, id))
      .returning({ bookingRef: bookings.bookingRef });
    return deleted;
  }

  // ── Admin Password ─────────────────────────────────────────────────────────
  async getAdminPassword(): Promise<string> {
    try {
      const [row] = await db
        .select({ value: adminConfig.value })
        .from(adminConfig)
        .where(eq(adminConfig.key, "admin_password"));
      if (row?.value) return row.value;
    } catch { /* table may not exist yet — fall through to env var */ }
    return process.env.ADMIN_PASSWORD ?? "ndalem2025";
  }

  async setAdminPassword(newPassword: string): Promise<void> {
    await db
      .insert(adminConfig)
      .values({ key: "admin_password", value: newPassword })
      .onConflictDoUpdate({
        target: adminConfig.key,
        set: { value: newPassword, updatedAt: new Date() },
      });
  }

  // ── Blocked Dates ──────────────────────────────────────────────────────────
  async blockDate(unitId: number, date: string, reason?: string): Promise<BlockedDate> {
    const [blocked] = await db
      .insert(blockedDates)
      .values({ unitId, date, reason: reason ?? null })
      .returning();
    return blocked;
  }

  async deleteBlockedDate(id: number): Promise<void> {
    await db.delete(blockedDates).where(eq(blockedDates.id, id));
  }

  async blockDates(unitId: number, dates: string[], reason?: string): Promise<BlockedDate[]> {
    if (dates.length === 0) return [];
    const existing = await db
      .select({ date: blockedDates.date })
      .from(blockedDates)
      .where(and(eq(blockedDates.unitId, unitId), inArray(blockedDates.date, dates)));
    const already = new Set(existing.map((e) => String(e.date).slice(0, 10)));
    const toInsert = dates.filter((d) => !already.has(d));
    if (toInsert.length === 0) return [];
    return db
      .insert(blockedDates)
      .values(toInsert.map((date) => ({ unitId, date, reason: reason ?? null })))
      .returning();
  }

  async deleteBlockedDatesInRange(unitId: number, start: string, end: string): Promise<number> {
    const deleted = await db
      .delete(blockedDates)
      .where(and(eq(blockedDates.unitId, unitId), gte(blockedDates.date, start), lte(blockedDates.date, end)))
      .returning({ id: blockedDates.id });
    return deleted.length;
  }

  // ── Push Subscriptions ─────────────────────────────────────────────────────
  async savePushSubscription(data: { endpoint: string; p256dh: string; auth: string }): Promise<void> {
    await db
      .insert(pushSubscriptions)
      .values(data)
      .onConflictDoUpdate({
        target: pushSubscriptions.endpoint,
        set: { p256dh: data.p256dh, auth: data.auth },
      });
  }

  async getPushSubscriptions(): Promise<{ endpoint: string; keys: { p256dh: string; auth: string } }[]> {
    try {
      const rows = await db.select().from(pushSubscriptions);
      return rows.map((r) => ({ endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } }));
    } catch { return []; }
  }

  async deletePushSubscription(endpoint: string): Promise<void> {
    await db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, endpoint));
  }

  async deletePushSubscriptions(endpoints: string[]): Promise<void> {
    if (endpoints.length === 0) return;
    for (const ep of endpoints) {
      await db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, ep));
    }
  }

  // ── VAPID Keys ─────────────────────────────────────────────────────────────
  async getVapidKeys(): Promise<{ publicKey: string; privateKey: string; email: string } | null> {
    try {
      const allRows = await db.select().from(adminConfig);
      const get = (k: string) => allRows.find((r) => r.key === k)?.value ?? null;
      const pub  = get("vapid_public_key");
      const priv = get("vapid_private_key");
      const email = get("vapid_email") ?? "cs@ndalempleret.com";
      if (!pub || !priv) return null;
      return { publicKey: pub, privateKey: priv, email };
    } catch { return null; }
  }

  async setVapidKeys(publicKey: string, privateKey: string, email: string): Promise<void> {
    const upsert = (key: string, value: string) =>
      db.insert(adminConfig)
        .values({ key, value })
        .onConflictDoUpdate({ target: adminConfig.key, set: { value, updatedAt: new Date() } });
    await upsert("vapid_public_key",  publicKey);
    await upsert("vapid_private_key", privateKey);
    await upsert("vapid_email",       email);
  }
}

export const storage = new DatabaseStorage();
