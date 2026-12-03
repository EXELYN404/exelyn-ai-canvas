/**
 * Expands a short request into a design-led brief that a coding agent can
 * execute without guessing. Pure and deterministic: the composer can rewrite
 * its own text instantly, without a network round-trip or an extra LLM call.
 */

export type MagicPromptLanguage = "en" | "id";

export type MagicPromptProjectType =
  | "landing"
  | "saas"
  | "ecommerce"
  | "dashboard"
  | "portfolio"
  | "blog"
  | "restaurant"
  | "agency"
  | "education"
  | "event"
  | "docs"
  | "game";

export type MagicPromptStyle =
  | "modern"
  | "minimal"
  | "dark"
  | "luxury"
  | "brutalist"
  | "glass"
  | "retro"
  | "editorial"
  | "playful"
  | "corporate"
  | "japanese"
  | "tactile3d";

export interface MagicPromptResult {
  prompt: string;
  language: MagicPromptLanguage;
  projectType: MagicPromptProjectType;
  style: MagicPromptStyle;
  /** True when the input is already a detailed brief; the prompt is untouched. */
  alreadyDetailed: boolean;
}

interface LocalizedText {
  en: string;
  id: string;
}

interface ProjectPlan {
  label: LocalizedText;
  sections: Record<MagicPromptLanguage, string[]>;
  contentCue: LocalizedText;
}

const INDONESIAN_MARKERS = new Set([
  "ada",
  "adalah",
  "agar",
  "aku",
  "animasi",
  "aplikasi",
  "atau",
  "bagi",
  "bahasa",
  "banyak",
  "baru",
  "bawah",
  "belajar",
  "benar",
  "beranda",
  "berita",
  "bersih",
  "bisa",
  "buat",
  "buatkan",
  "buatlah",
  "buku",
  "cerah",
  "cepat",
  "dalam",
  "dan",
  "dari",
  "dasbor",
  "daftar",
  "desain",
  "desainer",
  "dengan",
  "di",
  "digunakan",
  "elegan",
  "fitur",
  "foto",
  "galeri",
  "gelap",
  "gambar",
  "grafik",
  "halaman",
  "harga",
  "hasil",
  "ikon",
  "informasi",
  "ingin",
  "ini",
  "itu",
  "jangan",
  "jasa",
  "judul",
  "katalog",
  "kafe",
  "kami",
  "kantor",
  "karya",
  "kebutuhan",
  "kekinian",
  "kelas",
  "kesehatan",
  "kita",
  "klien",
  "klinik",
  "komunitas",
  "kontak",
  "konten",
  "kopi",
  "kota",
  "kualitas",
  "kursus",
  "layanan",
  "layar",
  "lebih",
  "lengkap",
  "lokal",
  "lowongan",
  "makanan",
  "masa",
  "masuk",
  "mau",
  "mewah",
  "minimalis",
  "minuman",
  "mitra",
  "mudah",
  "nama",
  "navigasi",
  "nyaman",
  "olahraga",
  "orang",
  "pelanggan",
  "pelatihan",
  "pembayaran",
  "pengguna",
  "pengembang",
  "perusahaan",
  "pesanan",
  "peta",
  "ponsel",
  "portofolio",
  "produk",
  "profesional",
  "proyek",
  "ramah",
  "rapi",
  "resep",
  "reservasi",
  "restoran",
  "rumah",
  "rupiah",
  "saya",
  "sebuah",
  "sekolah",
  "seluler",
  "seni",
  "sepatu",
  "seperti",
  "situs",
  "sederhana",
  "semua",
  "serta",
  "sesuai",
  "siswa",
  "sistem",
  "supaya",
  "tabel",
  "tampilan",
  "target",
  "teks",
  "tempat",
  "terang",
  "testimoni",
  "tiket",
  "tim",
  "toko",
  "tombol",
  "tujuan",
  "tulis",
  "ulasan",
  "undangan",
  "untuk",
  "usaha",
  "warna",
  "yang",
]);

