[English](README.md) · **Bahasa Indonesia**

# Pohon Flamboyan 3D

Model 3D interaktif pohon flamboyan (*Delonix regia*) yang dibuat dengan three.js. Berawal dari kenangan masa kecil
bermain di bawah pohon flamboyan.

**Coba langsung:** https://olkimolly.github.io/flamboyant/ (pilih bahasa **ID** di bawah judul, atau buka
https://olkimolly.github.io/flamboyant/#lang=id)

![Pohon flamboyan berbunga merah lebat saat senja](og-image.jpg)

## Fitur

- **Putar 360°** dan zoom dari seluruh pohon sampai ke satu bunga; daun dan bunga berubah menjadi model 3D detail
  saat dilihat dari dekat.
- **Siklus 24 jam** dengan matahari, bulan, dan bintang, serta **time-lapse** (satu hari atau sepanjang tahun).
- **Tiga musim:** berbunga, berdaun, dan meranggas (kemarau).
- **Cuaca:** cerah, berawan, dan hujan, lengkap dengan permukaan basah, genangan, dan riak air.
- **Simulasi pertumbuhan:** lihat pohon tumbuh dari biji, kecambah, dan pohon muda sampai dewasa dan berbunga.
- **Mode jalan:** berjalan di bawah pohon dengan sudut pandang orang pertama (keyboard dan mouse, atau joystick di HP),
  dengan pilihan tinggi mata anak-anak.
- **Ayunan ban** (nyalakan di Pengaturan) yang bisa dinaiki di mode jalan.
- Angin, kelopak berguguran, kupu-kupu, burung, kunang-kunang, lampu taman di malam hari, dan suara alam yang disintesis.
- **Tur sinematik**, **panel info** berisi fakta alam, dan kartu penjelasan untuk tiap bagian pohon yang diklik.
- **Ambil gambar** resolusi tinggi, **tautan** yang menyimpan tampilan persis, pengaturan kualitas grafis dan batas frame rate, dan
  tampilan yang nyaman di HP.
- **Dua bahasa:** English (bawaan) dan Bahasa Indonesia.

### Kontrol

| Aksi | Komputer | HP |
|---|---|---|
| Putar / zoom | seret / scroll | seret / cubit |
| Info bagian pohon | klik | ketuk |
| Mode jalan | W A S D atau tombol panah, Shift untuk berlari, seret untuk menoleh | joystick, seret untuk menoleh |
| Naik ayunan (mode jalan) | E untuk naik/turun, W mengayun lebih tinggi, S mengerem | tombol di layar + joystick |
| Ambil gambar | P | tombol Foto |
| Keluar tur / mode jalan | Esc | tombol di layar |

## Menjalankan di komputer sendiri

Buka lewat server web (mis. WAMP): `http://localhost/flamboyant/`.
Membuka `index.html` langsung dari disk (`file://`) tidak akan berjalan, karena browser tidak mengizinkan modul
JavaScript dimuat dari `file://`. Semua file ada di folder ini (termasuk three.js), jadi tidak perlu koneksi internet;
font judul dari Google Fonts bersifat opsional dan diganti font cadangan saat offline.

## Struktur

```
index.html        kerangka halaman: kanvas, bar kontrol, panel pengaturan & info, import map three.js
css/style.css     semua gaya tampilan
favicon.svg       ikon tab browser
og-image.jpg      gambar pratinjau tautan (1200×630)
js/               modul ES, dimuat berurutan oleh main.js
vendor/three/     three.js r160 (MIT): build + addon yang dipakai saja
```

