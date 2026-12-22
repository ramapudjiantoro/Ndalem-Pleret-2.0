import { useState } from "react";
import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { SectionHeading } from "@/components/SectionHeading";
import { useStartingPrice } from "@/hooks/use-units";
import { formatIDR } from "@shared/format";
import { WHATSAPP_URL } from "@shared/contact";
import { useLang } from "@/lib/i18n";

interface FAQItem {
  q: string;
  a: string | React.ReactNode;
}

// Harga termurah saat ini, langsung dari database (tab "Harga" di admin).
function StartingPrice() {
  const price = useStartingPrice();
  return <>{price === undefined ? "Rp …" : formatIDR(price)}</>;
}

const FAQS: FAQItem[] = [
  // ── Unit & Fasilitas ───────────────────────────────────────────────────────
  {
    q: "Disewakan per kamar atau per rumah?",
    a: "Per rumah/unit secara keseluruhan — bukan per kamar. Anda dan rombongan menikmati seluruh rumah sendiri tanpa berbagi dengan tamu lain. Privasi 100% terjaga.",
  },
  {
    q: "Kapasitas maksimal tiap unit berapa orang?",
    a: "Setiap unit ideal untuk 4–6 orang dewasa. Jika ada anak kecil dalam rombongan, jumlah total bisa lebih fleksibel.",
  },
  {
    q: "Apa perbedaan Ndalem Belakang dan Ndalem Tengah?",
    a: (
      <div className="space-y-3">
        <div>
          <p className="font-semibold text-foreground mb-1">Ndalem Belakang</p>
          <p>Memiliki taman pribadi dan view sawah yang tenang. Cocok untuk tamu yang ingin suasana lebih privat dan premium.</p>
        </div>
        <div>
          <p className="font-semibold text-foreground mb-1">Ndalem Tengah</p>
          <p>Pilihan value dengan fasilitas yang sama lengkapnya dan area parkir lebih luas. Tetap nyaman untuk keluarga atau rombongan kecil.</p>
        </div>
        <p className="text-muted-foreground/80 text-sm">Keduanya tersedia di harga yang sama — perbedaan utamanya ada pada suasana dan tata letak.</p>
      </div>
    ),
  },
  {
    q: "Fasilitas apa saja yang tersedia di setiap unit?",
    a: (
      <div>
        <p className="mb-3">Setiap unit dilengkapi dengan:</p>
        <ul className="space-y-1.5 text-sm">
          {[
            "AC di seluruh kamar tidur",
            "Wi-Fi di seluruh area rumah",
            "Dapur lengkap — kompor, kulkas, dispenser, peralatan masak & makan",
            "Ruang keluarga dengan Smart TV",
            "Ruang makan",
            "Water heater di kamar mandi",
            "Handuk tersedia",
            "Area parkir kendaraan",
          ].map((item) => (
            <li key={item} className="flex items-start gap-2">
              <span className="text-primary mt-0.5">✓</span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>
    ),
  },
  {
    q: "Apakah tersedia area parkir?",
    a: "Ya, tersedia area parkir untuk kendaraan roda empat dan roda dua. Pastikan koordinasikan jumlah kendaraan jika rombongan besar.",
  },

  // ── Harga & Pembayaran ─────────────────────────────────────────────────────
  {
    q: "Berapa harga menginap di Ndalem Pleret?",
    a: (
      <div className="space-y-2">
        <p>Harga mulai dari <strong className="text-foreground"><StartingPrice /> / malam</strong>.</p>
        <p>Tersedia harga spesial untuk menginap mingguan dan bulanan — silakan hubungi kami langsung untuk penawaran terbaik.</p>
        <p className="text-sm text-muted-foreground/80">Harga dapat berbeda pada periode high season, hari raya, atau akhir pekan panjang.</p>
      </div>
    ),
  },
  {
    q: "Berapa deposit yang dibutuhkan dan kapan dikembalikan?",
    a: "Deposit jaminan sebesar Rp500.000 dibayarkan bersama pelunasan sebelum check-in. Deposit dikembalikan penuh setelah check-out dan pengecekan kondisi unit — selama tidak ada kerusakan atau kehilangan.",
  },
  {
    q: "Bagaimana cara memesan dan melakukan pembayaran?",
    a: (
      <div className="space-y-2">
        <p>Pemesanan bisa langsung dilakukan melalui website ini — pilih unit, isi data tamu, dan submit. Setelah booking diterima, kami akan menghubungi Anda melalui WhatsApp untuk:</p>
        <ul className="space-y-1 text-sm ml-4 list-disc">
          <li>Konfirmasi ketersediaan</li>
          <li>Instruksi pembayaran (transfer bank / QRIS)</li>
          <li>Detail check-in dan koordinasi kedatangan</li>
        </ul>
        <p className="text-sm text-muted-foreground/80 mt-2">Booking baru dikonfirmasi setelah pembayaran diterima.</p>
      </div>
    ),
  },
  {
    q: "Apakah bisa sewa mingguan atau bulanan?",
    a: "Bisa. Kami menyediakan harga khusus untuk sewa mingguan dan bulanan. Silakan hubungi kami melalui WhatsApp untuk mendapatkan penawaran sesuai durasi menginap Anda.",
  },

  // ── Check-in & Kebijakan ───────────────────────────────────────────────────
  {
    q: "Jam check-in dan check-out?",
    a: (
      <div className="space-y-1.5">
        <div className="flex items-center gap-3">
          <span className="bg-primary/10 text-primary font-semibold px-3 py-1 rounded-lg text-sm min-w-[110px] text-center">Check-in</span>
          <span>Mulai pukul 14.00 WIB</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="bg-muted text-muted-foreground font-semibold px-3 py-1 rounded-lg text-sm min-w-[110px] text-center">Check-out</span>
          <span>Maksimal pukul 12.00 WIB</span>
        </div>
      </div>
    ),
  },
  {
    q: "Apakah bisa early check-in atau late check-out?",
    a: "Bisa, menyesuaikan ketersediaan jadwal unit pada hari tersebut. Silakan hubungi kami terlebih dahulu untuk konfirmasi agar bisa kami siapkan.",
  },
  {
    q: "Bagaimana jika saya perlu membatalkan atau reschedule?",
    a: "Segera hubungi kami melalui WhatsApp di +62 851 2131 4631 sebelum tanggal check-in. Kami akan berusaha membantu penyesuaian tanggal atau penyelesaian terbaik sesuai kondisi dan ketersediaan unit.",
  },
  {
    q: "Apakah ada layanan housekeeping selama menginap?",
    a: "Untuk menginap pendek (1–3 malam), pembersihan dilakukan saat sebelum check-in dan setelah check-out. Untuk menginap lebih panjang, housekeeping berkala bisa diatur sesuai kebutuhan — silakan diskusikan saat booking.",
  },
  {
    q: "Apakah tamu/kerabat dari luar boleh berkunjung?",
    a: "Boleh. Kami hanya memohon untuk menginformasikan terlebih dahulu agar pengelola dapat mengatur akses dengan baik dan kenyamanan semua pihak tetap terjaga.",
  },
  {
    q: "Apakah boleh membawa hewan peliharaan?",
    a: "Mohon konfirmasi terlebih dahulu kepada kami melalui WhatsApp sebelum membawa hewan peliharaan. Keputusan menyesuaikan kondisi unit dan jenis hewan.",
  },

  // ── Lokasi & Lainnya ──────────────────────────────────────────────────────
  {
    q: "Apakah lokasi dekat dengan Graha Saba Buana?",
    a: "Ya, hanya sekitar 5 menit dari Graha Saba Buana. Ndalem Pleret sering menjadi pilihan utama tamu yang menghadiri acara pernikahan atau event di area tersebut karena kemudahan aksesnya.",
  },
  {
    q: "Apa saja yang ada di sekitar Ndalem Pleret?",
    a: "Lokasi kami strategis di tengah kota Solo — dekat dengan Pasar Gede (±10 menit), Keraton Kasunanan Solo (±12 menit), Galabo (pusat kuliner malam khas Solo), minimarket 24 jam, dan berbagai pilihan restoran serta warung makan di sekitar area.",
  },
  {
    q: "Kenapa memilih Ndalem Pleret dibanding hotel?",
    a: (
      <div className="space-y-3">
        <p>Dengan harga yang dimulai dari <StartingPrice />/malam, Anda mendapatkan <strong className="text-foreground">satu rumah penuh</strong> — bukan satu kamar. Ini berarti:</p>
        <ul className="space-y-1.5 text-sm">
          {[
            "Privasi total — tidak ada tamu lain di dalam rumah yang sama",
            "Lebih nyaman untuk keluarga besar, rombongan, atau arisan",
            "Dapur lengkap untuk memasak sendiri, hemat makan sehari-hari",
            "Ruang keluarga luas untuk ngobrol dan bersantai bersama",
            "Suasana homey yang hangat — bukan suasana hotel yang formal",
            "Lokasi strategis dekat venue acara dan pusat kota Solo",
          ].map((item) => (
            <li key={item} className="flex items-start gap-2">
              <span className="text-primary mt-0.5 shrink-0">✓</span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>
    ),
  },
];

// Versi English — urutan & isi sama persis dengan FAQS di atas.
const FAQS_EN: FAQItem[] = [
  // ── Units & Facilities ─────────────────────────────────────────────────────
  {
    q: "Do you rent by the room or the whole house?",
    a: "By the whole house/unit — not by the room. You and your group have the entire house to yourselves, with no other guests. 100% privacy guaranteed.",
  },
  {
    q: "What is the maximum capacity of each unit?",
    a: "Each unit is ideal for 4–6 adults. If your group includes young children, the total number can be more flexible.",
  },
  {
    q: "What's the difference between Ndalem Belakang and Ndalem Tengah?",
    a: (
      <div className="space-y-3">
        <div>
          <p className="font-semibold text-foreground mb-1">Ndalem Belakang</p>
          <p>Has a private garden and a peaceful rice field view. Perfect for guests who want a more private, premium atmosphere.</p>
        </div>
        <div>
          <p className="font-semibold text-foreground mb-1">Ndalem Tengah</p>
          <p>The value option, with equally complete facilities and a larger parking area. Still comfortable for families or small groups.</p>
        </div>
        <p className="text-muted-foreground/80 text-sm">Both are offered at the same price — the main difference is the atmosphere and layout.</p>
      </div>
    ),
  },
  {
    q: "What facilities does each unit have?",
    a: (
      <div>
        <p className="mb-3">Each unit comes with:</p>
        <ul className="space-y-1.5 text-sm">
          {[
            "AC in every bedroom",
            "Wi-Fi throughout the house",
            "Fully equipped kitchen — stove, fridge, water dispenser, cooking & dining utensils",
            "Living room with Smart TV",
            "Dining area",
            "Water heater in the bathroom",
            "Towels provided",
            "Vehicle parking area",
          ].map((item) => (
            <li key={item} className="flex items-start gap-2">
              <span className="text-primary mt-0.5">✓</span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>
    ),
  },
  {
    q: "Is parking available?",
    a: "Yes, there is parking for both cars and motorcycles. If you're coming as a large group, please let us know how many vehicles you'll bring.",
  },

  // ── Rates & Payment ────────────────────────────────────────────────────────
  {
    q: "How much does it cost to stay at Ndalem Pleret?",
    a: (
      <div className="space-y-2">
        <p>Rates start from <strong className="text-foreground"><StartingPrice /> / night</strong>.</p>
        <p>Special rates are available for weekly and monthly stays — please contact us directly for the best offer.</p>
        <p className="text-sm text-muted-foreground/80">Rates may vary during high season, public holidays, or long weekends.</p>
      </div>
    ),
  },
  {
    q: "How much is the deposit and when is it refunded?",
    a: "A Rp500.000 security deposit is paid together with your full payment before check-in. It is refunded in full after check-out and an inspection of the unit — as long as there is no damage or loss.",
  },
  {
    q: "How do I book and pay?",
    a: (
      <div className="space-y-2">
        <p>You can book directly on this website — choose a unit, fill in your guest details, and submit. Once we receive your booking, we'll contact you via WhatsApp for:</p>
        <ul className="space-y-1 text-sm ml-4 list-disc">
          <li>Availability confirmation</li>
          <li>Payment instructions (bank transfer / QRIS)</li>
          <li>Check-in details and arrival coordination</li>
        </ul>
        <p className="text-sm text-muted-foreground/80 mt-2">Your booking is confirmed only once payment has been received.</p>
      </div>
    ),
  },
  {
    q: "Can I rent weekly or monthly?",
    a: "Yes. We offer special rates for weekly and monthly stays. Please contact us via WhatsApp for an offer tailored to the length of your stay.",
  },

  // ── Check-in & Policies ────────────────────────────────────────────────────
  {
    q: "What are the check-in and check-out times?",
    a: (
      <div className="space-y-1.5">
        <div className="flex items-center gap-3">
          <span className="bg-primary/10 text-primary font-semibold px-3 py-1 rounded-lg text-sm min-w-[110px] text-center">Check-in</span>
          <span>From 2:00 PM (WIB)</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="bg-muted text-muted-foreground font-semibold px-3 py-1 rounded-lg text-sm min-w-[110px] text-center">Check-out</span>
          <span>By 12:00 PM (WIB) at the latest</span>
        </div>
      </div>
    ),
  },
  {
    q: "Is early check-in or late check-out possible?",
    a: "Yes, depending on the unit's schedule that day. Please contact us in advance to confirm so we can get everything ready for you.",
  },
  {
    q: "What if I need to cancel or reschedule?",
    a: "Please contact us right away via WhatsApp at +62 851 2131 4631 before your check-in date. We'll do our best to help you change dates or find the best solution, depending on the situation and unit availability.",
  },
  {
    q: "Is housekeeping provided during my stay?",
    a: "For short stays (1–3 nights), the house is cleaned before check-in and after check-out. For longer stays, regular housekeeping can be arranged as needed — just let us know when you book.",
  },
  {
    q: "Can visitors or relatives come by?",
    a: "Yes. We only ask that you let us know in advance so our staff can arrange access properly and keep everyone comfortable.",
  },
  {
    q: "Are pets allowed?",
    a: "Please check with us via WhatsApp before bringing a pet. It depends on the unit's condition and the type of animal.",
  },

  // ── Location & More ───────────────────────────────────────────────────────
  {
    q: "Is it close to Graha Saba Buana?",
    a: "Yes, just about 5 minutes from Graha Saba Buana. Thanks to the easy access, Ndalem Pleret is often the top choice for guests attending weddings or events there.",
  },
  {
    q: "What's around Ndalem Pleret?",
    a: "We're strategically located in the middle of Solo — close to Pasar Gede (±10 min), Keraton Kasunanan Solo (±12 min), Galabo (Solo's famous night culinary center), 24-hour minimarkets, and plenty of restaurants and local eateries nearby.",
  },
  {
    q: "Why choose Ndalem Pleret over a hotel?",
    a: (
      <div className="space-y-3">
        <p>Starting from <StartingPrice />/night, you get <strong className="text-foreground">an entire house</strong> — not just a room. That means:</p>
        <ul className="space-y-1.5 text-sm">
          {[
            "Total privacy — no other guests in the same house",
            "More comfortable for large families, groups, or family gatherings",
            "A full kitchen to cook your own meals and save on daily dining",
            "A spacious living room to chat and relax together",
            "A warm, homey atmosphere — not a formal hotel feel",
            "A strategic location near event venues and central Solo",
          ].map((item) => (
            <li key={item} className="flex items-start gap-2">
              <span className="text-primary mt-0.5 shrink-0">✓</span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>
    ),
  },
];

function FAQItem({ item, isOpen, onToggle }: {
  item: FAQItem;
  isOpen: boolean;
  onToggle: () => void;
}) {
  return (
    <div className={`border-b border-border/50 last:border-0 transition-colors ${isOpen ? "bg-primary/5 dark:bg-primary/10" : "hover:bg-secondary/50 dark:hover:bg-secondary/20"} rounded-xl px-5`}>
      <button
        className="w-full flex items-center justify-between py-5 text-left gap-4 group"
        onClick={onToggle}
        aria-expanded={isOpen}
      >
        <span className={`font-semibold text-sm sm:text-base leading-snug transition-colors ${isOpen ? "text-primary" : "text-foreground group-hover:text-primary"}`}>
          {item.q}
        </span>
        <ChevronDown
          className={`w-5 h-5 shrink-0 transition-all duration-300 ${isOpen ? "rotate-180 text-primary" : "text-muted-foreground group-hover:text-primary"}`}
        />
      </button>

      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            key="content"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.4, 0, 0.2, 1] }}
            className="overflow-hidden"
          >
            <div className="pb-5 text-sm text-muted-foreground leading-relaxed">
              {item.a}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function FAQSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const { lang, t } = useLang();
  const price = useStartingPrice();
  const startingPrice = price === undefined ? "Rp …" : formatIDR(price);
  const faqs = lang === "en" ? FAQS_EN : FAQS;

  function toggle(i: number) {
    setOpenIndex(openIndex === i ? null : i);
  }

  return (
    <section id="faq" className="py-24 bg-secondary/30 dark:bg-background">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <SectionHeading title={t("Pertanyaan yang Sering Ditanyakan", "Frequently Asked Questions")} subtitle="FAQ" />

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-10 items-start">

          {/* ── Accordion ── */}
          <div className="lg:col-span-2">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
              className="bg-white dark:bg-card rounded-2xl shadow-sm border border-border/50 divide-y divide-border/50 overflow-hidden"
            >
              {faqs.map((item, i) => (
                <FAQItem
                  key={i}
                  item={item}
                  isOpen={openIndex === i}
                  onToggle={() => toggle(i)}
                />
              ))}
            </motion.div>
          </div>

          {/* ── Sidebar CTA ── */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.15 }}
            className="lg:sticky lg:top-24 space-y-4"
          >
            {/* Quick facts */}
            <div className="bg-primary dark:bg-[hsl(28,35%,20%)] text-white rounded-2xl p-6 shadow-sm border border-transparent dark:border-white/10">
              <p className="text-xs uppercase tracking-widest text-white/60 mb-3 font-semibold">{t("Ringkasan Cepat", "Quick Facts")}</p>
              <ul className="space-y-2.5 text-sm">
                {t([
                  "✓  Sewa per rumah — privasi 100%",
                  "✓  4–6 orang per unit",
                  "✓  Check-in 14.00 · Check-out 12.00",
                  `✓  Mulai ${startingPrice} / malam`,
                  "✓  Deposit Rp500.000 (refundable)",
                  "✓  Tersedia sewa mingguan & bulanan",
                ], [
                  "✓  Whole-house rental — 100% privacy",
                  "✓  4–6 guests per unit",
                  "✓  Check-in 2 PM · Check-out 12 PM",
                  `✓  From ${startingPrice} / night`,
                  "✓  Rp500.000 deposit (refundable)",
                  "✓  Weekly & monthly stays available",
                ]).map((item) => (
                  <li key={item} className="text-white/85 leading-snug">{item}</li>
                ))}
              </ul>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