const PROJECT_TYPE_KEYWORDS: Array<[MagicPromptProjectType, string[]]> = [
  [
    "ecommerce",
    [
      "ecommerce",
      "e commerce",
      "toko online",
      "toko",
      "shop",
      "belanja",
      "jualan",
      "katalog produk",
      "keranjang",
      "cart",
      "checkout",
      "produk",
      "fashion",
      "skincare",
      "kosmetik",
    ],
  ],
  [
    "dashboard",
    [
      "dashboard",
      "dasbor",
      "admin",
      "analytics",
      "analitik",
      "panel",
      "crm",
      "erp",
      "inventaris",
      "kasir",
      "keuangan",
      "laporan",
      "statistik",
    ],
  ],
  [
    "saas",
    [
      "saas",
      "startup",
      "software",
      "platform",
      "subscription",
      "langganan",
      "b2b",
      "product",
      "produk digital",
    ],
  ],
  [
    "portfolio",
    [
      "portfolio",
      "portofolio",
      "karya",
      "freelancer",
      "desainer",
      "photographer",
      "fotografer",
      "personal branding",
    ],
  ],
  ["blog", ["blog", "berita", "news", "artikel", "majalah", "media", "portal"]],
  [
    "restaurant",
    [
      "restoran",
      "restaurant",
      "kafe",
      "cafe",
      "coffee",
      "kedai",
      "menu",
      "makanan",
      "kuliner",
      "minuman",
    ],
  ],
  [
    "agency",
    ["agency", "agensi", "studio", "konsultan", "jasa", "digital agency"],
  ],
  [
    "education",
    [
      "kursus",
      "course",
      "sekolah",
      "belajar",
      "edukasi",
      "academy",
      "akademi",
      "kelas",
      "bimbel",
      "universitas",
    ],
  ],
  [
    "event",
    [
      "acara",
      "event",
      "undangan",
      "wedding",
      "pernikahan",
      "konferensi",
      "seminar",
      "webinar",
      "konser",
    ],
  ],
  [
    "docs",
    ["dokumentasi", "docs", "documentation", "api reference", "panduan"],
  ],
  ["game", ["game", "permainan", "gaming", "esports"]],
  [
    "landing",
    [
      "landing",
      "website",
      "situs",
      "web",
      "company profile",
      "profil perusahaan",
      "company",
    ],
  ],
];

const STYLE_KEYWORDS: Array<[MagicPromptStyle, string[]]> = [
  ["brutalist", ["brutalist", "brutalism", "neo brutalist", "neo-brutalist"]],
  ["glass", ["glassmorphism", "glass", "kaca", "frosted"]],
  ["luxury", ["luxury", "mewah", "elegant", "elegan", "premium", "exclusive"]],
  ["japanese", ["japanese", "jepang", "zen", "wabi sabi", "minimalis jepang"]],
  ["retro", ["retro", "vintage", "90s", "80s", "y2k", "nostalgia"]],
  ["editorial", ["editorial", "majalah", "magazine", "newspaper"]],
  ["playful", ["playful", "fun", "ceria", "colorful", "berwarna", "funky"]],
  ["corporate", ["corporate", "korporat", "enterprise", "professional"]],
  ["tactile3d", ["3d", "tiga dimensi", "three dimensional", "immersive"]],
  ["dark", ["dark", "gelap", "dark mode", "hitam"]],
  [
    "minimal",
    ["minimal", "minimalis", "clean", "bersih", "simple", "sederhana"],
  ],
  ["modern", ["modern", "kekinian", "contemporary", "kontemporer"]],
];

const STYLE_DIRECTIONS: Record<MagicPromptStyle, LocalizedText> = {
  modern: {
    en: "modern editorial: generous whitespace, a strong type hierarchy, one restrained accent color, and an asymmetric grid.",
    id: "editorial modern: ruang kosong yang lega, hierarki tipografi yang kuat, satu warna aksen yang terkendali, dan grid asimetris.",
  },
  minimal: {
    en: "quiet minimal: a near-monochrome palette, thin rules, a typography-led layout, and no decorative gradients.",
    id: "minimal tenang: palet nyaris monokrom, garis tipis, tata letak yang dipimpin tipografi, dan tanpa gradien dekoratif.",
  },
  dark: {
    en: "dark-first: a deep neutral background, high-contrast text, one luminous accent, and hairline borders instead of heavy shadows.",
    id: "dark-first: latar netral yang dalam, teks berkontras tinggi, satu aksen bercahaya, dan garis batas tipis alih-alih bayangan berat.",
  },
  luxury: {
    en: "quiet luxury: serif display type, a warm neutral palette, generous spacing, photography-led sections, and no neon.",
    id: "kemewahan tenang: tipografi display serif, palet netral hangat, ruang lega, bagian yang dipimpin fotografi, dan tanpa neon.",
  },
  brutalist: {
    en: "neo-brutalist: raw oversized type, hard 2px borders, offset shadows, high-contrast blocks, and no gradients.",
    id: "neo-brutalis: tipografi mentah berukuran besar, batas keras 2px, bayangan offset, blok berkontras tinggi, dan tanpa gradien.",
  },
  glass: {
    en: "layered glass: translucent surfaces over a real photographic background, used sparingly, with verified text contrast.",
    id: "kaca berlapis: permukaan transparan di atas latar fotografi nyata, digunakan secukupnya, dengan kontras teks yang terverifikasi.",
  },
  retro: {
    en: "retro-modern: a warm palette, chunky display type, grain texture, geometric shapes, and a subtle vintage feel.",
    id: "retro-modern: palet hangat, tipografi display tebal, tekstur grain, bentuk geometris, dan nuansa vintage yang halus.",
  },
  editorial: {
    en: "editorial magazine: serif headlines, a strict column grid, pull quotes, and strong horizontal rules.",
    id: "majalah editorial: judul serif, grid kolom yang ketat, kutipan tarik, dan garis horizontal yang tegas.",
  },
  playful: {
    en: "playful: bold color blocking, rounded shapes, expressive but short motion, and full accessibility.",
    id: "ceria: blok warna berani, bentuk membulat, animasi ekspresif namun singkat, dan tetap aksesibel.",
  },
  corporate: {
    en: "corporate trust: a structured layout, conservative palette, data and proof-led sections, and clear calls to action.",
    id: "kepercayaan korporat: tata letak terstruktur, palet konservatif, bagian berbasis data dan bukti, serta CTA yang jelas.",
  },
  japanese: {
    en: "Japanese-inspired minimalism: a quiet palette, strong vertical rhythm, thin rules, and generous negative space.",
    id: "minimalisme terinspirasi Jepang: palet tenang, ritme vertikal yang kuat, garis tipis, dan ruang negatif yang lega.",
  },
  tactile3d: {
    en: "tactile 3D: one or two 3D focal elements with soft lighting; never a full-page 3D scene unless explicitly requested.",
    id: "3D taktil: satu atau dua elemen fokus 3D dengan pencahayaan lembut; jangan membuat adegan 3D satu halaman penuh kecuali diminta.",
  },
};

