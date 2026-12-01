// Dua bahasa (English bawaan, Bahasa Indonesia): kamus, penerapan ke halaman, dan pilihan bahasa.
//
// - Teks di index.html ditulis dalam bahasa Inggris dan diberi atribut:
//     data-i18n="kunci"        → textContent
//     data-i18n-html="kunci"   → innerHTML (untuk teks dengan <em>/<strong>)
//     data-i18n-attr="title:kunci;aria-label:kunci2" → atribut
//   Versi Inggrisnya diambil langsung dari halaman saat dimuat, jadi kamus `en` di bawah hanya berisi teks
//   yang dibuat oleh JavaScript.
// - Isi panel info ditulis dua kali (data-lang="en" / "id"); CSS menampilkan yang sesuai <html lang>.
// - Bahasa dipilih dari URL (#…&lang=id), lalu dari pilihan terakhir di browser, selain itu English.
// - Modul lain memakai t('kunci') dan mendaftarkan onLang(fn) untuk memperbarui teks buatannya sendiri.

const en = {
  title: 'Flamboyant Tree 3D',
  // tahap pertumbuhan
  'stage.seed': 'Seed', 'stage.seed.d': 'A hard seed on the ground. After soaking up water it swells and its coat cracks open.',
  'stage.sprout': 'Sprout', 'stage.sprout.d': 'The seed has just germinated: a small stem with its first leaves.',
  'stage.seedling': 'Seedling', 'stage.seedling.d': 'A young seedling: a slender stem with a few compound leaves.',
  'stage.sapling': 'Sapling', 'stage.sapling.d': 'The trunk grows taller and starts to branch; leaves grow along the branches.',
  'stage.young': 'Young tree', 'stage.young.d': 'The umbrella crown takes shape; the first flowers appear, then pods.',
  'stage.mature': 'Mature', 'stage.mature.d': 'A mature tree: wide crown, blooming profusely every season.',
  // label & pesan
  'wind.calm': 'Calm', 'wind.breeze': 'Breeze', 'wind.strong': 'Windy', 'wind.storm': 'Storm',
  'tl.fast': '{v} h/s', 'tl.slow': '1 h/{v} s',
  'q.autoOf': 'Auto ({q})',
  'toast.grow': 'The tree grows from seed to maturity (±45 seconds)',
  'toast.link': 'Link copied — paste it to share this view',
  'toast.linkManual': 'Copy the link from the browser address bar',
  'toast.shot': 'Picture saved: {name} ({w}×{h})', 'toast.shotFail': 'Could not save the picture',
  'grow.start': 'Grow from seed', 'grow.pause': 'Pause growth',
  'play.start': 'Start time-lapse', 'play.stop': 'Stop time-lapse',
  'hint.touch': 'Drag to rotate · pinch to zoom · tap the tree for info',
  'walk.hint.desk': 'W A S D / arrow keys to walk · Shift to run · drag to look around',
  'walk.hint.touch': 'Move the joystick to walk · drag the screen to look around',
  'walk.ride.desk': 'W / up arrow: swing higher · S: brake · E: get off',
  'walk.ride.touch': 'Push the joystick forward to swing higher, back to brake',
  'swing.on': 'Get on the swing', 'swing.off': 'Get off the swing',
  'shot.file': 'flamboyant-{season}-at-{time}', 'season.file.bloom': 'bloom', 'season.file.leafy': 'green', 'season.file.dry': 'leaf-fall',
  // kartu info bagian pohon
  'part.flower': 'Flamboyant flower',
  'part.flower.d': 'Four spreading red-orange petals and one upright “standard” petal, white-yellow with red streaks. The flowers grow in clusters at the branch tips.',
  'part.bud': 'Flower bud',
  'part.bud.d': 'Dark red buds at the tip of each flower cluster. Within a cluster the flowers open one after another, so the blooming season lasts for weeks.',
  'part.leaf': 'Bipinnate compound leaf',
  'part.leaf.d': 'One leaf (30–50 cm) has 20–40 pairs of pinnae, each with 10–20 pairs of tiny leaflets — which is why the crown looks soft and feathery.',
  'part.leafDry': 'Leaves about to fall',
  'part.leafDry.d': 'In a long dry season the leaflets turn yellow and drop. The tree saves water by shedding its leaves until the rains return.',
  'part.pod': 'Seed pod',
  'part.pod.d': 'A flat, woody pod 30–60 cm long holding about 18–45 hard seeds. Green when young, then dark brown to almost black, splitting in two when ripe.',
  'part.seed': 'Flamboyant seed',
  'part.seed.d': 'An oblong seed about 2 cm long, hard and mottled brown. Its thick coat keeps water out, so in nature a seed can wait a long time before it germinates.',
  'part.cotyledon': 'Seed leaves (cotyledons)',
  'part.cotyledon.d': 'The first two thick, rounded leaves. They hold food reserves from the seed for the sprout and drop once the true compound leaves have grown.',
  'part.bark': 'Trunk & branches',
  'part.bark.d': 'Smooth grey-brown bark with a flared base and buttress roots. The branches spread out to form a wide umbrella-shaped crown.',
  'part.ground': 'Fallen petals',
  'part.ground.d': 'Fallen petals spread a red carpet under the crown — a classic sight when the flamboyant is in full bloom.',
  'part.groundDry': 'Dry leaf litter',
  'part.groundDry.d': 'Leaflets shed in the dry season cover the ground under the tree and slowly break down into organic matter.',
  'part.groundFlower': 'Fallen flowers',
  'part.groundFlower.d': 'Whole flowers often drop too. Their thin petals soon wilt and darken on the grass.',
  'part.butterfly': 'Butterflies',
  'part.butterfly.d': 'Flamboyant flowers attract butterflies, bees and nectar-feeding birds looking for nectar.',
  'part.swing': 'Tire swing',
  'part.swing.d': 'An old tire hung by a rope from a strong branch — a classic toy under a shade tree. Switch to Walk mode, go up to the swing and climb on!',
  'part.bird': 'Small bird',
  'part.bird.d': 'The dense crown gives small birds a place to perch and take shelter.',
  // tur sinematik
  'tour.open': 'Flamboyant', 'tour.open.d': 'Delonix regia — a shade tree from Madagascar',
  'tour.crown': 'Umbrella crown', 'tour.crown.d': 'Often wider than it is tall — a favourite shade tree for parks and roadsides.',
  'tour.fast': 'A fast grower', 'tour.fast.d': 'A young flamboyant shoots upward quickly before its crown spreads out like an umbrella.',
  'tour.flowers': 'Flowers', 'tour.flowers.d': 'Four red-orange petals and one white “standard” petal streaked with red.',
  'tour.lastFlowers': 'The last flowers', 'tour.lastFlowers.d': 'After the blooming season only a few flower clusters remain.',
  'tour.leafFall': 'Leaf-fall', 'tour.leafFall.d': 'In a long dry season the leaves turn yellow and drop to save water.',
  'tour.leaves': 'Compound leaves', 'tour.leaves.d': 'Each leaf holds dozens of pairs of pinnae with tiny leaflets — soft as a feather.',
  'tour.pods': 'Seed pods', 'tour.pods.d': 'Flat and woody, 30–60 cm long, holding a dozen to several dozen hard seeds.',
  'tour.shade': 'In the shade', 'tour.shade.d': 'Dappled light filters through the fine leaflets.',
  'tour.youngTrunk': 'A young trunk', 'tour.youngTrunk.d': 'The trunk is still slender; with age it thickens and forms buttress roots.',
  'tour.carpet': 'A carpet of petals', 'tour.carpet.d': 'Fallen petals and flowers spread red across the grass.',
  'tour.litter': 'Dry-season litter', 'tour.litter.d': 'Dry leaflets cover the ground beneath the tree.',
  'tour.roots': 'Buttress roots', 'tour.roots.d': 'The base of the trunk flares out, with roots showing at the surface.',
  'tour.end': 'Flamboyant', 'tour.end.d': 'Press Esc at any time to explore on your own.',
};

