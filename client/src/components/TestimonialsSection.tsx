import { motion } from "framer-motion";
import { Star, Quote } from "lucide-react";
import { SectionHeading } from "./SectionHeading";
import { useLang } from "@/lib/i18n";

// ── Review asli dari Google Maps ──────────────────────────────────────────────
const TESTIMONIALS = [
  {
    name: "mohamad freddy.y",
    badge: "Local Guide · 59 ulasan",
    rating: 5,
    text: "Menyenangkan menginap di Ndalem Pleret. Fasilitas lengkap: dispenser, handuk, air panas, dapur plus peralatan masak dan makan, WiFi, TV, AC. Penjaga dan owner sangat ramah dan helpfull. Lokasi dekat kuliner dan Stadion Manahan. Kebersihan selalu terjaga. Terimakasih!",
    date: "Januari 2025",
    highlight: "⭐ Local Guide",
    en: {
      text: "A pleasant stay at Ndalem Pleret. Complete facilities: water dispenser, towels, hot water, a kitchen with cooking and dining utensils, WiFi, TV, AC. The caretaker and owner are very friendly and helpful. Close to good food and Manahan Stadium. Always kept clean. Thank you!",
      date: "January 2025",
      highlight: "⭐ Local Guide",
    },
  },
  {
    name: "Vera Elviana",
    badge: "6 ulasan · 2 foto",
    rating: 5,
    text: "MasyaAllah seneng bisa singgah di Ndalem Pleret! Guest house-nya bersih, fasilitas lengkap, disediakan handuk juga, owner fast respon, bapak penjaga sangat ramah. Yang paling wow ternyata dekat rumah Pak Jokowi! Rekomended banget buat yang cari GH / homestay area Solo.",
    date: "Juni 2024",
    highlight: "Menginap Keluarga",
    en: {
      text: "MasyaAllah, so happy to have stayed at Ndalem Pleret! The guest house is clean and fully equipped, towels are provided too, the owner responds fast, and the caretaker is very friendly. The real wow: it's close to Pak Jokowi's house! Highly recommended for anyone looking for a guest house / homestay in the Solo area.",
      date: "June 2024",
      highlight: "Family Stay",
    },
  },
  {
    name: "Gandha Asmara",
    badge: "Local Guide · 306 ulasan",
    rating: 5,
    text: "Ndalem Pleret adalah guest house yang terletak sangat strategis di tengah kota Solo, tidak jauh dari pintu tol. Fasilitas lengkap: bantal, guling, selimut, kamar AC, TV, internet, 2 kamar mandi, 2 kamar tidur, peralatan makan & masak, pemanas air, kulkas, WC duduk. Selamat berlibur bersama keluarga!",
    date: "2022",
    highlight: "⭐ Local Guide · 306 Ulasan",
    en: {
      text: "Ndalem Pleret is a guest house in a very strategic spot in the middle of Solo, not far from the toll gate. Complete facilities: pillows, bolsters, blankets, air-conditioned rooms, TV, internet, 2 bathrooms, 2 bedrooms, dining & cooking utensils, water heater, fridge, western toilet. Enjoy your holiday with the family!",
      date: "2022",
      highlight: "⭐ Local Guide · 306 Reviews",
    },
  },
  {
    name: "AH!",
    badge: "8 ulasan · 12 foto",
    rating: 5,
    text: "Check in sekeluarga 6 orang. Fasilitas oke banget — rumah 2 lantai, 2 kamar mandi, 2 kamar tidur + 1 sofa bed, ruang tamu & TV, dapur kompor, jemuran. Daerah sunyi. Overall nyaman untuk tinggal dan harganya masih masuk akal. Semoga bisa menginap lagi!",
    date: "2023",
    highlight: "Keluarga 6 Orang",
    en: {
      text: "Checked in as a family of 6. Great facilities — a 2-story house, 2 bathrooms, 2 bedrooms + 1 sofa bed, living room & TV, kitchen with stove, clothesline. Quiet area. Overall comfortable to stay in and the price is still reasonable. Hope to stay again!",
      date: "2023",
      highlight: "Family of 6",
    },
  },
  {
    name: "delfi hotmaida",
    badge: "8 ulasan · 14 foto",
    rating: 5,
    text: "Dengan harga yang lumayan murah tapi fasilitas baik dan lengkap — ada peralatan masak, kompor, air mineral, dan kulkas. Sangat worth it untuk menginap di Solo bersama keluarga.",
    date: "April 2025",
    highlight: "Tamu Terbaru",
    en: {
      text: "A fairly affordable price, yet good and complete facilities — there are cooking utensils, a stove, mineral water, and a fridge. Totally worth it for a family stay in Solo.",
      date: "April 2025",
      highlight: "Recent Guest",
    },
  },
  {
    name: "Max Hendrik",
    badge: "Local Guide · 11 ulasan",
    rating: 5,
    text: "Tempat nyaman dan bersih. Fasilitas oke — ada kulkas dan TV. Kamar mandi bagus dilengkapi shower. Sangat recommended untuk menginap di Solo.",
    date: "April 2025",
    highlight: "⭐ Local Guide · Terbaru",
    en: {
      text: "Comfortable and clean place. Good facilities — there's a fridge and a TV. Nice bathroom with a shower. Highly recommended for a stay in Solo.",
      date: "April 2025",
      highlight: "⭐ Local Guide · Recent",
    },
  },
];