const PROJECT_PLANS: Record<MagicPromptProjectType, ProjectPlan> = {
  landing: {
    label: { en: "landing page", id: "landing page" },
    contentCue: {
      en: "Anchor the page on one concrete promise and back it with a number, a demo, or a named customer.",
      id: "Kunci halaman pada satu janji konkret dan dukung dengan angka, demo, atau nama pelanggan.",
    },
    sections: {
      en: [
        "Sticky header with wordmark, 4–5 links, and one primary CTA",
        "Hero: a specific outcome headline, a one-sentence subheadline, primary and secondary CTAs, and a real product visual instead of a stock photo",
        "Proof strip with 3–6 concrete metrics or customer names (mark invented ones as sample content)",
        "Problem → solution narrative in two or three short steps",
        "Two to four feature sections that alternate text and visual, each tied to a user outcome",
        '"How it works" in three steps',
        "One testimonial with a real-sounding name, role, and company",
        "Pricing or offer block with two or three options and one clearly highlighted",
        "FAQ with 5–7 questions a real buyer would ask",
        "Final CTA and a footer with contact, legal links, and social links",
      ],
      id: [
        "Header lengket dengan wordmark, 4–5 tautan, dan satu CTA utama",
        "Hero: judul hasil yang spesifik, subjudul satu kalimat, CTA utama dan sekunder, serta visual produk nyata, bukan foto stok",
        "Strip bukti berisi 3–6 metrik konkret atau nama pelanggan (tandai konten contoh jika rekaan)",
        "Narasi masalah → solusi dalam dua atau tiga langkah singkat",
        "Dua sampai empat bagian fitur yang bergantian teks dan visual, masing-masing terkait hasil bagi pengguna",
        '"Cara kerja" dalam tiga langkah',
        "Satu testimoni dengan nama, peran, dan perusahaan yang terdengar nyata",
        "Blok harga atau penawaran dengan dua atau tiga opsi dan satu opsi yang jelas ditonjolkan",
        "FAQ berisi 5–7 pertanyaan yang benar-benar akan ditanyakan calon pembeli",
        "CTA penutup dan footer dengan kontak, tautan legal, dan media sosial",
      ],
    },
  },
  saas: {
    label: { en: "SaaS marketing site", id: "situs pemasaran SaaS" },
    contentCue: {
      en: "Show the actual product UI and describe workflows in the user's words.",
      id: "Tampilkan UI produk yang sebenarnya dan jelaskan alur kerja dengan kata-kata pengguna.",
    },
    sections: {
      en: [
        "Marketing header with product navigation, Sign in, and a Start free CTA",
        "Hero with a crisp value proposition and a real product UI preview, not a generic illustration",
        "Logo or metric proof strip",
        "Feature blocks for the three core workflows, each with a concrete example",
        "Product tour: screenshots of the main dashboard, an empty state, and a result state",
        "Integrations row with recognizable tool categories",
        "Security or compliance block (SSO, encryption, data residency) only when plausible",
        "Pricing table with a monthly/annual toggle and one highlighted recommended plan",
        "Testimonial from an operations or engineering lead",
        "FAQ and final CTA",
      ],
      id: [
        "Header pemasaran dengan navigasi produk, Masuk, dan CTA Mulai gratis",
        "Hero dengan proposisi nilai yang tajam dan pratinjau UI produk nyata, bukan ilustrasi generik",
        "Strip logo atau metrik sebagai bukti",
        "Blok fitur untuk tiga alur kerja inti, masing-masing dengan contoh konkret",
        "Tur produk: tangkapan layar dasbor utama, empty state, dan state hasil",
        "Baris integrasi dengan kategori alat yang mudah dikenali",
        "Blok keamanan atau kepatuhan (SSO, enkripsi, residensi data) hanya jika masuk akal",
        "Tabel harga dengan toggle bulanan/tahunan dan satu paket rekomendasi yang ditonjolkan",
        "Testimoni dari pemimpin operasional atau engineering",
        "FAQ dan CTA penutup",
      ],
    },
  },
  ecommerce: {
    label: { en: "online store", id: "toko online" },
    contentCue: {
      en: "Use realistic product names, prices in the visitor's currency, and benefit-led descriptions.",
      id: "Gunakan nama produk realistis, harga dalam mata uang pengunjung, dan deskripsi yang berorientasi manfaat.",
    },
    sections: {
      en: [
        "Header with search, category navigation, cart, and account",
        "Hero collection with one seasonal offer and a clear shop CTA",
        "Category grid with 4–6 categories and real product photography",
        "Featured product grid: image, name, price, rating, and quick-add",
        "Product detail page with gallery, variants, price, stock, reviews, and add-to-cart",
        "Cart drawer with quantity controls, subtotal, and checkout CTA",
        "Trust strip: shipping, returns, and secure payment",
        "Reviews or user-generated content section",
        "Newsletter signup and a footer with policies",
      ],
      id: [
        "Header dengan pencarian, navigasi kategori, keranjang, dan akun",
        "Hero koleksi dengan satu penawaran musiman dan CTA belanja yang jelas",
        "Grid kategori berisi 4–6 kategori dengan fotografi produk nyata",
        "Grid produk unggulan: gambar, nama, harga, rating, dan quick-add",
        "Halaman detail produk dengan galeri, varian, harga, stok, ulasan, dan tambah ke keranjang",
        "Laci keranjang dengan kontrol jumlah, subtotal, dan CTA checkout",
        "Strip kepercayaan: pengiriman, pengembalian, dan pembayaran aman",
        "Bagian ulasan atau konten buatan pengguna",
        "Pendaftaran newsletter dan footer dengan kebijakan",
      ],
    },
  },
  dashboard: {
    label: { en: "dashboard or admin app", id: "dasbor atau aplikasi admin" },
    contentCue: {
      en: "Use realistic metrics, dates, and record names; show what happens when data is empty or fails.",
      id: "Gunakan metrik, tanggal, dan nama data yang realistis; tunjukkan apa yang terjadi saat data kosong atau gagal.",
    },
    sections: {
      en: [
        "Collapsible sidebar with 5–7 destinations and a clearly marked active state",
        "Top bar with search, notifications, and an account menu",
        "Four KPI cards with value, trend, and comparison period",
        "One primary chart and one secondary breakdown",
        "Data table with sorting, filters, pagination, and row actions",
        "Empty, loading, and error states for every data surface",
        "Detail drawer or page for a selected record",
        "Settings screen with form validation",
      ],
      id: [
        "Sidebar yang bisa dilipat dengan 5–7 tujuan dan state aktif yang jelas",
        "Top bar dengan pencarian, notifikasi, dan menu akun",
        "Empat kartu KPI dengan nilai, tren, dan periode pembanding",
        "Satu grafik utama dan satu rincian sekunder",
        "Tabel data dengan pengurutan, filter, paginasi, dan aksi baris",
        "State kosong, memuat, dan error untuk setiap permukaan data",
        "Laci atau halaman detail untuk data yang dipilih",
        "Layar pengaturan dengan validasi formulir",
      ],
    },
  },
  portfolio: {
    label: { en: "portfolio", id: "portofolio" },
    contentCue: {
      en: "Lead with outcomes and the designer's role, not a list of tools.",
      id: "Utamakan hasil dan peran desainer, bukan daftar alat.",
    },
    sections: {
      en: [
        "Minimal header with name, availability status, and contact CTA",
        "Hero with a one-line positioning statement and a portrait or signature visual",
        "Selected work: 3–4 case studies with role, outcome, and a strong cover image",
        "Case study detail page with context, process, and result",
        "About section with a short, specific bio",
        "Services or engagement types with scope and starting point",
        "Testimonials from named clients",
        "Contact section with email, socials, and a simple form",
      ],
      id: [
        "Header minimal dengan nama, status ketersediaan, dan CTA kontak",
        "Hero dengan pernyataan posisi satu baris dan potret atau visual khas",
        "Karya terpilih: 3–4 studi kasus dengan peran, hasil, dan gambar sampul yang kuat",
        "Halaman detail studi kasus dengan konteks, proses, dan hasil",
        "Bagian tentang dengan bio singkat yang spesifik",
        "Layanan atau jenis kerja sama dengan cakupan dan titik awal",
        "Testimoni dari klien yang disebut namanya",
        "Bagian kontak dengan email, media sosial, dan formulir sederhana",
      ],
    },
  },
  blog: {
    label: { en: "blog or publication", id: "blog atau publikasi" },
    contentCue: {
      en: "Headlines must promise a specific takeaway; include real bylines and dates.",
      id: "Judul harus menjanjikan manfaat spesifik; sertakan byline dan tanggal nyata.",
    },
    sections: {
      en: [
        "Masthead with publication name, sections, and search",
        "Featured article with a large headline, dek, author, and date",
        "Article grid with category filters and readable cards",
        "Article page with a 65–75 character measure, pull quotes, and inline images",
        "Author bio and related posts",
        "Newsletter signup",
        "Footer with sections and RSS",
      ],
      id: [
        "Masthead dengan nama publikasi, rubrik, dan pencarian",
        "Artikel unggulan dengan judul besar, dek, penulis, dan tanggal",
        "Grid artikel dengan filter kategori dan kartu yang nyaman dibaca",
        "Halaman artikel dengan lebar baca 65–75 karakter, kutipan tarik, dan gambar di dalam teks",
        "Bio penulis dan artikel terkait",
        "Pendaftaran newsletter",
        "Footer dengan rubrik dan RSS",
      ],
    },
  },
  restaurant: {
    label: { en: "restaurant site", id: "situs restoran" },
    contentCue: {
      en: "Use the real menu structure, prices, opening hours, and neighborhood.",
      id: "Gunakan struktur menu, harga, jam buka, dan nama kawasan yang nyata.",
    },
    sections: {
      en: [
        "Header with menu, story, location, and reservation CTA",
        "Hero with the restaurant's atmosphere, opening hours, and location",
        "Menu organized by course with prices and dietary notes",
        "Story section with the chef and sourcing",
        "Photo gallery of food and interior",
        "Hours, address, map, and parking details",
        "Reservation form or booking link",
        "Reviews and footer",
      ],
      id: [
        "Header dengan menu, cerita, lokasi, dan CTA reservasi",
        "Hero dengan suasana restoran, jam buka, dan lokasi",
        "Menu yang disusun per hidangan dengan harga dan catatan diet",
        "Bagian cerita dengan koki dan asal bahan",
        "Galeri foto makanan dan interior",
        "Jam buka, alamat, peta, dan info parkir",
        "Formulir reservasi atau tautan pemesanan",
        "Ulasan dan footer",
      ],
    },
  },
  agency: {
    label: { en: "agency site", id: "situs agensi" },
    contentCue: {
      en: "Tie every service to a business outcome and a proof point.",
      id: "Ikat setiap layanan pada hasil bisnis dan bukti.",
    },
    sections: {
      en: [
        "Header with services, work, about, and contact CTA",
        "Hero with a sharp positioning statement and proof",
        "Services with deliverables and outcomes",
        "Selected case studies with measurable results",
        "Process in four steps",
        "Team with names, roles, and photos",
        "Testimonials and client logos",
        "Contact form with project type and budget",
      ],
      id: [
        "Header dengan layanan, karya, tentang, dan CTA kontak",
        "Hero dengan pernyataan posisi yang tajam dan bukti",
        "Layanan dengan deliverable dan hasil",
        "Studi kasus terpilih dengan hasil terukur",
        "Proses dalam empat langkah",
        "Tim dengan nama, peran, dan foto",
        "Testimoni dan logo klien",
        "Formulir kontak dengan jenis proyek dan anggaran",
      ],
    },
  },
  education: {
    label: {
      en: "course or education site",
      id: "situs kursus atau pendidikan",
    },
    contentCue: {
      en: "Name the outcome, the time commitment, and who the course is for.",
      id: "Sebutkan hasil, komitmen waktu, dan untuk siapa kursus ini.",
    },
    sections: {
      en: [
        "Header with courses, instructors, and enroll CTA",
        "Hero with the outcome learners get",
        "Course catalog with level, duration, and price",
        "Curriculum breakdown per module",
        "Instructor profiles",
        "Outcomes and student testimonials",
        "Pricing and enrollment FAQ",
        "Enroll CTA and footer",
      ],
      id: [
        "Header dengan kursus, pengajar, dan CTA pendaftaran",
        "Hero dengan hasil yang didapat peserta",
        "Katalog kursus dengan level, durasi, dan harga",
        "Rincian kurikulum per modul",
        "Profil pengajar",
        "Hasil dan testimoni peserta",
        "Harga dan FAQ pendaftaran",
        "CTA pendaftaran dan footer",
      ],
    },
  },
  event: {
    label: { en: "event site", id: "situs acara" },
    contentCue: {
      en: "Make date, venue, price, and schedule impossible to miss.",
      id: "Buat tanggal, lokasi, harga, dan jadwal tidak mungkin terlewat.",
    },
    sections: {
      en: [
        "Hero with event name, date, venue, and ticket CTA",
        "Countdown or key-details bar",
        "Schedule with sessions, speakers, and times",
        "Speaker grid with bios",
        "Venue section with map and travel notes",
        "Ticket tiers and what each includes",
        "FAQ and sponsors",
        "Final CTA and footer",
      ],
      id: [
        "Hero dengan nama acara, tanggal, lokasi, dan CTA tiket",
        "Countdown atau bilah detail penting",
        "Jadwal dengan sesi, pembicara, dan waktu",
        "Grid pembicara dengan bio",
        "Bagian lokasi dengan peta dan catatan perjalanan",
        "Tingkat tiket dan apa saja yang termasuk",
        "FAQ dan sponsor",
        "CTA penutup dan footer",
      ],
    },
  },
  docs: {
    label: { en: "documentation site", id: "situs dokumentasi" },
    contentCue: {
      en: "Write task-oriented pages with copy-paste examples and exact parameter names.",
      id: "Tulis halaman berbasis tugas dengan contoh yang bisa disalin dan nama parameter yang tepat.",
    },
    sections: {
      en: [
        "Three-column layout: sidebar navigation, content, and an on-page table of contents",
        "Search with a keyboard shortcut",
        "Getting-started page with a copy-paste quickstart",
        "Concept and reference pages with code blocks and callouts",
        "Previous and next navigation",
        "Feedback control at the end of each page",
        "Version selector when relevant",
      ],
      id: [
        "Tata letak tiga kolom: navigasi samping, konten, dan daftar isi halaman",
        "Pencarian dengan pintasan keyboard",
        "Halaman memulai dengan quickstart yang bisa disalin-tempel",
        "Halaman konsep dan referensi dengan blok kode dan callout",
        "Navigasi sebelumnya dan berikutnya",
        "Kontrol umpan balik di akhir setiap halaman",
        "Pemilih versi jika relevan",
      ],
    },
  },
  game: {
    label: { en: "game site", id: "situs game" },
    contentCue: {
      en: "Show gameplay first; keep the pitch to one sentence.",
      id: "Tampilkan gameplay lebih dulu; jaga pitch tetap satu kalimat.",
    },
    sections: {
      en: [
        "Hero with key art, a one-line pitch, and a play or wishlist CTA",
        "Gameplay trailer or animated preview",
        "Feature blocks for mechanics and modes",
        "Screenshot gallery",
        "System requirements",
        "Community links and press kit",
        "Footer with store links",
      ],
      id: [
        "Hero dengan key art, pitch satu baris, dan CTA main atau wishlist",
        "Trailer gameplay atau pratinjau animasi",
        "Blok fitur untuk mekanik dan mode",
        "Galeri tangkapan layar",
        "Spesifikasi sistem",
        "Tautan komunitas dan press kit",
        "Footer dengan tautan toko",
      ],
    },
  },
};