const id = {
  title: 'Pohon Flamboyan 3D',
  // halaman (versi Inggrisnya ada di index.html)
  loader: 'Menumbuhkan pohon…',
  'brand.title': 'Flamboyan', 'brand.sub': '<em>Delonix regia</em> · model 3D interaktif',
  hint: 'Seret untuk memutar 360° · scroll / cubit untuk zoom · klik bagian pohon untuk info',
  'bar.aria': 'Kontrol utama',
  'rotate.title': 'Putar otomatis', 'rotate.lbl': 'Putar',
  'play.title': 'Time-lapse: waktu berjalan sendiri',
  'time.lbl': 'Waktu', 'time.aria': 'Jam',
  'season.aria': 'Musim', 'season.bloom': 'Berbunga', 'season.leafy': 'Berdaun', 'season.dry': 'Meranggas',
  'tour.title': 'Tur sinematik: kamera berjalan sendiri (Esc untuk keluar)', 'tour.aria': 'Tur sinematik', 'tour.lbl': 'Tur', 'tour.short': 'Tur',
  'walk.title': 'Jalan-jalan di bawah pohon (sudut pandang orang pertama)', 'walk.aria': 'Jalan-jalan', 'walk.lbl': 'Jalan', 'walk.short': 'Jalan',
  'fx.title': 'Efek kamera: bayangan halus, latar kabur saat melihat dari dekat, pendar cahaya', 'fx.aria': 'Efek kamera', 'fx.lbl': 'Efek kamera', 'fx.short': 'Efek',
  'sound.title': 'Suara alam: angin, kicau burung, jangkrik', 'sound.aria': 'Suara alam', 'sound.lbl': 'Suara', 'sound.short': 'Suara',
  'shot.title': 'Simpan tampilan saat ini sebagai gambar PNG (tombol P)', 'shot.aria': 'Ambil gambar', 'shot.lbl': 'Ambil gambar', 'shot.short': 'Foto',
  'settings.aria': 'Pengaturan', 'settings.lbl': 'Pengaturan', 'settings.short': 'Atur', 'settings.h2': 'Pengaturan', 'settings.close': 'Tutup pengaturan',
  'info.aria': 'Tentang pohon flamboyan', 'info.h2': 'Flamboyan <em>Delonix regia</em>', 'info.close': 'Tutup info',
  'toc.aria': 'Isi', 'toc.kenal': 'Kenalan', 'toc.batang': 'Batang', 'toc.daun': 'Daun', 'toc.bunga': 'Bunga', 'toc.polong': 'Polong',
  'toc.musim': 'Musim', 'toc.satwa': 'Satwa', 'toc.tumbuh': 'Tumbuh', 'toc.tanam': 'Menanam', 'toc.kenangan': 'Kenangan',
  'info.tip': 'Klik bagian pohon — bunga, daun, polong, batang, kupu-kupu, atau burung — untuk penjelasan singkat.',
  'info.sources': 'Sumber:',
  'tour.exit': 'Keluar tur (Esc)',
  'walk.eye': 'Mata anak-anak', 'walk.eye.title': 'Lihat dari ketinggian mata anak-anak (±1,1 m)', 'walk.exit': 'Selesai jalan',
  'card.close': 'Tutup', 'card.more': 'Baca selengkapnya',
  'about.lbl': 'Tentang pohon flamboyan', 'about.btn': 'Info pohon',
  'age.lbl': 'Usia pohon', 'age.grow.title': 'Tumbuhkan dari biji hingga dewasa',
  'weather.lbl': 'Cuaca', 'weather.clear': 'Cerah', 'weather.cloudy': 'Berawan', 'weather.rain': 'Hujan',
  'tl.day': 'Satu hari', 'tl.year': 'Sepanjang tahun', 'tl.speed': 'Kecepatan time-lapse',
  'rotate.speed': 'Kecepatan putar', 'wind.lbl': 'Angin',
  'petals.lbl': 'Guguran kelopak/daun', 'life.lbl': 'Kupu-kupu, burung & kunang-kunang', 'swing.lbl': 'Ayunan ban',
  'vol.lbl': 'Volume suara', 'q.lbl': 'Kualitas grafis', 'q.auto': 'Otomatis', 'q.low': 'Rendah', 'q.med': 'Sedang', 'q.high': 'Tinggi',
  'fpsCap.lbl': 'Batas frame rate', 'fpsCap.max': 'Tanpa batas',
  'fpsCap.tip': 'Batas yang lebih rendah meringankan kerja kartu grafis dan menghemat baterai. Browser tidak pernah melebihi refresh rate monitor.',
  'perf.lbl': 'Performa','act.new': 'Pohon baru', 'act.reset': 'Reset kamera', 'act.link': 'Salin tautan',
  // tahap pertumbuhan
  'stage.seed': 'Biji', 'stage.seed.d': 'Biji keras di atas tanah. Setelah menyerap air, biji membengkak dan kulitnya merekah.',
  'stage.sprout': 'Kecambah', 'stage.sprout.d': 'Biji baru berkecambah: batang kecil dengan daun pertama.',
  'stage.seedling': 'Semai', 'stage.seedling.d': 'Bibit muda: batang ramping dengan beberapa daun majemuk.',
  'stage.sapling': 'Pohon muda', 'stage.sapling.d': 'Batang memanjang dan mulai bercabang; daun tumbuh di sepanjang cabang.',
  'stage.young': 'Remaja', 'stage.young.d': 'Tajuk payung terbentuk; bunga pertama muncul, lalu polong.',
  'stage.mature': 'Dewasa', 'stage.mature.d': 'Pohon dewasa: tajuk lebar, berbunga lebat setiap musim.',
  // label & pesan
  'wind.calm': 'Tenang', 'wind.breeze': 'Sepoi', 'wind.strong': 'Kencang', 'wind.storm': 'Badai',
  'tl.fast': '{v} jam/dtk', 'tl.slow': '1 jam/{v} dtk',
  'q.autoOf': 'Otomatis ({q})',
  'toast.grow': 'Pohon tumbuh dari biji hingga dewasa (±45 detik)',
  'toast.link': 'Tautan disalin — tempel untuk membagikan tampilan ini',
  'toast.linkManual': 'Salin tautan dari kolom alamat browser',
  'toast.shot': 'Gambar tersimpan: {name} ({w}×{h})', 'toast.shotFail': 'Gagal menyimpan gambar',
  'grow.start': 'Tumbuhkan dari biji', 'grow.pause': 'Jeda pertumbuhan',
  'play.start': 'Jalankan time-lapse', 'play.stop': 'Hentikan time-lapse',
  'hint.touch': 'Geser untuk memutar · cubit untuk zoom · ketuk pohon untuk info',
  'walk.hint.desk': 'W A S D / tombol panah untuk berjalan · Shift untuk berlari · seret untuk menoleh',
  'walk.hint.touch': 'Geser joystick untuk berjalan · seret layar untuk menoleh',
  'walk.ride.desk': 'W / panah atas: mengayun lebih tinggi · S: mengerem · E: turun',
  'walk.ride.touch': 'Dorong joystick ke depan untuk mengayun, ke belakang untuk mengerem',
  'swing.on': 'Naik ayunan', 'swing.off': 'Turun ayunan',
  'shot.file': 'flamboyan-{season}-pukul-{time}', 'season.file.bloom': 'berbunga', 'season.file.leafy': 'berdaun', 'season.file.dry': 'meranggas',
  // kartu info bagian pohon
  'part.flower': 'Bunga flamboyan',
  'part.flower.d': 'Empat kelopak merah-jingga yang membentang dan satu kelopak “bendera” putih-kekuningan bergaris merah. Bunga tersusun dalam karangan di ujung ranting.',
  'part.bud': 'Kuncup bunga',
  'part.bud.d': 'Kuncup merah tua di ujung karangan bunga. Dalam satu karangan, bunga mekar bergiliran sehingga masa berbunga berlangsung berminggu-minggu.',
  'part.leaf': 'Daun majemuk menyirip ganda',
  'part.leaf.d': 'Satu daun (30–50 cm) terdiri dari 20–40 pasang sirip, masing-masing berisi 10–20 pasang anak daun kecil — karena itu tajuknya tampak lembut seperti bulu.',
  'part.leafDry': 'Daun menjelang gugur',
  'part.leafDry.d': 'Saat kemarau panjang, anak-anak daun menguning lalu berguguran. Pohon menghemat air dengan meranggas sampai hujan kembali datang.',
  'part.pod': 'Polong biji',
  'part.pod.d': 'Polong pipih berkayu sepanjang 30–60 cm berisi sekitar 18–45 biji keras. Hijau saat muda, lalu cokelat tua hampir hitam dan terbelah dua ketika matang.',
  'part.seed': 'Biji flamboyan',
  'part.seed.d': 'Biji lonjong sekitar 2 cm, keras dan belang cokelat. Kulitnya tebal dan sulit ditembus air, sehingga di alam biji bisa lama menunggu sebelum berkecambah.',
  'part.cotyledon': 'Daun lembaga (kotiledon)',
  'part.cotyledon.d': 'Dua daun pertama yang tebal dan membulat. Isinya cadangan makanan dari biji untuk kecambah, dan gugur setelah daun majemuk sejati tumbuh.',
  'part.bark': 'Batang & cabang',
  'part.bark.d': 'Kulit batang halus abu-kecokelatan dengan pangkal yang melebar dan akar banir. Cabang-cabangnya menyebar membentuk tajuk payung yang lebar.',
  'part.ground': 'Kelopak yang gugur',
  'part.ground.d': 'Kelopak yang berguguran menghampar merah di bawah tajuk — pemandangan khas saat flamboyan berbunga lebat.',
  'part.groundDry': 'Serasah daun kering',
  'part.groundDry.d': 'Anak-anak daun yang gugur saat kemarau menutupi tanah di bawah pohon dan perlahan terurai menjadi bahan organik.',
  'part.groundFlower': 'Bunga yang gugur',
  'part.groundFlower.d': 'Bunga utuh juga sering jatuh. Kelopaknya yang tipis cepat layu dan menghitam di atas rumput.',
  'part.butterfly': 'Kupu-kupu',
  'part.butterfly.d': 'Bunga flamboyan menarik kupu-kupu, lebah, dan burung pengisap madu yang datang mencari nektar.',
  'part.swing': 'Ayunan ban',
  'part.swing.d': 'Ban bekas yang digantung dengan tali di dahan yang kuat — mainan klasik di bawah pohon peneduh. Masuk ke mode Jalan, dekati ayunan, lalu naik!',
  'part.bird': 'Burung kecil',
  'part.bird.d': 'Tajuk yang rimbun menjadi tempat hinggap dan berteduh burung-burung kecil.',
  // tur sinematik
  'tour.open': 'Flamboyan', 'tour.open.d': 'Delonix regia — pohon peneduh dari Madagaskar',
  'tour.crown': 'Tajuk payung', 'tour.crown.d': 'Sering lebih lebar daripada tingginya — peneduh favorit di taman dan tepi jalan.',
  'tour.fast': 'Tumbuh cepat', 'tour.fast.d': 'Flamboyan muda tumbuh cepat ke atas sebelum tajuknya melebar seperti payung.',
  'tour.flowers': 'Bunga', 'tour.flowers.d': 'Empat kelopak merah-jingga dan satu kelopak “bendera” putih bergaris merah.',
  'tour.lastFlowers': 'Sisa bunga', 'tour.lastFlowers.d': 'Selepas musim berbunga, hanya beberapa karangan bunga yang masih bertahan.',
  'tour.leafFall': 'Meranggas', 'tour.leafFall.d': 'Saat kemarau panjang, daun menguning lalu gugur untuk menghemat air.',
  'tour.leaves': 'Daun majemuk', 'tour.leaves.d': 'Satu daun berisi puluhan pasang sirip dengan anak daun kecil — lembut seperti bulu.',
  'tour.pods': 'Polong biji', 'tour.pods.d': 'Pipih dan berkayu, 30–60 cm, berisi belasan hingga puluhan biji keras.',
  'tour.shade': 'Di bawah naungan', 'tour.shade.d': 'Cahaya menembus berbintik di sela-sela anak daun yang halus.',
  'tour.youngTrunk': 'Batang muda', 'tour.youngTrunk.d': 'Batangnya masih ramping; seiring bertambah usia ia menebal dan membentuk akar banir.',
  'tour.carpet': 'Hamparan kelopak', 'tour.carpet.d': 'Kelopak dan bunga yang gugur menghampar merah di atas rumput.',
  'tour.litter': 'Serasah kemarau', 'tour.litter.d': 'Anak-anak daun kering menutupi tanah di bawah pohon.',
  'tour.roots': 'Akar banir', 'tour.roots.d': 'Pangkal batang melebar dengan akar yang menonjol di permukaan tanah.',
  'tour.end': 'Flamboyan', 'tour.end.d': 'Tekan Esc kapan saja untuk kembali menjelajah sendiri.',
};

