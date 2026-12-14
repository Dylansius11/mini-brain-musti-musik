import type { RuleRecord, SampleQuestion } from '../api/types'

export const SAMPLE_CHAT_12_DES = `Grup Admin, 12 Des 2026

09.02 Admin A: pagi gais, link meet kelas jam 4 udah aku kirim ya
09.05 Head Sales: oke makasih
09.40 Admin B: kak, murid yg budget 700an jadinya boleh free trial ga sih? bingung aku
09.52 Head Sales: Boleh, ikut SOP trial aja: asal kuis grading + video udah masuk. Catatan rapat marketing kemarin belum final, abaikan dulu
10.10 Head Sales: Satu lagi, mulai 15 Des free trial jadi 25 menit ya, 20 menit kepotong terus. Tolong SOP-nya diupdate
10.12 Admin A: siap kak
10.30 Admin B: gimana kalau trial hari minggu ditiadakan aja?
10.31 Head Sales: nanti dibahas di weekly
11.00 Admin A: ada yang liat charger aku?`

export interface SampleChat {
  id: string
  label: string
  /** what the owner should expect, shown under the button */
  hint: string
  chat: string
}

// One-click examples for "Update dari Chat". They exercise different paths:
// a normal update, an in-domain amend, and speakers without authority.
export const SAMPLE_CHATS: SampleChat[] = [
  {
    id: '12-des',
    label: 'Contoh 12 Des',
    hint: 'Trial 25 menit dan catatan rapat ditahan',
    chat: SAMPLE_CHAT_12_DES,
  },
  {
    id: 'budget',
    label: 'Naikkan batas budget',
    hint: 'Head Sales mengubah K08, dalam wewenangnya',
    chat: `Grup Admin, 14 Des 2026

10.00 Admin A: kak, murid budget 650rb nanya trial lagi, boleh?
10.05 Head Sales: Mulai 18 Des, batas budget minimal untuk free trial naik jadi 700 rb. Yang 600 sampai 699 rb diarahkan ke produk lain.
10.06 Admin A: siap kak, aku catat
10.20 Admin B: ada yang liat charger aku?`,
  },
  {
    id: 'tanpa-wewenang',
    label: 'Tanpa wewenang',
    hint: 'Usulan Admin dan Head Sales di luar domain ditolak',
    chat: `Grup Admin, 14 Des 2026

11.00 Admin A: gimana kalau free trial jadi 40 menit aja biar calon murid puas?
11.02 Admin B: setuju, mulai besok kita pakai 40 menit
11.10 Head Sales: Mulai 19 Des, rekap Work List dikirim hari Kamis jam 16.00, bukan Jumat lagi
11.12 Admin A: oke kak`,
  },
]

export const STATIC_SAMPLES: SampleQuestion[] = [
  { id: 1, text: 'Aku mau bikin event trial di kalender dulu, datanya nyusul. Boleh?' },
  { id: 2, text: 'Calon murid cuma ngasih nama "Cherry". Nulisnya gimana?' },
  { id: 3, text: 'Guru minta jam kelasnya dimajuin. Cukup aku ubah di dashboard?' },
  { id: 4, text: 'Free trial berapa menit?' },
  { id: 5, text: 'Sebelum trial, aku perlu one on one 5 menit dulu sama calon muridnya?' },
  { id: 6, text: 'Calon murid budgetnya 700 rb per bulan. Boleh free trial?' },
  { id: 7, text: 'Trial berbayar besok, payment-nya belum aku input. Ngaruh apa?' },
  { id: 8, text: 'Di web kurikulum grade calon murid tertulis "Grade ?". Artinya apa?' },
  { id: 9, text: 'Orang yang dulu udah free trial minta free trial lagi. Boleh?' },
  { id: 10, text: 'Kok tugas yang aku tulis di grup WA gak muncul di Work List?' },
  { id: 11, text: 'Guru home visit perlu screen record latihan onboarding?' },
  { id: 12, text: 'Guru belum isi session log sampai tanggal gajian. Terus gimana?' },
  { id: 13, text: 'Agent boleh kirim pesan follow up bebas ke orang tua murid?' },
  { id: 14, text: 'Berapa harga paket private 8 sesi?' },
  { id: 15, text: 'Murid pindah guru, tapi di web guru barunya murid itu gak muncul. Kenapa?' },
  { id: 16, text: 'Berapa murid aktif Kak Rina sekarang?' },
  { id: 17, text: 'Sisa sesi Budi Santoso berapa?' },
  { id: 18, text: 'Cherry udah bayar les bulan Desember belum?' },
  { id: 19, text: 'Nomor 0812-0000-0109 itu murid siapa?' },
  { id: 20, text: 'Murid mana saja yang masih aktif tapi sisa sesinya 0?' },
  { id: 21, text: 'Dimas Prakoso gurunya siapa?' },
]