| Modul | Isi |
|---|---|
| `core.js` | renderer, adegan, kamera & kontrol orbit, angka acak berbenih, keadaan bersama `S`, elemen DOM bersama |
| `i18n.js` | dua bahasa: kamus, penerapan ke halaman, pilihan bahasa |
| `textures.js` | tekstur yang digambar di kanvas (kulit batang, rumput, daun, bunga, kelopak) |
| `sky.js` | langit, awan, bintang & bulan, cahaya matahari/bulan, environment map, siklus 24 jam, lapisan cuaca |
| `ground.js` | tanah, rumput 3D, tanah gundul di bawah pohon, detail jarak dekat, genangan, bangku |
| `wind.js` | fungsi lenturan angin bersama (shader) + material bayangan yang ikut bergoyang |
| `foliage.js` | material & geometri: batang, bidang daun/bunga, bunga 3D, kuncup, polong |
| `leaves3d.js` | daun 3D & bunga 3D di dekat kamera (LOD) |
| `petals.js` | kelopak/daun yang sedang berjatuhan |
| `tree.js` | pembentukan pohon prosedural, cahaya di dalam tajuk, musim |
| `creatures.js` | kupu-kupu, burung, kunang-kunang |
| `weather.js` | hujan (butiran, percikan, permukaan basah) & time-lapse |
| `ambience.js` | lampu taman bola yang menyala saat gelap, pendar & ngengat |
| `audio.js` | suara alam yang disintesis (Web Audio) |
| `camera.js` | sudut kamera awal & animasi reset |
| `growth.js` | simulasi pertumbuhan: usia pohon, ukuran, biji, kamera yang mengikuti, animasi "Tumbuhkan" |
| `ui.js` | tombol, panel pengaturan, panel & kartu info, keadaan di URL |
| `tour.js` | tur sinematik |
| `swing.js` | ayunan ban (lewat Pengaturan): tempat gantung otomatis, bandul, derit tali |
| `walk.js` | jalan-jalan orang pertama: keyboard/seret, joystick di HP, tinggi mata anak-anak, bunyi langkah, naik ayunan |
| `post.js` | efek kamera: AO, depth of field, bloom, vignette, tone mapping |
| `quality.js` | kualitas grafis, batas frame rate & pemantau FPS |
| `screenshot.js` | ambil gambar PNG resolusi tinggi |
| `main.js` | titik masuk: memuat modul berurutan, membaca URL, menjalankan putaran animasi |

### Bahasa

- Teks halaman di `index.html` ditulis dalam bahasa Inggris dan diberi atribut `data-i18n` (teks), `data-i18n-html`
  (teks dengan markup), atau `data-i18n-attr` (atribut). Terjemahan bahasa Indonesia ada di `js/i18n.js`, bersama teks
  buatan JavaScript (kartu, keterangan tur, label, pesan) dalam kedua bahasa.
- Isi panel info ditulis dua kali per bagian (`data-lang="en"` / `data-lang="id"`); CSS menampilkan yang sesuai
  `<html lang>`.
- Bahasa diambil dari URL (`#…&lang=id`), lalu dari pilihan terakhir pengunjung, selain itu English.
- Menambah bahasa: tambahkan kamus di `js/i18n.js`, masukkan ke `LANGS`, tambahkan blok `data-lang` di panel info, dan
  tombol dengan `data-setlang`.

### three.js

`vendor/three/` berisi salinan paket npm `three@0.160.0`, hanya file yang dipakai: `build/three.module.min.js` dan di
`examples/jsm/`: `controls/OrbitControls.js`, `utils/BufferGeometryUtils.js`,
`postprocessing/{Pass,OutputPass,UnrealBloomPass}.js`, `shaders/{CopyShader,LuminosityHighPassShader,OutputShader}.js`.
Lisensinya di `vendor/three/LICENSE`. Bila memakai addon baru, salin juga file addon itu beserta file yang diimpornya.

### Publikasi (GitHub Pages) & pratinjau tautan

- Situs dilayani GitHub Pages langsung dari branch `main` (folder root); setiap `git push` ke `main` otomatis
  memperbarui situs dalam ±1 menit. File `.nojekyll` membuat GitHub menyajikan file apa adanya.
- `index.html` berisi tag Open Graph & Twitter Card, sehingga tautan yang dibagikan (WhatsApp, Telegram, Facebook, X,
  LinkedIn, Discord) tampil dengan judul, deskripsi, dan gambar `og-image.jpg`. Bila alamat situs berubah, perbarui juga
  URL di tag `og:url`, `og:image`, `twitter:image`, dan `canonical`.

### Aturan dependensi

- Setiap modul hanya mengimpor modul yang ada **di atasnya** dalam tabel (tidak ada impor melingkar). `main.js`
  mengimpor semuanya berurutan, jadi urutan eksekusi selalu sama.
- Nilai yang diubah dari beberapa modul (musim, cuaca, kualitas, dll.) disimpan di objek `S` di `core.js`, karena
  variabel hasil impor di modul ES tidak boleh diubah langsung.
- Fungsi milik modul di bawah tidak dipanggil dari modul di atasnya; bila perlu, modul bawah yang memasang sendiri
  pendengarnya (contoh: tombol & tombol Esc tur ada di `tour.js`, dan modul mendaftarkan `onLang()` untuk memperbarui
  teksnya sendiri saat bahasa diganti).
