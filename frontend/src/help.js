// Short "how it works" notes for each page, in both languages. Each item is one line: keep them short.
export const HELP = {
  en: {
    dashboard: [
      'Shows the month you pick with ‹ ›. Only items marked paid count in the totals and charts.',
      'Rings: how much of your income you spent, your top categories, and fixed bills vs everyday spending.',
      'The clipboard tab on the right edge (every page) shows bills due this month, instalments and recent transactions. Drag it up or down.',
      'To add spending, go to History (+ Add transaction) or, on a phone, tap Scan to photograph a receipt.',
    ],
    transactions: [
      '+ Add transaction: Expense (money spent once), Variable (a monthly bill whose amount changes) or Income.',
      'On an expense, Take photo / Gallery reads a receipt and fills in amount, date, shop and category. Check before saving. Long receipt: add up to 5 photos.',
      'Fixed & variable checklist: tick a bill to mark it paid, tick it again to undo. Variable bills need the amount typed in first.',
      'Bills appear on the 1st of each month as "not paid yet". They count only after you mark them paid, in the month you pay (e.g. "For January · Paid with February salary").',
      'The receipt icon opens the photos of a transaction. The pencil edits it, the bin deletes it.',
    ],
    fixed: [
      'Things that repeat every month: salary, bills, subscriptions, instalments.',
      'On the 1st of each month (just after midnight) each item is added to History as "not paid yet", dated on its due day. Mark it paid when the money moves.',
      'Instalments show progress such as 2 / 10. "Settle now" pays everything left in one go; finished ones move to Completed.',
      'Variable: the amount changes every month (electricity, water). You type the amount when you mark it paid.',
      "Editing an amount changes this month's unpaid entry and later months. Pause stops new entries; Resume starts again from the current month.",
    ],
    budgets: [
      'Set a monthly spending limit per category. It applies to every month.',
      'Only paid spending counts. A bell shows at 80% of the limit, a warning when you go over.',
      'Budgets also appear on Home under "Budget status".',
    ],
    categories: [
      'Categories group your income and spending. The icon and colour are used in lists and charts.',
      'Receipt scanning suggests a category from the shop name and from what you chose before for that shop.',
      'A category that is used by transactions cannot be deleted; rename it instead. Its type (income/expense) cannot change either.',
    ],
    settings: [
      'Language and dark/light theme are in the top bar; accent colours are on the top bar (desktop) or here (phone).',
      'Custom theme: tap the last colour circle (pencil) to pick your own accent and background. It is saved to your account.',
      'Base currency: choose it first. It is locked once you have transactions, fixed items or budgets.',
      'CSV export/import copies your transactions to or from a spreadsheet. It is not a full backup: receipts and fixed items are not included.',
      'Users (admin): add people, reset a password or remove an account. Nobody can register by themselves.',
      'Backup (admin) saves the whole database to the server, to move the app to another server.',
      'Receipt reader (admin): Free reader runs on your server; AI reader (Claude) is more accurate but sends photos to Anthropic and costs a little.',
    ],
    profile: [
      'Your username cannot be changed. You can change your password (this logs out your other devices) and your photo or avatar.',
      'Log out here on a phone (on desktop it is at the bottom of the menu).',
    ],
  },
  ms: {
    dashboard: [
      'Memaparkan bulan yang dipilih dengan ‹ ›. Hanya item yang ditanda dibayar dikira dalam jumlah dan carta.',
      'Bulatan: berapa banyak pendapatan dibelanjakan, kategori utama, dan bil tetap berbanding belanja harian.',
      'Tab papan klip di tepi kanan (setiap halaman) memaparkan bil bulan ini, ansuran dan transaksi terkini. Seret ke atas atau bawah.',
      'Untuk tambah perbelanjaan, pergi ke Rekod (+ Tambah transaksi) atau, di telefon, ketik Imbas untuk ambil gambar resit.',
    ],
    transactions: [
      '+ Tambah transaksi: Perbelanjaan (sekali bayar), Berubah (bil bulanan yang amaunnya berubah) atau Pendapatan.',
      'Untuk perbelanjaan, Ambil gambar / Galeri membaca resit dan mengisi amaun, tarikh, kedai dan kategori. Semak sebelum simpan. Resit panjang: tambah sehingga 5 gambar.',
      'Senarai semak tetap & berubah: tanda bil untuk dibayar, tanda sekali lagi untuk batal. Bil berubah perlu ditaip amaunnya dahulu.',
      'Bil muncul pada 1 haribulan sebagai "belum dibayar". Ia dikira hanya selepas ditanda dibayar, dalam bulan anda bayar (cth. "Untuk Januari · Dibayar guna gaji Februari").',
      'Ikon resit membuka gambar resit. Pensel untuk edit, tong untuk padam.',
    ],
    fixed: [
      'Perkara yang berulang setiap bulan: gaji, bil, langganan, ansuran.',
      'Pada 1 haribulan (selepas tengah malam) setiap item ditambah ke Rekod sebagai "belum dibayar", bertarikh hari perlu bayar. Tanda dibayar apabila wang keluar.',
      'Ansuran memaparkan kemajuan seperti 2 / 10. "Selesaikan sekarang" membayar semua baki sekali gus; yang selesai berpindah ke Selesai.',
      'Berubah: amaun berubah setiap bulan (elektrik, air). Taip amaun semasa tanda dibayar.',
      'Menukar amaun mengubah rekod belum dibayar bulan ini dan bulan seterusnya. Jeda menghentikan rekod baharu; Sambung bermula semula dari bulan semasa.',
    ],
    budgets: [
      'Tetapkan had belanja bulanan bagi setiap kategori. Ia digunakan untuk setiap bulan.',
      'Hanya belanja yang dibayar dikira. Loceng muncul pada 80% had, amaran apabila melebihi.',
      'Bajet juga dipaparkan di Utama di bawah "Status bajet".',
    ],
    categories: [
      'Kategori mengumpulkan pendapatan dan perbelanjaan. Ikon dan warna digunakan dalam senarai dan carta.',
      'Imbasan resit mencadangkan kategori berdasarkan nama kedai dan pilihan anda sebelum ini untuk kedai itu.',
      'Kategori yang digunakan oleh transaksi tidak boleh dipadam; tukar namanya sahaja. Jenisnya (pendapatan/perbelanjaan) juga tidak boleh ditukar.',
    ],
    settings: [
      'Bahasa dan tema gelap/cerah di bar atas; warna aksen di bar atas (desktop) atau di sini (telefon).',
      'Tema sendiri: tekan bulatan warna terakhir (pensel) untuk pilih warna aksen dan latar belakang. Ia disimpan dalam akaun anda.',
      'Mata wang asas: pilih dahulu. Ia dikunci selepas ada transaksi, item tetap atau bajet.',
      'Eksport/import CSV menyalin transaksi ke atau dari hamparan. Ia bukan sandaran penuh: resit dan item tetap tidak disertakan.',
      'Pengguna (admin): tambah orang, set semula kata laluan atau buang akaun. Tiada sesiapa boleh mendaftar sendiri.',
      'Sandaran (admin) menyimpan seluruh pangkalan data di pelayan, untuk memindahkan aplikasi ke pelayan lain.',
      'Pembaca resit (admin): Pembaca percuma berjalan di pelayan anda; pembaca AI (Claude) lebih tepat tetapi menghantar gambar ke Anthropic dan ada kos kecil.',
    ],
    profile: [
      'Nama pengguna tidak boleh ditukar. Anda boleh menukar kata laluan (peranti lain akan dilog keluar) dan gambar atau avatar.',
      'Log keluar di sini pada telefon (pada desktop ia di bahagian bawah menu).',
    ],
  },
};