const ALREADY_DETAILED_MARKERS = [
  "## anti-ai-slop checklist",
  "## checklist anti-ai-slop",
  "## required page structure",
  "## struktur halaman wajib",
  "## technical requirements",
  "## persyaratan teknis",
];

const MAX_BRIEF_LENGTH = 4000;

function normalize(text: string): string {
  return ` ${text
    .toLowerCase()
    .replace(/[^a-z0-9à-ÿ]+/g, " ")
    .trim()} `;
}

function countKeywordHits(haystack: string, keywords: string[]): number {
  return keywords.reduce(
    (hits, keyword) => hits + (haystack.includes(` ${keyword} `) ? 1 : 0),
    0,
  );
}

export function detectMagicPromptLanguage(brief: string): MagicPromptLanguage {
  const words = brief.toLowerCase().match(/[a-zà-ÿ]+/g) ?? [];
  return words.some((word) => INDONESIAN_MARKERS.has(word)) ? "id" : "en";
}

export function detectMagicPromptProjectType(
  brief: string,
): MagicPromptProjectType {
  const haystack = normalize(brief);
  let best: MagicPromptProjectType = "landing";
  let bestScore = 0;

  PROJECT_TYPE_KEYWORDS.forEach(([type, keywords]) => {
    const score = countKeywordHits(haystack, keywords);
    if (score > bestScore) {
      best = type;
      bestScore = score;
    }
  });

  return best;
}

