export interface GuideCause {
  title: string;
  body: string;
}

export interface GuideTable {
  headers: [string, string, string];
  rows: Array<[string, string, string]>;
}

export interface GuideSection {
  heading: string;
  paragraphs: string[];
}

export interface GuideFaq {
  q: string;
  a: string;
}

export interface Guide {
  slug: string;
  title: string;
  metaTitle: string;
  description: string;
  category: string;
  errorMessage: string;
  intro: string[];
  causes: GuideCause[];
  table: GuideTable;
  steps: string[];
  extraSections: GuideSection[];
  faq: GuideFaq[];
}

export const GUIDES: readonly Guide[] = [
  {
    slug: 'object-reference-not-set-coretax',
    title: 'Cara Mengatasi Error "Object reference not set to an instance of an object" Saat Impor XML Coretax',
    metaTitle: 'Solusi Error Object Reference Not Set Coretax | CekXML',
    description:
      'Penyebab dan langkah perbaikan pesan Object reference not set to an instance of an object ketika impor file XML Faktur Pajak Keluaran di Coretax.',
    category: 'Struktur XML',
    errorMessage: 'Object reference not set to an instance of an object.',
    intro: [
      'Pesan "Object reference not set to an instance of an object" hampir selalu menandakan sistem pembaca XML di server Coretax mengharapkan sebuah elemen atau nilai, tetapi elemen tersebut hilang, kosong, atau salah penulisan nama tag. Error ini bukan kerusakan akun Anda dan bukan berarti semua faktur salah ketik.',
      'Pada alur kerja dari Excel ke XML, masalah paling sering berawal dari ketidaksesuaian nama sheet, header kolom berubah satu huruf, atau relasi nomor Baris antara sheet Faktur dan DetailFaktur terputus. Karena tidak ada satu pun tag wajib yang boleh dilewatkan dari skema PER-11/PJ/2025, satu induk faktur tanpa detail item saja sudah cukup memicu kegagalan impor.',
    ],
    causes: [
      {
        title: 'Sheet Faktur atau DetailFaktur tidak cocok atau salah ketik',
        body: 'Spasi tersembunyi di akhir nama tab (misalnya "Faktur ") atau memakai nama lama seperti "FK" dan "OF" membuat alat konversi gagal membaca tabel relasi.',
      },
      {
        title: 'Nomor Baris terputus atau kosong',
        body: 'Sebuah faktur tercantum di sheet Faktur dengan Baris = 3, namun di sheet DetailFaktur tidak ada satu pun baris dengan Baris = 3 sehingga tag <ListOfGoodService> terbentuk kosong.',
      },
      {
        title: 'Header kolom tidak lengkap atau berbeda ejaan',
        body: 'Mengubah nama kolom seperti IDTKUPenjual menjadi ID_TKU_Penjual menyebabkan elemen <SellerIDTKU> tidak terisi saat ekspor XML.',
      },
      {
        title: 'Sisa baris kosong hasil delete sebagian di Excel',
        body: 'Menekan tombol Backspace pada sel alih-alih Delete Row meninggalkan baris "bayangan" yang terbaca kosong oleh konverter makro maupun skrip sederhana.',
      },
    ],
    table: {
      headers: ['Bagian', 'Salah (Memicu Error)', 'Benar (Sesuai Skema)'],
      rows: [
        ['Nama Sheet', 'Sheet1 / "Faktur "', 'Faktur dan DetailFaktur'],
        ['Relasi Baris', 'Faktur Baris 4 tanpa item di DetailFaktur', 'Setiap Baris Faktur minimal punya 1 DetailFaktur'],
        ['Tag XML Root', '<TaxInvoice> tanpa <TIN> penjual', '<TaxInvoiceBulk><TIN>...</TIN><ListOfTaxInvoice>'],
        ['Kolom Wajib', 'JenisIDPembeli kosong', 'TIN / National ID / Passport / Other'],
        ['Isi Item Barang', '<ListOfGoodService /> kosong', 'Minimal satu blok <GoodService> lengkap'],
      ],
    },
    steps: [
      'Buka file Excel Anda lalu pastikan hanya terdapat dua tab data utama dengan nama persis "Faktur" dan "DetailFaktur" tanpa spasi tambahan.',
      'Cocokkan seluruh header baris pertama dengan template 2-sheet dari CekXML. Jangan menggabungkan (merge) sel pada baris header maupun baris data.',
      'Gunakan filter Excel pada kolom Baris untuk memastikan tidak ada nomor Baris ganda di sheet Faktur dan setiap Baris punya pasangan minimal satu item di DetailFaktur.',
      'Hapus baris kosong yang berada di tengah atau bagian bawah tabel menggunakan klik kanan lalu Delete Row agar tidak terbaca sebagai record kosong.',
      'Unggah file Excel tersebut ke validator CekXML. Perhatikan semua kode E_MISSING_SHEET, E_MISSING_COLUMN, E_NO_DETAIL, E_ORPHAN_DETAIL, dan E_REQUIRED hingga angka Error Kritis menjadi 0.',
      'Unduh ulang file XML yang dihasilkan oleh XMLBuilder (UTF-8 tanpa BOM) dan lakukan impor ulang ke portal Coretax.',
    ],
    extraSections: [
      {
        heading: 'Kebiasaan kerja agar error ini tidak berulang',
        paragraphs: [
          'Simpan satu file template master yang tidak pernah diedit struktur kolomnya. Setiap masa pajak, duplikasi file master tersebut lalu tempel data menggunakan Paste Special → Values. Cara ini mencegah masuknya format aneh, merged cell, atau perubahan nama kolom akibat rumus yang disalin dari ERP.',
          'Jika Anda memakai file XML keluaran sistem akuntansi pihak ketiga, cek apakah ada tag opsional yang dibuang seluruhnya. Pada beberapa kasus validasi ketat, keberadaan struktur tag kosong (misalnya <AddInfo></AddInfo>) lebih aman daripada menghilangkan tag tersebut dari blok <TaxInvoice>. Cek selalu pembaruan skema XSD terbaru pada dokumentasi resmi DJP.',
        ],
      },
    ],
    faq: [
      {
        q: 'Apakah error ini bisa muncul karena 1 baris dari 100 faktur?',
        a: 'Ya. Satu faktur yang kehilangan pasangan detail atau tag wajib dapat membuat proses parsing satu file XML gagal seluruhnya.',
      },
      {
        q: 'Apakah CekXML memperbaiki nama header kolom yang salah otomatis?',
        a: 'Tidak. CekXML sengaja menandainya sebagai error kritis agar Anda memperbaiki struktur template secara sadar sebelum mengekspor XML.',
      },
    ],
  },
  {
    slug: 'statement-canceled-odp-12040',
    title: 'Cara Mengatasi "Statement canceled / ODP-12040" Saat Upload Faktur XML di Coretax',
    metaTitle: 'Solusi Error Statement Canceled ODP-12040 Coretax | CekXML',
    description:
      'Langkah praktis menangani error timeout basis data Statement canceled dan ODP-12040 ketika mengunggah XML faktur pajak dalam jumlah besar.',
    category: 'Stabilitas Impor',
    errorMessage: 'ODP-12040: Statement canceled / Request timed out while processing XML.',
    intro: [
      'Kode ODP-12040 atau pesan "Statement canceled" berasal dari pembatalan perintah kueri di sisi basis data server ketika proses impor berjalan terlalu lama. Dalam praktik sehari-hari di tim pajak, error ini hampir tidak pernah disebabkan oleh salah ketik NPWP, melainkan kombinasi ukuran batch yang terlalu besar dan antrean beban portal yang sedang tinggi.',
      'Jika Anda memaksakan mengunggah ratusan hingga ribuan faktur dalam satu file XML saat jam sibuk akhir masa pajak, risiko transaksi terputus di tengah jalan meningkat drastis. Dampaknya bukan hanya gagal impor, tetapi Anda juga harus mengecek ulang apakah sebagian faktur sudah sempat tersimpan sebagai draf agar tidak terjadi duplikasi.',
    ],
    causes: [
      {
        title: 'Satu file XML memuat terlalu banyak faktur sekaligus',
        body: 'File yang terlalu besar memakan waktu validasi dan penulisan transaksi basis data yang melampaui batas timeout permintaan HTTP.',
      },
      {
        title: 'Impor dilakukan bersamaan pada jam puncak pelaporan',
        body: 'Menjelang batas waktu pelaporan SPT Masa PPN atau akhir bulan, antrean pemrosesan server biasanya jauh lebih padat daripada pagi hari.',
      },
      {
        title: 'Klik tombol impor atau refresh berulang kali',
        body: 'Menekan tombol upload dua kali saat layar masih memuat mengirim dua transaksi paralel yang saling bertabrakan dan memperbesar peluang pembatalan.',
      },
      {
        title: 'Koneksi internet kantor tidak stabil',
        body: 'Putusnya paket jaringan sesaat saat mengunggah file besar membuat sesi browser memutus koneksi sebelum server mengirim respons selesai.',
      },
    ],
    table: {
      headers: ['Kebiasaan Impor', 'Risiko Tinggi (ODP-12040)', 'Praktik Lebih Aman'],
      rows: [
        ['Ukuran batch', 'Menggabungkan seluruh faktur 1 bulan dalam 1 file', 'Pecah menjadi batch kecil (misalnya per 25–100 faktur sesuai kondisi portal)'],
        ['Waktu unggah', 'Saat jam sibuk siang/sore akhir masa', 'Coba pagi hari atau di luar jam puncak pelaporan'],
        ['Saat layar loading', 'Klik ulang atau refresh tab berkali-kali', 'Tunggu hingga selesai atau cek daftar draf dulu'],
        ['Validasi awal', 'Langsung unggah tanpa cek error lokal', 'Pastikan 0 error di CekXML sebelum masuk portal'],
      ],
    },
    steps: [
      'Jangan langsung mengunggah ulang file yang sama. Buka menu daftar Faktur Pajak Keluaran terlebih dahulu dan cek apakah sebagian faktur sudah masuk sebagai draf.',
      'Jika ada faktur yang sudah masuk, catat nomor Referensi terakhir yang berhasil agar tidak ikut terunggah dua kali pada percobaan berikutnya.',
      'Pecah file Excel Anda menjadi beberapa file batch yang lebih kecil sesuai praktik umum tim pajak. Berdasarkan pengalaman lapangan, ukuran batch yang lebih ramping jauh lebih tahan timeout; cek juga pengumuman resmi DJP bila terdapat batas ukuran file tertentu.',
      'Validasi setiap file batch secara lokal di CekXML sampai Error Kritis = 0 dan pastikan ukuran file XML hasil konversi tetap ringan.',
      'Lakukan impor satu batch pada satu waktu, tunggu respons server hingga tuntas, lalu verifikasi jumlah faktur masuk sebelum melanjutkan ke batch berikutnya.',
    ],
    extraSections: [
      {
        heading: 'Checklist sebelum menyalahkan format file',
        paragraphs: [
          'Apabila file XML yang sama pernah berhasil diimpor sebagian atau lolos validasi skema XSD tanpa pesan karakter ilegal, besar kemungkinan penyebab utamanya murni beban sistem atau ukuran batch. Memperkecil batch hampir selalu lebih cepat selesai daripada mencoba mengunggah ulang satu file besar lima kali berturut-turut.',
          'Gunakan koneksi internet kabel atau Wi-Fi kantor yang stabil serta hindari mengunggah lewat jaringan VPN yang sering berpindah server saat proses upload berlangsung.',
        ],
      },
    ],
    faq: [
      {
        q: 'Apakah memecah batch membuat nomor seri faktur bermasalah?',
        a: 'Umumnya tidak selama setiap faktur punya nomor Referensi unik untuk memudahkan pelacakan dan tidak ada faktur yang ikut diunggah dua kali.',
      },
      {
        q: 'Apakah ada angka batas resmi jumlah faktur per XML?',
        a: 'Kapasitas impor dapat menyesuaikan kebijakan dan pembaruan sistem. Selalu rujuk pengumuman terbaru di laman resmi DJP untuk batas teknis terkini.',
      },
    ],
  },
  {
    slug: 'karakter-ilegal-xml-coretax',
    title: 'Karakter Ilegal XML Coretax (&, <, >, ", \', dan Karakter Kontrol Tersembunyi)',
    metaTitle: 'Perbaiki Karakter Ilegal XML Coretax (&, <, >) | CekXML',
    description:
      'Cara mendeteksi dan membersihkan karakter khusus XML serta karakter kontrol tersembunyi hasil copy-paste Excel sebelum impor ke Coretax.',
    category: 'Encoding & Teks',
    errorMessage: 'An error occurred while parsing EntityName / Invalid character in XML document.',
    intro: [
      'Dokumen XML memiliki aturan sintaks yang jauh lebih ketat daripada lembar kerja Excel. Lima karakter biasa di dunia akuntansi — ampersand (&), tanda kurang dari (<), lebih dari (>), kutip ganda ("), dan apostrof (\') — punya arti khusus bagi parser XML. Satu saja nama perusahaan seperti "PT Maju & Jaya" ditulis mentah tanpa escaping ke dalam file XML akan langsung membuat seluruh dokumen rusak.',
      'Lebih sulit lagi dideteksi adalah karakter kontrol tak kasatmata (kode ASCII di bawah 0x20, seperti BEL 0x07, backspace, atau sisa line-break aneh) yang ikut terbawa saat tim admin menyalin alamat atau deskripsi barang dari PDF, email, WhatsApp, maupun sistem ERP lama.',
    ],
    causes: [
      {
        title: 'Penggunaan makro/VBA string concatenation',
        body: 'Skrip lama yang menggabungkan tag XML dengan tanda "&" di Excel biasanya tidak mengonversi karakter khusus menjadi entitas XML valid.',
      },
      {
        title: 'Copy-paste dari dokumen PDF atau aplikasi chat',
        body: 'Teks salinan sering membawa karakter spasi non-breaking (NBSP), tab tersembunyi, atau karakter kontrol yang tidak terlihat oleh mata di sel Excel.',
      },
      {
        title: 'Simbol spesifikasi barang/jasa',
        body: 'Deskripsi teknis seperti "Pipa < 2 inch & Baut 1/2\\"" langsung memutus struktur tag <Name> jika tidak di-escape.',
      },
      {
        title: 'Spasi ganda atau spasi di awal/akhir teks',
        body: 'Meskipun tidak selalu menggagalkan parsing XML, spasi berlebih membuat pencarian nama pembeli dan pencocokan referensi menjadi berantakan.',
      },
    ],
    table: {
      headers: ['Karakter di Excel', 'Salah (XML Mentah)', 'Benar (Hasil XMLBuilder)'],
      rows: [
        ['& (ampersand)', '<BuyerName>CV A & B</BuyerName>', '<BuyerName>CV A &amp; B</BuyerName>'],
        ['< (kurang dari)', '<Name>Kabel < 5m</Name>', '<Name>Kabel &lt; 5m</Name>'],
        ['> (lebih dari)', '<Name>Daya > 100W</Name>', '<Name>Daya &gt; 100W</Name>'],
        ['" (kutip ganda)', '<Name>Layar 24"</Name>', '<Name>Layar 24&quot;</Name>'],
        ['Kontrol 0x07 / NBSP', 'Teks tak terlihat merusak parser', 'Dihapus & dirapikan menjadi spasi tunggal'],
      ],
    },
    steps: [
      'Hindari merangkai file XML secara manual di Notepad atau dengan rumus CONCATENATE/TEXTJOIN di Excel.',
      'Unggah file Excel Anda ke CekXML. Mesin validasi akan memindai setiap kolom teks terhadap karakter kontrol (< 0x20), spasi berlebih, serta 5 karakter khusus XML.',
      'Jika muncul kode E_CONTROL_CHAR atau W_EXTRA_SPACE, klik tombol "Perbaiki Otomatis (Karakter, Spasi & Tanggal)" agar seluruh karakter tak kasatmata langsung dibersihkan.',
      'Untuk kode W_XML_SPECIAL (&, <, >, ", \'), Anda tidak perlu menghapus karakter tersebut dari nama resmi perusahaan. CekXML otomatis meng-escape-nya memakai XMLBuilder dari fast-xml-parser saat Preview dan Unduh XML.',
      'Pastikan file hasil akhir disimpan dalam UTF-8 tanpa BOM (Byte Order Mark) agar tidak muncul error "Data at the root level is invalid".',
    ],
    extraSections: [
      {
        heading: 'Mengapa file XML tanpa BOM itu penting?',
        paragraphs: [
          'Sebagian editor teks di Windows menambahkan tiga byte tersembunyi (EF BB BF) di awal file UTF-8 yang disebut BOM. Parser XML tertentu menolak file tersebut tepat di baris 1 kolom 1 karena tiga byte itu berada sebelum deklarasi <?xml version="1.0" encoding="utf-8"?>. Unduhan XML dari CekXML dijamin murni UTF-8 tanpa BOM.',
        ],
      },
    ],
    faq: [
      {
        q: 'Apakah nama perusahaan "PT Karya & Cipta" harus diubah menjadi "PT Karya dan Cipta"?',
        a: 'Tidak harus jika Anda membuat XML lewat CekXML. Tanda & akan di-escape otomatis menjadi &amp; sehingga sesuai standar XML dan tetap terbaca sebagai "&" saat diimpor.',
      },
      {
        q: 'Bisakah karakter kontrol terlihat di Excel biasa?',
        a: 'Hampir tidak bisa dengan mata telanjang. Itulah mengapa pemindaian byte/kode karakter secara otomatis jauh lebih andal daripada pengecekan manual.',
      },
    ],
  },
  {
    slug: 'format-tanggal-excel-xml-coretax',
    title: 'Memperbaiki Format Tanggal Excel (46388, DD/MM/YYYY) Menjadi YYYY-MM-DD untuk XML Coretax',
    metaTitle: 'Format Tanggal Excel ke XML Coretax (YYYY-MM-DD) | CekXML',
    description:
      'Mengapa tanggal Excel berubah jadi angka 46388 atau terbalik bulan-tanggal, dan cara mengubahnya ke format ISO YYYY-MM-DD yang aman untuk Coretax.',
    category: 'Tanggal & Angka',
    errorMessage: 'The string "46388" or "15/01/2027" is not a valid xs:date value.',
    intro: [
      'Salah satu kejutan paling umum saat membaca file Excel untuk keperluan pajak adalah kolom tanggal yang tampak rapi seperti "15/01/2027" ternyata tersimpan di dalam file sebagai angka serial 46402. Di balik layar, Excel menghitung tanggal sebagai jumlah hari sejak akhir Desember 1899 (epoch 1899-12-30).',
      'Selain masalah serial number, perbedaan Regional Settings komputer Windows juga kerap membalik hari dan bulan. Tanggal 5 Maret 2027 (05/03/2027 pada komputer format Indonesia) bisa terbaca sebagai 3 Mei 2027 pada komputer atau skrip berformat Amerika (MM/DD/YYYY). Untuk XML Coretax, format yang aman dan tidak ambigu adalah ISO 8601: YYYY-MM-DD.',
    ],
    causes: [
      {
        title: 'Sel bertipe Date/General menghasilkan angka serial',
        body: 'Contoh nyata: 1 Januari 2027 disimpan Excel sebagai angka 46388. Jika langsung ditarik tanpa konversi, XML berisi <TaxInvoiceDate>46388</TaxInvoiceDate> dan pasti ditolak.',
      },
      {
        title: 'Format DD/MM/YYYY belum diubah ke YYYY-MM-DD',
        body: 'Parser XML berbasis skema XSD hanya menerima pola empat digit tahun, dua digit bulan, dan dua digit hari dipisahkan tanda hubung.',
      },
      {
        title: 'Salah ketik tanggal yang tidak ada di kalender',
        body: 'Input seperti 31/02/2027 atau 29/02/2027 (bukan tahun kabisat) akan memicu kegagalan validasi tanggal.',
      },
      {
        title: 'Pergeseran satu hari karena zona waktu (UTC vs WIB)',
        body: 'Konversi serial tanggal yang memakai objek Date lokal tanpa UTC berisiko menggeser tanggal mundur satu hari di komputer dengan offset tertentu.',
      },
    ],
    table: {
      headers: ['Isi di Sel Excel', 'Masalah', 'Format Benar XML'],
      rows: [
        ['46388 (angka serial)', 'Tidak valid sebagai xs:date', '2027-01-01'],
        ['15/01/2027 (string)', 'Rawan tertukar DD/MM vs MM/DD', '2027-01-15'],
        ['15-01-2027', 'Urutan dan pemisah belum ISO', '2027-01-15'],
        ['31/02/2027', 'Tanggal tidak ada di kalender', 'Perbaiki ke tanggal valid'],
        ['2027-01-15 (Text)', 'Format sudah tepat', '2027-01-15'],
      ],
    },
    steps: [
      'Di Excel, jika ingin menulis tanggal langsung sebagai teks, ubah format kolom TanggalFaktur menjadi Text (@) sebelum mengetik, lalu isi dengan pola YYYY-MM-DD.',
      'Jika data sudah terlanjur berisi tanggal Excel atau format DD/MM/YYYY, Anda bisa memakai rumus bantu =TEXT(B2;"yyyy-mm-dd") lalu Paste Values (gunakan koma atau titik koma sesuai pengaturan Windows Anda).',
      'Atau lebih cepat: unggah file Excel apa adanya ke CekXML. Sistem otomatis mengenali angka serial Excel (contoh 46388 → 2027-01-01) dan pola DD/MM/YYYY dengan perhitungan UTC agar tidak bergeser satu hari.',
      'Klik tombol "Perbaiki Otomatis (Karakter, Spasi & Tanggal)" untuk mengonversi seluruh baris TanggalFaktur menjadi ISO YYYY-MM-DD.',
      'Periksa hasil konversi pada Preview XML untuk memastikan bulan dan tanggal sudah sesuai invoice asli, terutama untuk tanggal antara 01 sampai 12.',
    ],
    extraSections: [
      {
        heading: 'Waspada tanggal 01 sampai 12',
        paragraphs: [
          'Untuk tanggal seperti 15/01/2027, manusia maupun program langsung tahu 15 adalah hari karena tidak ada bulan ke-15. Sebaliknya, pada 04/05/2027 kedua angka bisa sah sebagai hari maupun bulan. Oleh sebab itu, biasakan selalu mengonfirmasi sampel tanggal di awal bulan setelah melakukan ekspor dari sistem akuntansi.',
        ],
      },
    ],
    faq: [
      {
        q: 'Mengapa 46388 berubah menjadi 2027-01-01?',
        a: 'Dalam sistem tanggal Excel Windows (1900 date system), hari ke-46388 dihitung dari titik acuan 30 Desember 1899 bertepatan dengan 1 Januari 2027.',
      },
      {
        q: 'Apakah CekXML menganggap 05/03/2027 sebagai 5 Maret atau 3 Mei?',
        a: 'CekXML memprioritaskan konvensi Indonesia (DD/MM/YYYY), sehingga 05/03/2027 diartikan sebagai 5 Maret 2027.',
      },
    ],
  },
  {
    slug: 'nitku-id-tku-cabang-coretax',
    title: 'Cara Mengisi NPWP 16 Digit & ID TKU (NITKU) 22 Digit Pusat/Cabang Tanpa Terpotong Excel',
    metaTitle: 'Format NPWP 16 Digit & ID TKU 22 Digit Coretax | CekXML',
    description:
      'Penjelasan struktur NITKU/ID TKU 22 digit pusat dan cabang, serta cara mencegah Excel memotong digit belakang atau mengubahnya jadi notasi ilmiah E+.',
    category: 'Identitas Wajib Pajak',
    errorMessage: 'BuyerTin must be 16 digits / SellerIDTKU or BuyerIDTKU invalid length (scientific notation E+).',
    intro: [
      'Salah satu jebakan paling mahal di Excel adalah batas presisi angka 15 digit. Begitu Anda mengetik NPWP 16 digit atau ID TKU (NITKU) 22 digit ke dalam sel bertipe General atau Number lalu menekan Enter, Excel akan membulatkan digit ke-16 dan seterusnya menjadi angka nol serta menampilkannya dalam notasi ilmiah seperti 3.18E+15.',
      'Lebih buruk lagi, apabila file Excel tersebut terlanjur disimpan dalam kondisi angka terpotong, digit asli yang hilang tidak bisa dipulihkan oleh program apa pun — termasuk CekXML. Oleh karena itu, semua kolom identitas wajib berformat Text (@) sejak sebelum data dimasukkan.',
    ],
    causes: [
      {
        title: 'Sel bertipe General atau Number memotong angka > 15 digit',
        body: 'NPWP memiliki 16 digit dan ID TKU memiliki 22 digit. Keduanya melewati batas presisi angka standar spreadsheet sehingga angka belakang otomatis berubah menjadi 000000.',
      },
      {
        title: 'Nol di depan (leading zero) hilang otomatis',
        body: 'Banyak NPWP diawali angka "0". Jika tidak disimpan sebagai teks, Excel membuang nol di depan sehingga panjangnya menyusut jadi 15 atau 14 digit.',
      },
      {
        title: 'Salah kombinasi NPWP 16 digit + 6 digit kode cabang',
        body: 'Struktur ID TKU/NITKU terdiri dari 16 digit NPWP diikuti 6 digit identitas tempat kegiatan usaha. Kantor pusat umumnya menggunakan akhiran 000000.',
      },
      {
        title: 'Membeli/menjual ke pihak non-TIN dengan format tercampur',
        body: 'Untuk pembeli yang menggunakan National ID (NIK), Paspor, atau Other, pengisian kolom NPWP dan ID TKU berbeda dengan pembeli ber-NPWP/TIN.',
      },
    ],
    table: {
      headers: ['Kolom', 'Salah (Terpotong Excel)', 'Benar (Format Text @)'],
      rows: [
        ['NPWPPembeli (TIN)', '3.18E+15 (Number)', '0317512345678901 (16 digit Text)'],
        ['IDTKUPenjual Pusat', '0012345678901234 (baru 16 digit)', '0012345678901234000000 (22 digit)'],
        ['IDTKUPembeli Cabang', '098765432109876500000 (21 digit)', '0987654321098765000001 (22 digit)'],
        ['Pembeli Non-TIN (NIK)', 'Kosong atau diisi NIK di NPWPPembeli', 'NPWP: 0000000000000000, IDTKU: 000000, NIK di NomorDokumenPembeli'],
        ['Nomor Dokumen NIK', '3.17E+15 (Number)', '3174011508900001 (Text)'],
      ],
    },
    steps: [
      'Di Excel, blok seluruh kolom IDTKUPenjual, NPWPPembeli, IDTKUPembeli, dan NomorDokumenPembeli sebelum menempel data, lalu ubah Number Format menjadi Text.',
      'Jika data sudah terlanjur berisi notasi ilmiah E+, jangan sekadar mengubah format sel ke Text karena angkanya sudah rusak. Ambil kembali NPWP/NITKU asli dari master pelanggan atau PDF faktur lalu ketik ulang dengan awalan tanda petik satu (\') bila perlu.',
      'Pastikan 16 digit pertama pada IDTKUPenjual sama dengan NPWP 16 digit penjual pada tag <TIN>, dan 16 digit pertama IDTKUPembeli sama dengan NPWPPembeli (untuk jenis ID TIN).',
      'Untuk kantor cabang, gunakan 6 digit kode TKU cabang resmi yang terdaftar pada profil wajib pajak lawan transaksi (bukan asal mengira-ngira angka 000001).',
      'Unggah ke CekXML untuk memastikan tidak ada kode E_SCI_NOTATION, E_ID_NUMERIC, maupun E_ID_LENGTH.',
    ],
    extraSections: [
      {
        heading: 'Mengapa file CSV sering merusak NPWP ketika dibuka double-click?',
        paragraphs: [
          'Membuka file CSV langsung dengan double-click membuat Excel otomatis menebak semua kolom angka panjang sebagai Number. Jika Anda menerima export ERP berupa CSV, gunakan menu Data → From Text/CSV lalu ubah tipe data kolom NPWP dan ID TKU menjadi Text sebelum menekan Load.',
        ],
      },
    ],
    faq: [
      {
        q: 'Apakah CekXML bisa mengembalikan angka NPWP yang sudah jadi 3.18E+15?',
        a: 'Tidak ada alat yang bisa menebak digit asli yang sudah dibuang Excel. CekXML menandainya sebagai error kritis dan melarang unduh XML sampai Anda memperbaikinya.',
      },
      {
        q: 'Jika kolom input TIN di atas saya kosongkan, dari mana nilai <TIN> diambil?',
        a: 'CekXML otomatis mengambil 16 digit pertama dari baris IDTKUPenjual 22 digit pertama yang valid di sheet Faktur.',
      },
    ],
  },
  {
    slug: 'pembulatan-dpp-ppn-coretax',
    title: 'Aturan Pembulatan DPP, DPP Nilai Lain (11/12), dan PPN 12% Kode Transaksi 04 di Coretax',
    metaTitle: 'Hitung DPP Nilai Lain 11/12 & PPN 12% Coretax | CekXML',
    description:
      'Cara menghindari selisih pembulatan DPP, OtherTaxBase (11/12), dan VAT (12%) untuk kode transaksi 04 serta format angka titik maksimal 2 desimal.',
    category: 'Perhitungan Pajak',
    errorMessage: 'VAT / OtherTaxBase calculation mismatch or invalid decimal separator.',
    intro: [
      'Banyak file XML ditolak bukan karena NPWP salah, melainkan perbedaan beberapa rupiah pada perhitungan DPP Nilai Lain (11/12) dan PPN 12%, atau karena angka ditulis memakai koma ribuan gaya Indonesia ("10.000.000,00") alih-alih format titik desimal XML ("10000000.00").',
      'Pada skema faktur kode transaksi 04 yang lazim menggunakan DPP Nilai Lain, nilai dasar pengenaan dihitung dari 11/12 × DPP lalu dikalikan tarif PPN 12%. Secara matematis hasilnya setara 11% efektif dari DPP, tetapi penulisan di dalam XML tetap wajib menampilkan ketiga angka tersebut secara konsisten per baris barang/jasa.',
    ],
    causes: [
      {
        title: 'Mengisi PPN 11% langsung tanpa menyesuaikan TarifPPN 12 dan DPPNilaiLain',
        body: 'Pada kode transaksi 04, <VATRate> diisi 12 dan <OtherTaxBase> diisi 11/12 × <TaxBase>. Menulis <VATRate> 11 akan memicu ketidaksesuaian validasi.',
      },
      {
        title: 'Tampilan Excel dibulatkan, nilai asli di sel punya 6 angka desimal',
        body: 'Misalnya 10.000.000 × 11 / 12 = 9166666.6666667. Tanpa fungsi ROUND(..., 2), akumulasi selisih pecahan di banyak baris bisa menyebabkan perbedaan beberapa rupiah.',
      },
      {
        title: 'Pemisah ribuan titik dan desimal koma masuk ke XML',
        body: 'Standar numerik XML (xs:decimal) melarang pemisah ribuan dan mewajibkan titik (.) sebagai satu-satunya pemisah desimal.',
      },
      {
        title: 'Selisih antara penjumlahan PPN per baris vs total invoice',
        body: 'Sebagian software invoice menghitung PPN dari total faktur, sedangkan struktur DetailFaktur Coretax menuntut PPN dihitung dan konsisten di tiap item <GoodService>.',
      },
    ],
    table: {
      headers: ['Komponen (DPP = 10.000.000)', 'Salah', 'Benar (Kode 04)'],
      rows: [
        ['TaxBase (DPP)', '10.000.000', '10000000.00'],
        ['OtherTaxBase (DPPNilaiLain)', '10000000.00', '9166666.67'],
        ['VATRate (TarifPPN)', '11', '12'],
        ['VAT (PPN)', '1200000.00 atau 1.100.000', '1100000.00'],
        ['Desimal', '9166666,67 (pakai koma)', '9166666.67 (pakai titik)'],
      ],
    },
    steps: [
      'Gunakan rumus Excel =ROUND(I2*11/12; 2) untuk kolom DPPNilaiLain pada transaksi kode 04 (sesuaikan titik koma atau koma dengan pengaturan Excel Anda).',
      'Isi kolom TarifPPN dengan angka 12 (tanpa simbol %) dan hitung kolom PPN memakai =ROUND(J2*12/100; 2).',
      'Periksa kolom DPP agar selaras dengan HargaSatuan × JumlahBarangJasa − TotalDiskon. Jika ada diskon faktur total, distribusikan proporsional per baris detail.',
      'Unggah file Excel ke CekXML. Validator otomatis mengecek kode E_DPP_LAIN_04, E_VAT_04, serta peringatan W_DPP_CALC dan W_NUMBER_TEXT.',
      'Saat mengekspor XML, CekXML memformat seluruh nilai uang tanpa pemisah ribuan, desimal titik, dan maksimal 2 angka di belakang koma.',
    ],
    extraSections: [
      {
        heading: 'Catatan ketentuan tarif dan kode transaksi',
        paragraphs: [
          'Aturan DPP Nilai Lain dan perlakuan tarif PPN dapat berubah mengikuti regulasi terbaru. Pastikan Anda memverifikasi klasifikasi kode transaksi 01 sampai 10 sesuai jenis barang/jasa yang diserahkan serta merujuk aturan resmi DJP terkini (termasuk PER-11/PJ/2025 beserta perubahannya jika ada).',
        ],
      },
    ],
    faq: [
      {
        q: 'Mengapa CekXML memberi toleransi selisih Rp1 pada pengecekan pembulatan?',
        a: 'Toleransi kecil sebesar 1 rupiah membantu mencegah peringatan palsu akibat perbedaan metode pembulatan setengah ke atas antar software akuntansi.',
      },
      {
        q: 'Apakah angka 1000.00 boleh ditulis di XML?',
        a: 'Boleh. Format numerik XML tanpa pemisah ribuan dengan maksimal dua angka desimal titik diterima dengan baik.',
      },
    ],
  },
  {
    slug: 'convert-excel-ke-xml-tanpa-exe',
    title: 'Cara Convert Excel ke XML Coretax Tanpa Install File .exe atau Makro Berbahaya',
    metaTitle: 'Convert Excel ke XML Coretax Tanpa .exe / Makro | CekXML',
    description:
      'Alternatif aman konversi Excel ke XML Faktur Pajak Keluaran langsung di browser tanpa file .exe, tanpa VBA makro, dan tanpa mengunggah data rahasia ke server.',
    category: 'Keamanan & Alur Kerja',
    errorMessage: 'Macro disabled / File .exe blocked by IT security / Antivirus warning.',
    intro: [
      'Di banyak perusahaan, departemen IT melarang keras karyawan menjalankan file .exe dari sumber tidak resmi atau mengaktifkan file Excel bermakro (.xlsm) karena risiko malware dan ransomware. Di sisi lain, mengunggah file Excel faktur pajak yang berisi NPWP, alamat, dan omzet seluruh klien ke situs konverter berbasis server menimbulkan kekhawatiran privasi data.',
      'CekXML dirancang untuk menjembatani kedua kebutuhan tersebut: seluruh proses membaca file .xlsx/.xls, memeriksa aturan validasi, membuat template baru, dan membentuk file XML berjalan 100% lokal di dalam browser menggunakan JavaScript client-side. Tidak ada instalasi aplikasi, tidak perlu izin administrator, dan tidak ada data yang keluar dari komputer Anda.',
    ],
    causes: [
      {
        title: 'Kebijakan keamanan kantor memblokir file .exe dan makro VBA',
        body: 'File converter berbasis desktop sering memicu peringatan Windows SmartScreen atau ditolak antivirus korporasi.',
      },
      {
        title: 'Ketergantungan versi Microsoft Excel atau LibreOffice',
        body: 'Beberapa file .xlsm hanya berjalan normal di Excel Windows tertentu dan gagal di MacBook, Linux, atau browser.',
      },
      {
        title: 'Kekhawatiran kebocoran data penjualan dan NPWP pelanggan',
        body: 'Konverter online yang mengirim file ke backend berisiko menyimpan data transaksi sensitif di server pihak ketiga.',
      },
      {
        title: 'Kebutuhan bekerja saat koneksi internet lambat',
        body: 'Konverter online biasa langsung macet ketika internet terputus di tengah persiapan pelaporan bulanan.',
      },
    ],
    table: {
      headers: ['Aspek', 'File .exe / Makro / Upload Server', 'CekXML (Browser Client-Side)'],
      rows: [
        ['Instalasi', 'Perlu download program & izin admin', 'Cukup buka di browser modern'],
        ['Risiko keamanan', 'Makro bisa diblokir antivirus', 'Tidak ada kode makro atau installer'],
        ['Privasi data faktur', 'Berisiko tersimpan jika diunggah ke server', 'Zero upload — diproses di memori lokal'],
        ['Sistem operasi', 'Sering khusus Windows', 'Jalan di Windows, Mac, Linux, hingga HP'],
        ['Mode offline', 'Sering gagal tanpa internet', 'PWA offline-first setelah kunjungan pertama'],
      ],
    },
    steps: [
      'Buka CekXML sekali saat terhubung internet agar aset halaman dan service worker tersimpan di browser Anda.',
      'Jika ingin memastikan benar-benar tidak ada unggahan jaringan, Anda bahkan dapat mematikan Wi-Fi (mode pesawat) lalu tetap mengunggah file Excel dan mengekspor XML.',
      'Klik "Unduh Template Excel (.xlsx)" jika belum punya format 2 sheet, lalu salin data faktur Anda ke tab Faktur dan DetailFaktur.',
      'Seret file Excel ke area unggah CekXML, perbaiki semua error yang muncul, lalu klik "Unduh File .xml (UTF-8 tanpa BOM)".',
      'File hasil ekspor tersimpan langsung di folder Downloads komputer Anda dan siap diimpor ke portal Coretax.',
    ],
    extraSections: [
      {
        heading: 'Cara memverifikasi sendiri bahwa file tidak dikirim ke mana pun',
        paragraphs: [
          'Buka DevTools di browser (tekan F12), pindah ke tab Network, lalu seret file Excel Anda ke CekXML. Anda akan melihat tidak ada satu pun permintaan HTTP eksternal (0 request) yang dikirim saat membaca file, memvalidasi, memperbaiki otomatis, maupun mengunduh XML.',
          'Karena aplikasi ini statis tanpa backend dan tanpa database, tidak ada akun pengguna maupun server API yang mampu menampung data pajak Anda.',
        ],
      },
    ],
    faq: [
      {
        q: 'Apakah data faktur tersimpan di localStorage browser?',
        a: 'Tidak. Seluruh data hanya berada di memori tab browser selama halaman dibuka dan langsung hilang begitu tab ditutup atau di-refresh.',
      },
      {
        q: 'Bisa dijalankan lewat ponsel atau tablet?',
        a: 'Bisa untuk inspeksi cepat dan unduh template, meski untuk pengeditan tabel Excel besar tetap paling nyaman menggunakan layar desktop.',
      },
    ],
  },
  {
    slug: 'skema-replace-pembetulan-spt',
    title: 'Perbedaan Impor Ulang XML, Faktur Pengganti, dan Pembetulan SPT pada Coretax',
    metaTitle: 'Impor Ulang XML vs Faktur Pengganti Coretax | CekXML',
    description:
      'Panduan praktis memahami perbedaan mengimpor ulang XML draf, menerbitkan faktur pengganti, dan pembetulan SPT Masa PPN agar tidak salah langkah.',
    category: 'Alur Pelaporan',
    errorMessage: 'Duplicate reference / Tax invoice already approved / SPT period status mismatch.',
    intro: [
      'Salah memilih langkah ketika menemukan kesalahan pada faktur pajak bisa merepotkan rekonsiliasi satu masa penuh. Di praktik lapangan, banyak tim masih menyamakan antara memperbaiki file XML sebelum faktur disetujui dengan mekanisme Faktur Pengganti atau Pembetulan SPT Masa PPN.',
      'Ketiga tindakan tersebut berlaku pada tahap yang berbeda dalam siklus hidup faktur pajak. Karena detail teknis dan label tombol pada portal Coretax dapat diperbarui DJP dari waktu ke waktu, gunakan penjelasan di bawah ini sebagai peta konsep awal dan selalu konfirmasi langkah final ke aturan resmi DJP atau konsultan pajak perusahaan Anda.',
    ],
    causes: [
      {
        title: 'Mengimpor ulang XML setelah faktur sudah disetujui (approved)',
        body: 'Faktur yang sudah terbit dan memperoleh persetujuan tidak bisa ditimpa begitu saja lewat impor XML normal. Tindakan koreksi biasanya melalui mekanisme penggantian atau pembatalan sesuai ketentuan.',
      },
      {
        title: 'Menyamakan draf gagal impor dengan faktur terbit',
        body: 'Jika XML masih berstatus draf atau ditolak saat impor, Anda cukup memperbaiki file Excel/XML lokal dan mengunggah ulang bagian yang belum masuk.',
      },
      {
        title: 'Tidak mencatat nomor Referensi internal',
        body: 'Tanpa Referensi unik per invoice, sulit membedakan mana transaksi yang sudah masuk sebagai draf dan mana yang perlu diunggah ulang.',
      },
      {
        title: 'Perbedaan antara perubahan data faktur dan pembetulan SPT',
        body: 'Mengganti faktur pada masa pajak yang SPT-nya sudah dilaporkan umumnya berdampak pada kewajiban pembetulan SPT Masa PPN terkait.',
      },
    ],
    table: {
      headers: ['Kondisi Faktur', 'Tindakan Keliru', 'Arah Tindakan Umum'],
      rows: [
        ['Belum diimpor / ditolak validasi', 'Langsung buat faktur pengganti', 'Perbaiki Excel/XML di CekXML lalu impor ulang'],
        ['Masih berstatus draf', 'Hapus semua lalu upload ganda', 'Edit/hapus draf terkait, pastikan tidak duplikat'],
        ['Sudah disetujui, ada salah nilai/data', 'Impor ulang sebagai faktur Normal baru', 'Gunakan mekanisme penggantian/pembatalan sesuai aturan DJP'],
        ['SPT Masa PPN sudah dilapor', 'Ubah data tanpa cek SPT', 'Konsultasikan dampak pembetulan SPT Masa PPN'],
      ],
    },
    steps: [
      'Cek terlebih dahulu status faktur yang ingin dikoreksi di portal Coretax: apakah gagal impor, masih draf, sudah disetujui (approved), atau sudah masuk pelaporan SPT.',
      'Jika statusnya gagal impor (ditolak sebelum menjadi draf), cukup perbaiki sumber Excel Anda, validasi ulang di CekXML hingga 0 error, lalu impor kembali.',
      'Jika sebagian faktur dalam satu batch sudah masuk sebagai draf, pisahkan baris yang belum masuk ke file batch baru memakai kolom Referensi sebagai pembeda.',
      'Jika faktur sudah disetujui dan memiliki kesalahan nilai, identitas pembeli, atau tanggal, jangan mengimpor ulang sebagai faktur baru agar tidak tercatat ganda — ikuti mekanisme faktur pengganti atau pembatalan di portal.',
      'Untuk koreksi yang melintasi batas periode pelaporan atau melibatkan SPT yang sudah disampaikan, lakukan review bersama konsultan pajak atau merujuk ketentuan terbaru PER-11/PJ/2025 beserta pembaruannya di situs resmi DJP.',
    ],
    extraSections: [
      {
        heading: 'Batasan tanggung jawab alat bantu',
        paragraphs: [
          'CekXML berfokus membantu menyiapkan dan memvalidasi file XML Faktur Pajak Keluaran sebelum diunggah. Untuk keputusan substansi perpajakan seperti penentuan masa pajak penggantian, sanksi administrasi, atau penyusunan pembetulan SPT Masa PPN, selalu rujuk regulasi resmi Direktorat Jenderal Pajak dan diskusikan dengan konsultan pajak terdaftar.',
        ],
      },
    ],
    faq: [
      {
        q: 'Apakah CekXML bisa membuat XML Faktur Pengganti langsung?',
        a: 'CekXML mendukung struktur umum XML Faktur Pajak Keluaran dengan JenisFaktur standar (umumnya Normal). Untuk skenario penggantian/replace spesifik pada portal terbaru, selalu verifikasi aturan skema resmi DJP sebelum impor.',
      },
      {
        q: 'Mengapa kolom Referensi sangat disarankan diisi?',
        a: 'Nomor Referensi internal membantu Anda melacak invoice mana yang sudah berhasil masuk dan mencegah pengunggahan ganda saat harus memecah batch.',
      },
    ],
  },
];

export function getGuideBySlug(slug: string): Guide | undefined {
  return GUIDES.find((g) => g.slug === slug);
}

export function countGuideWords(guide: Guide): number {
  const parts: string[] = [
    guide.title,
    guide.description,
    guide.errorMessage,
    ...guide.intro,
    ...guide.causes.flatMap((c) => [c.title, c.body]),
    ...guide.table.headers,
    ...guide.table.rows.flat(),
    ...guide.steps,
    ...guide.extraSections.flatMap((s) => [s.heading, ...s.paragraphs]),
    ...guide.faq.flatMap((f) => [f.q, f.a]),
  ];
  return parts
    .join(' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}