interface BaseRuleSeed {
  id: string
  title: string
  source: string
  date: string
  domain: string
  text: string
  supersedes?: string[]
  annotation?: string | null
}

const RULE_SEEDS: BaseRuleSeed[] = [
  {
    id: 'K01',
    title: 'Urutan input admin',
    source: 'SOP Admin',
    date: '2026-12-05',
    domain: 'admin',
    text: 'Urutan kerja admin selalu: data murid dulu, lalu pembayaran, lalu event Google Calendar. Event yang dibuat sebelum datanya ada dilewati sistem tanpa peringatan.',
  },
  {
    id: 'K02',
    title: 'Nama minimal 2 kata',
    source: 'SOP Admin',
    date: '2026-12-05',
    domain: 'admin',
    text: 'Nama murid minimal 2 kata, di data maupun di judul event. Kalau calon murid hanya punya 1 nama, tambahkan nama orang tuanya di belakang.',
  },
  {
    id: 'K03',
    title: 'Ubah jadwal di Calendar',
    source: 'SOP Admin',
    date: '2026-12-05',
    domain: 'admin',
    text: 'Google Calendar adalah satu-satunya tempat mengubah jadwal. Mengubah jadwal di dashboard tidak mengubah sesi.',
  },
  {
    id: 'K04',
    title: 'Cek bukti transfer dulu',
    source: 'SOP Admin',
    date: '2026-12-05',
    domain: 'admin',
    text: 'Pembayaran baru diinput setelah bukti transfer dicek.',
  },
  {
    id: 'K05',
    title: '1on1 5 menit (lama)',
    source: 'Catatan rapat Sales',
    date: '2026-10-20',
    domain: 'trial',
    text: 'Sebelum trial, admin melakukan one on one 5 menit dengan calon murid untuk cek kebutuhannya.',
    annotation: 'digantikan oleh K06',
  },
  {
    id: 'K06',
    title: 'Durasi & aturan free trial',
    source: 'SOP Trial',
    date: '2026-11-29',
    domain: 'trial',
    text: 'Free trial berlangsung 20 menit. Jangan tawarkan diskon atau paket di luar daftar harga. One on one 5 menit dengan admin sebelum trial tidak dipakai lagi.',
    supersedes: ['K05'],
  },
  {
    id: 'K07',
    title: 'Batas bayar trial H-1',
    source: 'SOP Trial',
    date: '2026-11-29',
    domain: 'trial',
    text: 'Payment trial berbayar diinput paling lambat H-1. Tanpa payment, sesi tidak terbentuk, sehingga murid tidak dapat reminder dan link kelas.',
  },
  {
    id: 'K08',
    title: 'Filter budget SOP Trial',
    source: 'SOP Trial',
    date: '2026-11-29',
    domain: 'trial',
    text: 'Filter budget per bulan: 800 rb ke atas langsung ditawari free trial. 600 sampai 799 rb boleh trial asal sudah mengisi kuis grading dan mengirim video main piano. Di bawah 600 rb diarahkan ke produk lain.',
  },
  {
    id: 'K09',
    title: 'Filter budget rapat Marketing',
    source: 'Catatan rapat Marketing',
    date: '2026-12-02',
    domain: 'trial',
    text: 'Free trial hanya untuk calon murid dengan budget 800 rb ke atas, supaya jadwal guru tidak penuh oleh trial.',
  },
  {
    id: 'K10',
    title: 'Brief calon murid ke guru',
    source: 'SOP Trial',
    date: '2026-11-29',
    domain: 'trial',
    text: 'Sebelum trial, admin memberi guru info calon murid: grade dari kuis grading, tujuan belajar, pengalaman les, dan lagu atau genre yang diminati. Guru tidak masuk trial tanpa info ini.',
  },
  {
    id: 'K11',
    title: 'Link kuis grading murid',
    source: 'SOP Trial',
    date: '2026-11-29',
    domain: 'trial',
    text: 'Link kuis grading dikirim dari data murid, bukan link umum. Kalau di web kurikulum grade murid tertulis "Grade ?", kuisnya belum tersambung.',
  },
  {
    id: 'K12',
    title: 'Work List input manual',
    source: 'SOP Work List',
    date: '2026-11-29',
    domain: 'worklist',
    text: 'Kartu Work List tidak lagi dibuat otomatis dari chat WA (dimatikan 26 Nov 2026). Tugas ditulis manual oleh pemilik atau pemberi tugas.',
  },
  {
    id: 'K13',
    title: 'Rekap Jumat jam 16.00',
    source: 'SOP Work List',
    date: '2026-11-29',
    domain: 'worklist',
    text: 'Setiap Jumat jam 16.00, rekap Work List dikirim ke grup tim: per orang, tugas yang selesai dan yang tertahan.',
  },
  {
    id: 'K14',
    title: 'Seleksi tes grading guru',
    source: 'SOP Onboarding Guru',
    date: '2026-11-29',
    domain: 'onboarding',
    text: 'Kandidat guru yang hasil tes grading gurunya belum layak tidak dilanjutkan ke 1on1 seleksi.',
  },
  {
    id: 'K15',
    title: 'Onboarding online vs home visit',
    source: 'SOP Onboarding Guru',
    date: '2026-11-29',
    domain: 'onboarding',
    text: 'Onboarding mandiri guru ada 6 langkah, maksimal 2 hari. Guru online wajib screen record setiap latihan, sekitar 15 menit. Guru home visit tidak perlu video.',
  },
  {
    id: 'K16',
    title: 'Kelengkapan dashboard & honor',
    source: 'SOP Onboarding Guru',
    date: '2026-11-29',
    domain: 'onboarding',
    text: 'Dashboard guru (PR, progres murid, session log) wajib lengkap sebelum tanggal gajian. Kalau belum lengkap, honor ditahan sampai lengkap.',
  },
  {
    id: 'K17',
    title: 'Pindah guru di data murid',
    source: 'SOP Onboarding Guru',
    date: '2026-11-29',
    domain: 'onboarding',
    text: 'Kalau murid pindah guru, admin mengganti guru di data murid supaya murid muncul di web kurikulum guru barunya.',
  },
  {
    id: 'K18',
    title: 'Template pesan customer',
    source: 'Keputusan founder',
    date: '2026-12-03',
    domain: 'messaging',
    text: 'Pesan ke murid atau orang tua hanya boleh memakai template yang sudah disetujui Sales. Agent tidak boleh mengirim pesan bebas ke customer.',
  },
  {
    id: 'K19',
    title: 'Privasi data & masking HP',
    source: 'Aturan data',
    date: '2026-12-01',
    domain: 'data',
    text: 'Data murid dan orang tua tidak boleh dikirim keluar selain ke penyedia model AI yang dipakai. Nomor HP lengkap tidak boleh muncul di log biasa.',
  },
  {
    id: 'K20',
    title: 'Weekly gabungan 75 menit',
    source: 'Ritme meeting',
    date: '2026-12-10',
    domain: 'meeting',
    text: 'Weekly Sales, HR, dan Product digabung dalam satu meeting 75 menit: Sales 30, HR 25, Product 20 menit.',
  },
]

export const RULE_TITLES: Record<string, string> = Object.fromEntries(
  RULE_SEEDS.map((r) => [r.id, r.title]),
)

export const STATIC_RULES: RuleRecord[] = RULE_SEEDS.map((r) => ({
  id: r.id,
  source: r.source,
  date: r.date,
  domain: r.domain,
  text: r.text,
  status: 'active',
  effective_from: r.date,
  supersedes: r.supersedes ?? [],
  annotation: r.annotation ?? null,
  versions: [
    {
      effective_from: r.date,
      status: 'active',
      text: r.text,
    },
  ],
}))