export function detectMagicPromptStyle(brief: string): MagicPromptStyle {
  const haystack = normalize(brief);

  for (const [style, keywords] of STYLE_KEYWORDS) {
    if (countKeywordHits(haystack, keywords) > 0) {
      return style;
    }
  }

  return "modern";
}

function buildEnglishPrompt(
  brief: string,
  plan: ProjectPlan,
  style: MagicPromptStyle,
): string {
  return [
    "You are a senior product designer and front-end engineer. Build a complete, production-ready result — not a demo, not a template.",
    "",
    "## Original brief",
    `"${brief}"`,
    "",
    "## Product definition",
    `- Type: ${plan.label.en}`,
    "- Goal: one clear conversion or task the visitor must complete; make it obvious within the first screen.",
    "- Audience: infer the most likely audience from the brief and write for them specifically.",
    "- Tone: confident, concrete, and human. No marketing filler.",
    "",
    "## Design direction",
    `- Concept: ${STYLE_DIRECTIONS[style].en}`,
    "- Typography: pair a distinctive display face with a highly readable body face from Google Fonts. Define a modular scale and use no more than three weights.",
    "- Color: define tokens for background, surface, text, muted text, border, accent, and accent-hover. Do not default to purple, indigo, or blue-to-purple gradients.",
    "- Layout: a 12-column grid, 1120–1280px maximum content width, an 8px spacing scale, consistent section padding, and a deliberate rhythm between contained and full-bleed sections.",
    "- Imagery: one consistent art direction. Set width, height, and aspect ratio to prevent layout shift. Avoid generic stock handshake, laptop, or smiling-team photos.",
    "- Motion: 150–250ms transitions with one easing curve; animate only transform and opacity; honor prefers-reduced-motion.",
    "",
    "## Required page structure",
    ...plan.sections.en.map((section, index) => `${index + 1}. ${section}`),
    "",
    "## Copy rules",
    "- Write all page copy in English, the language of the brief.",
    `- ${plan.contentCue.en}`,
    '- Be specific: real nouns, numbers, prices, and outcomes. Ban phrases such as "Empower your business", "Unlock potential", "Seamless solutions", "Revolutionize", "Elevate", and "Cutting-edge".',
    '- No lorem ipsum, no "Your headline here", and no emoji used as bullets.',
    '- Every CTA names the next action ("Browse the catalog", "Book a demo"), not "Learn more".',
    "- Invent believable sample content where the brief is silent, but never fake awards, press logos, or certifications.",
    "",
    "## Anti-AI-slop checklist",
    "- No centered hero with a purple or indigo gradient and floating glass cards.",
    "- No section made of three identical icon cards.",
    "- No emoji icons; use one icon set at a consistent stroke width.",
    "- No rounded-3xl cards on every surface; use a small, consistent radius scale.",
    "- No wall of centered text; vary alignment, density, and section rhythm.",
    "- No decorative blobs, particles, or meaningless 3D objects.",
    "- No low-contrast gray text on black.",
    "- No auto-playing carousel and no scroll-jacking.",
    '- No placeholder copy or repeated "Lorem ipsum".',
    "- Do not ship a layout that only works at 1440px.",
    "",
    "## Technical requirements",
    "- One responsive implementation verified at 360, 768, 1024, and 1440px.",
    "- Semantic landmarks, logical heading order, alt text, and labeled controls.",
    "- WCAG 2.2 AA: body contrast of at least 4.5:1, visible focus, keyboard operability, and reduced-motion support.",
    "- Real states for hover, focus, active, disabled, loading, empty, and error.",
    "- No layout shift; lazy-load below-the-fold media; aim for Lighthouse 90+ on performance, accessibility, and SEO.",
    "- A unique title, meta description, Open Graph tags, and a favicon.",
    "- Use the stack named in the brief. If none is named, use React, TypeScript, Tailwind CSS, and Vite.",
    "- Put color, type, spacing, and radius values in tokens; no scattered magic hex values.",
    "",
    "## Deliverables",
    "- Complete, runnable code with a clear file structure.",
    "- A short summary of the design decisions and how to run it.",
    "- No TODOs, dead links, or unimplemented buttons.",
    "",
    "## Acceptance criteria",
    "- A first-time visitor understands the offer within five seconds.",
    "- Every section has a purpose and real copy.",
    "- There is no horizontal scroll on mobile.",
    "- Every interactive element has visible states and keyboard access.",
    "- The result looks intentionally designed, not like a default template.",
  ].join("\n");
}