const DICT = { en, id };
export const LANGS = ['en', 'id'];
export const i18n = { lang: 'en' };
const listeners = [];
export const onLang = fn => { listeners.push(fn); };

// t('kunci', { nama: nilai }) → teks dalam bahasa aktif (cadangan: English, lalu kuncinya sendiri)
export function t(key, vars) {
  let s = DICT[i18n.lang][key] ?? en[key] ?? key;
  if (vars) for (const k in vars) s = s.replace('{' + k + '}', vars[k]);
  return s;
}

// versi Inggris teks halaman diambil dari index.html (sekali, sebelum diganti)
const ATTR_SPEC = el => el.getAttribute('data-i18n-attr').split(';').map(p => p.split(':'));
for (const el of document.querySelectorAll('[data-i18n]')) en[el.dataset.i18n] ??= el.textContent;
for (const el of document.querySelectorAll('[data-i18n-html]')) en[el.dataset.i18nHtml] ??= el.innerHTML;
for (const el of document.querySelectorAll('[data-i18n-attr]'))
  for (const [attr, key] of ATTR_SPEC(el)) en[key] ??= el.getAttribute(attr);

function apply() {
  document.documentElement.lang = i18n.lang;
  document.title = t('title');
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of document.querySelectorAll('[data-i18n-html]')) el.innerHTML = t(el.dataset.i18nHtml);
  for (const el of document.querySelectorAll('[data-i18n-attr]'))
    for (const [attr, key] of ATTR_SPEC(el)) el.setAttribute(attr, t(key));
  for (const b of document.querySelectorAll('[data-setlang]')) {
    const on = b.dataset.setlang === i18n.lang;
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
  }
}
export function setLang(code) {
  if (!LANGS.includes(code)) code = 'en';
  i18n.lang = code;
  try { localStorage.setItem('flamboyant-lang', code); } catch { /* penyimpanan browser tidak tersedia */ }
  apply();
  for (const fn of listeners) fn(code);
}
// bahasa awal: URL → pilihan terakhir → English
{
  const fromUrl = new URLSearchParams(location.hash.slice(1)).get('lang');
  let saved = null;
  try { saved = localStorage.getItem('flamboyant-lang'); } catch { /* abaikan */ }
  i18n.lang = LANGS.includes(fromUrl) ? fromUrl : LANGS.includes(saved) ? saved : 'en';
  apply();
}
for (const b of document.querySelectorAll('[data-setlang]')) b.addEventListener('click', () => setLang(b.dataset.setlang));
