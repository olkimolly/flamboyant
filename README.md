# Pohon Flamboyan 3D

Model 3D interaktif pohon flamboyan (*Delonix regia*) dengan three.js: bisa diputar 360°, siklus waktu
24 jam, tiga musim, simulasi pertumbuhan dari biji, cuaca hujan, angin, makhluk kecil, suara alam, panel info edukasi, dan tur sinematik.

**Coba langsung:** https://olkimolly.github.io/flamboyant/

## Menjalankan

Buka lewat server web (mis. WAMP): `http://localhost/flamboyant/`.
Membuka `index.html` langsung dari disk (`file://`) tidak akan berjalan, karena browser tidak
mengizinkan modul JavaScript dimuat dari `file://`. Semua file ada di folder ini (termasuk three.js),
jadi tidak perlu koneksi internet. Font judul dari Google Fonts bersifat opsional: tanpa internet,
browser memakai font cadangan.

## Struktur

```
index.html        kerangka halaman: kanvas, bar kontrol, panel pengaturan & info, import map three.js
css/style.css     semua gaya tampilan
favicon.svg       ikon tab browser
og-image.jpg      gambar pratinjau tautan (1200×630)
js/               modul ES, dimuat berurutan oleh main.js
vendor/three/     three.js r160 (MIT): build + addon yang dipakai saja
```

### three.js lokal

`vendor/three/` berisi salinan dari paket npm `three@0.160.0`, hanya file yang dipakai:
`build/three.module.min.js` dan di `examples/jsm/`: `controls/OrbitControls.js`,
`utils/BufferGeometryUtils.js`, `postprocessing/{Pass,OutputPass,UnrealBloomPass}.js`,
`shaders/{CopyShader,LuminosityHighPassShader,OutputShader}.js`. Lisensinya di `vendor/three/LICENSE`.
Bila memakai addon baru, salin juga file addon itu beserta file yang diimpornya.

| Modul | Isi |
|---|---|
| `core.js` | renderer, adegan, kamera & kontrol orbit, angka acak berbenih, keadaan bersama `S`, elemen DOM bersama |
| `textures.js` | tekstur yang digambar di kanvas (kulit batang, rumput, daun, bunga, kelopak) |
| `sky.js` | langit, awan, bintang & bulan, cahaya matahari/bulan, environment map, siklus 24 jam, lapisan cuaca |
| `ground.js` | tanah, rumput 3D, tanah gundul di bawah pohon, bangku |
| `wind.js` | fungsi lenturan angin bersama (shader) + material bayangan yang ikut bergoyang |
| `foliage.js` | material & geometri: batang, bidang daun/bunga, bunga 3D, kuncup, polong |
| `leaves3d.js` | daun majemuk 3D di dekat kamera (LOD) |
| `petals.js` | kelopak/daun yang sedang berjatuhan |
| `tree.js` | pembentukan pohon prosedural, cahaya di dalam tajuk, musim |
| `creatures.js` | kupu-kupu, burung, kunang-kunang |
| `weather.js` | hujan (butiran, percikan, permukaan basah) & time-lapse |
| `ambience.js` | suasana: lampu taman bola yang menyala saat gelap, pendar & ngengat |
| `audio.js` | suara alam yang disintesis (Web Audio) |
| `camera.js` | sudut kamera awal & animasi reset |
| `growth.js` | simulasi pertumbuhan: usia pohon, ukuran, kamera yang mengikuti, animasi "Tumbuhkan" |
| `ui.js` | tombol, panel pengaturan, panel & kartu info, keadaan di URL |
| `tour.js` | tur sinematik |
| `swing.js` | ayunan ban (lewat Pengaturan): tempat gantung otomatis, bandul, derit tali |
| `walk.js` | jalan-jalan orang pertama: keyboard/seret, joystick di HP, tinggi mata anak-anak, bunyi langkah |
| `post.js` | efek kamera: AO, depth of field, bloom, vignette, tone mapping |
| `quality.js` | kualitas grafis & pemantau FPS |
| `screenshot.js` | ambil gambar PNG resolusi tinggi |
| `main.js` | titik masuk: memuat modul berurutan, membaca URL, menjalankan putaran animasi |

### Publikasi (GitHub Pages) & pratinjau tautan

- Situs dilayani GitHub Pages langsung dari branch `main` (folder root); setiap `git push` ke `main`
  otomatis memperbarui situs dalam ±1 menit. File `.nojekyll` membuat GitHub menyajikan file apa adanya.
- `index.html` berisi tag Open Graph & Twitter Card, sehingga tautan yang dibagikan (WhatsApp, Telegram,
  Facebook, X, LinkedIn, Discord) tampil dengan judul, deskripsi, dan gambar `og-image.jpg` (1200×630).
  Bila alamat situs berubah, perbarui juga URL di tag `og:url`, `og:image`, `twitter:image`, dan `canonical`.
- `favicon.svg`: ikon tab browser berbentuk bunga flamboyan.

### Aturan dependensi

- Setiap modul hanya mengimpor modul yang ada **di atasnya** dalam tabel (tidak ada impor melingkar).
  `main.js` mengimpor semuanya berurutan, jadi urutan eksekusi selalu sama.
- Nilai yang diubah dari beberapa modul (musim, cuaca, kualitas, dll.) disimpan di objek `S` di `core.js`,
  karena variabel hasil impor di modul ES tidak boleh diubah langsung.
- Fungsi milik modul di bawah tidak dipanggil dari modul di atasnya; bila perlu, modul bawah yang
  memasang sendiri pendengarnya (contoh: tombol & tombol Esc tur ada di `tour.js`).