function buildIndonesianPrompt(
  brief: string,
  plan: ProjectPlan,
  style: MagicPromptStyle,
): string {
  return [
    "Kamu adalah desainer produk senior dan front-end engineer. Bangun hasil yang lengkap dan siap produksi — bukan demo, bukan template.",
    "",
    "## Brief asli",
    `"${brief}"`,
    "",
    "## Definisi produk",
    `- Jenis: ${plan.label.id}`,
    "- Tujuan: satu konversi atau tugas utama yang harus diselesaikan pengunjung; buat jelas dalam layar pertama.",
    "- Audiens: simpulkan audiens paling mungkin dari brief dan tulis khusus untuk mereka.",
    "- Nada: percaya diri, konkret, dan manusiawi. Tanpa basa-basi pemasaran.",
    "",
    "## Arah desain",
    `- Konsep: ${STYLE_DIRECTIONS[style].id}`,
    "- Tipografi: pasangkan typeface display yang khas dengan typeface body yang sangat mudah dibaca dari Google Fonts. Tentukan skala modular dan gunakan maksimal tiga ketebalan.",
    "- Warna: tentukan token untuk background, surface, text, muted text, border, accent, dan accent-hover. Jangan default ke ungu, indigo, atau gradien biru ke ungu.",
    "- Tata letak: grid 12 kolom, lebar konten maksimal 1120–1280px, skala spasi 8px, padding bagian yang konsisten, dan ritme yang disengaja antara bagian contained dan full-bleed.",
    "- Gambar: satu arah seni yang konsisten. Tetapkan width, height, dan aspect ratio untuk mencegah layout shift. Hindari foto stok generik seperti jabat tangan, laptop, atau tim tersenyum.",
    "- Animasi: transisi 150–250ms dengan satu kurva easing; animasikan hanya transform dan opacity; hormati prefers-reduced-motion.",
    "",
    "## Struktur halaman wajib",
    ...plan.sections.id.map((section, index) => `${index + 1}. ${section}`),
    "",
    "## Aturan penulisan",
    "- Tulis semua teks halaman dalam bahasa Indonesia, sesuai bahasa brief.",
    `- ${plan.contentCue.id}`,
    '- Bersikap spesifik: gunakan kata benda, angka, harga, dan hasil yang nyata. Larang frasa seperti "Solusi terbaik untuk bisnis Anda", "Tingkatkan potensi", "Solusi mulus", "Revolusioner", "Berkelas dunia", dan "Terdepan".',
    '- Tanpa lorem ipsum, tanpa "Judul Anda di sini", dan tanpa emoji sebagai bullet.',
    '- Setiap CTA menyebut aksi berikutnya ("Lihat katalog", "Jadwalkan demo"), bukan "Selengkapnya".',
    "- Buat konten contoh yang masuk akal saat brief tidak menyebutkannya, tetapi jangan memalsukan penghargaan, logo media, atau sertifikasi.",
    "",
    "## Checklist anti-AI-slop",
    "- Tanpa hero rata tengah dengan gradien ungu atau indigo dan kartu kaca melayang.",
    "- Tanpa bagian yang seluruhnya terdiri dari tiga kartu ikon identik.",
    "- Tanpa ikon emoji; gunakan satu set ikon dengan ketebalan garis yang konsisten.",
    "- Tanpa kartu rounded-3xl di semua permukaan; gunakan skala radius kecil yang konsisten.",
    "- Tanpa dinding teks rata tengah; variasikan perataan, kepadatan, dan ritme bagian.",
    "- Tanpa blob dekoratif, partikel, atau objek 3D tanpa makna.",
    "- Tanpa teks abu-abu berkontras rendah di atas hitam.",
    "- Tanpa carousel yang berjalan otomatis dan tanpa scroll-jacking.",
    '- Tanpa teks placeholder atau "Lorem ipsum" berulang.',
    "- Jangan membuat tata letak yang hanya bagus di lebar 1440px.",
    "",
    "## Persyaratan teknis",
    "- Satu implementasi responsif yang diuji di 360, 768, 1024, dan 1440px.",
    "- Landmark semantik, urutan heading yang logis, alt text, dan kontrol berlabel.",
    "- WCAG 2.2 AA: kontras teks isi minimal 4.5:1, fokus terlihat, bisa dioperasikan dengan keyboard, dan dukungan reduced-motion.",
    "- State nyata untuk hover, focus, active, disabled, loading, kosong, dan error.",
    "- Tanpa layout shift; lazy-load media di bawah lipatan; target Lighthouse 90+ untuk performa, aksesibilitas, dan SEO.",
    "- Judul unik, meta description, tag Open Graph, dan favicon.",
    "- Gunakan stack yang disebut di brief. Jika tidak ada, gunakan React, TypeScript, Tailwind CSS, dan Vite.",
    "- Simpan nilai warna, tipografi, spasi, dan radius dalam token; jangan sebar nilai hex ajaib di komponen.",
    "",
    "## Deliverable",
    "- Kode lengkap yang bisa dijalankan dengan struktur file yang jelas.",
    "- Ringkasan singkat keputusan desain dan cara menjalankannya.",
    "- Tanpa TODO, tautan mati, atau tombol yang belum diimplementasikan.",
    "",
    "## Kriteria penerimaan",
    "- Pengunjung baru memahami penawaran dalam lima detik.",
    "- Setiap bagian punya tujuan dan teks nyata.",
    "- Tidak ada scroll horizontal di mobile.",
    "- Setiap elemen interaktif punya state yang terlihat dan akses keyboard.",
    "- Hasilnya terlihat sengaja didesain, bukan seperti template bawaan.",
  ].join("\n");
}

export function buildMagicPrompt(rawBrief: string): MagicPromptResult {
  const brief = rawBrief.trim();
  const language = detectMagicPromptLanguage(brief);
  const projectType = detectMagicPromptProjectType(brief);
  const style = detectMagicPromptStyle(brief);
  const plan = PROJECT_PLANS[projectType];

  const normalized = brief.toLowerCase();
  const alreadyDetailed =
    brief.length > MAX_BRIEF_LENGTH ||
    ALREADY_DETAILED_MARKERS.some((marker) => normalized.includes(marker));

  if (!brief || alreadyDetailed) {
    return {
      prompt: brief,
      language,
      projectType,
      style,
      alreadyDetailed,
    };
  }

  return {
    prompt:
      language === "id"
        ? buildIndonesianPrompt(brief, plan, style)
        : buildEnglishPrompt(brief, plan, style),
    language,
    projectType,
    style,
    alreadyDetailed: false,
  };
}