function StarRating({ rating }: { rating: number }) {
  return (
    <div className="flex gap-0.5 mt-1.5">
      {Array.from({ length: 5 }).map((_, i) => (
        <Star key={i} className={`w-4 h-4 ${i < rating ? "fill-yellow-400 text-yellow-400" : "text-muted-foreground/30"}`} />
      ))}
    </div>
  );
}

// Google logo SVG inline
function GoogleLogo() {
  return (
    <svg className="w-4 h-4" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
    </svg>
  );
}

export function TestimonialsSection() {
  const { lang, t } = useLang();
  return (
    <section id="testimonials" className="py-24 bg-secondary/30">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <SectionHeading
          title={t("Yang Mereka Katakan", "What Our Guests Say")}
          subtitle={t("Ulasan Tamu — Google Maps", "Guest Reviews — Google Maps")}
        />

        {/* Aggregate rating */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="flex flex-col sm:flex-row items-center justify-center gap-6 mb-12 bg-white dark:bg-card rounded-2xl p-6 border border-border/50 shadow-sm max-w-md mx-auto"
        >
          <div className="text-center">
            <div className="text-5xl font-bold font-display text-primary leading-none">4.9</div>
            {/* gap antara angka dan bintang diperbesar */}
            <div className="flex justify-center mt-2">
              <StarRating rating={5} />
            </div>
            <p className="text-xs text-muted-foreground mt-2">{t("Dari 21+ ulasan Google Maps", "From 21+ Google Maps reviews")}</p>
          </div>
          <div className="w-px h-16 bg-border hidden sm:block" />
          <div className="text-center sm:text-left space-y-1">
            {[
              { cat: t("Kebersihan", "Cleanliness"),   score: "4.9", pct: "98%" },
              { cat: t("Lokasi", "Location"),          score: "4.8", pct: "96%" },
              { cat: t("Komunikasi", "Communication"), score: "5.0", pct: "100%" },
              { cat: t("Fasilitas", "Facilities"),     score: "4.9", pct: "98%" },
            ].map(({ cat, score, pct }) => (
              <div key={cat} className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground w-24">{cat}</span>
                <div className="flex-1 h-1.5 bg-secondary rounded-full overflow-hidden">
                  <div className="h-full bg-primary rounded-full" style={{ width: pct }} />
                </div>
                <span className="text-xs font-semibold">{score}</span>
              </div>
            ))}
          </div>
        </motion.div>

        {lang === "en" && (
          <p className="text-center text-xs text-muted-foreground -mt-8 mb-6">Reviews translated from Indonesian.</p>
        )}

        {/* 2-column grid — rapih, kompak di mobile */}
        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          {TESTIMONIALS.map((t, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.45, delay: i * 0.07 }}
              className="relative bg-white dark:bg-card rounded-2xl p-3 sm:p-5 border border-border/50 shadow-sm"
            >
              <Quote className="absolute top-3 right-3 w-4 h-4 text-primary/10" />
              {/* Header */}
              <div className="flex items-center gap-2 mb-2">
                <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-xs shrink-0">
                  {t.name[0].toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-xs sm:text-sm leading-tight truncate">{t.name}</p>
                  <p className="text-[10px] sm:text-xs text-muted-foreground">{lang === "en" ? t.en.date : t.date}</p>
                </div>
                <div className="shrink-0 bg-secondary/60 rounded-full p-1 sm:px-1.5 sm:py-0.5 flex items-center gap-0.5">
                  <GoogleLogo />
                </div>
              </div>
              {/* Stars */}
              <div className="flex gap-0.5 mb-1.5">
                {Array.from({ length: 5 }).map((_, j) => (
                  <Star key={j} className="w-3 h-3 fill-yellow-400 text-yellow-400" />
                ))}
              </div>
              {/* Text */}
              <p className="text-[11px] sm:text-xs leading-relaxed text-muted-foreground line-clamp-4">"{lang === "en" ? t.en.text : t.text}"</p>
              {/* Highlight */}
              <div className="mt-2 inline-block bg-secondary text-[10px] sm:text-xs text-foreground/60 px-2 py-0.5 rounded-full font-medium">
                {lang === "en" ? t.en.highlight : t.highlight}
              </div>
            </motion.div>
          ))}
        </div>

        {/* Link ke semua ulasan Google */}
        <div className="text-center mt-8">
          <a
            href="https://maps.app.goo.gl/p7uCeje3zdt9Tnxs9"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"
          >
            <GoogleLogo />
            {t("Lihat semua ulasan di Google Maps →", "See all reviews on Google Maps →")}
          </a>
        </div>
      </div>
    </section>
  );
}
