# Otak Mini Musti Musik

Sistem tanya jawab kecil untuk tim Musti Musik. Ia menjawab dari 20 aturan (K01 sampai K20) dan dua tabel data yang sengaja berantakan (murid dan pembayaran), menyebut sumbernya, berkata **tidak tahu** kalau memang tidak ada jawabannya, berkata **konflik** kalau dua aturan bertentangan, menyebut **kemungkinan** kalau datanya ambigu, dan hanya mengubah aturan **setelah manusia menyetujui** usulan dari chat.

Semua data fiktif. Dibuat untuk seleksi AI Engineer.

## Jalankan (lokal)

Prasyarat: Python 3.12 dengan [`uv`](https://docs.astral.sh/uv/), Node 20+ dengan `pnpm`.

```bash
cp .env.example .env            # isi GROQ_API_KEY (dan GROQ_API_KEY_FALLBACK bila ada)
uv sync
pnpm --dir web install
pnpm --dir web build            # hasilnya web/dist, dilayani FastAPI
uv run brain serve              # http://localhost:8000
```

Mode pengembangan UI dengan hot reload: jalankan `uv run brain serve` di satu terminal dan `pnpm --dir web dev` di terminal lain, lalu buka http://localhost:5173 (`/api` di-proxy ke port 8000). Tanpa backend, tambahkan `?mock=1` pada URL untuk melihat UI dengan data contoh (diberi spanduk "Data contoh").

Perintah lain:

| Perintah | Fungsi |
|---|---|
| `uv run brain ask "Free trial berapa menit?"` | satu pertanyaan dari terminal |
| `uv run brain eval --profiles strong,alt --runs 3` | mengukur akurasi 21 pertanyaan, 3 kali jalan per model |
| `uv run brain eval --after-approval` | memeriksa jawaban mana yang berubah setelah usulan disetujui |
| `uv run brain table` | mencetak tabel hasil |
| `uv run pytest -q` | tes (tanpa jaringan) |

## Cara kerjanya

```mermaid
flowchart LR
  Q["pertanyaan + tanggal"] --> A["agen (model dari models.yaml)"]
  A -->|alat| D["lapisan data: bersihkan + cocokkan murid, pembayaran"]
  A -->|baca| R["aturan: seed + versi yang disetujui"]
  A --> V["validasi skema jawaban"]
  V --> OUT["jawaban + sumber"]
  C["potongan chat"] --> X["pengekstrak usulan"] --> P[("usulan menunggu")]
  P --> H{"manusia setuju?"}
  H -->|ya| O["versi aturan baru"] --> RE["hitung ulang jawaban terdampak"]
```

**Retrieval: kode membersihkan, model menalar.** Tabel murid dan pembayaran tidak pernah diserahkan mentah ke model. Kode menormalkan nomor telepon (`+62 812-0000-0102`, `62-812-0000-0109`, `0812 0000 0104` menjadi satu bentuk), menyatukan ejaan guru (`rina s`, `Rina S.`, `kak rina` menjadi Rina Susanti), menyeragamkan status (`aktif`, `Aktif`, `AKTIF`) dan tanggal, lalu mencocokkan nama dengan skor. Model hanya memanggil alat sempit (`find_students`, `find_payments`) dan menalar dari hasil kecil yang terstruktur. Alasannya:

- Hitungan dan pencarian nomor harus eksak. Model yang membaca 22 baris mentah bisa salah hitung atau salah ambil baris; fungsi tidak.
- Dua murid bernama sama (Budi Santoso) atau dua "Cherry" tidak boleh dipilih diam-diam. Pencocok mengembalikan semua kandidat dan menandai `ambiguous`, jadi jawabannya menyebut keduanya.
- Pembayaran sering atas nama orang tua. Pencocok memberi skor dan alasan (nama di berita transfer, nama belakang sama), dan tidak pernah menganggap nominal sebagai harga.
- Nomor HP penuh tidak masuk log (K19): semua keluaran dan log memakai bentuk samar `0812****0109`.

**Aturan bukan bagian dari prompt.** 20 aturan dibaca dari `data/rules.yaml` saat pertanyaan masuk, lengkap dengan tanggal berlaku dan versi. Prompt sistem generik dan tidak berisi satu pun fakta perusahaan. Dengan 20 aturan (sekitar 1.500 token) semuanya dimasukkan ke konteks, sehingga konflik seperti K08 vs K09 terdeteksi karena model melihat keduanya sekaligus; pencarian vektor justru bisa melewatkan salah satunya.

**Satu skema jawaban.** `status` adalah `answered`, `unknown`, `conflict`, atau `ambiguous`; ditambah `verdict` (ya/tidak), `sources`, `candidates`, `positions`, `notes`. Keluaran divalidasi dan diperbaiki satu kali; keluaran yang tetap tidak valid dihitung gagal.

**Ganti model cukup satu baris.** Nama model hanya ada di `models.yaml`:

```yaml
profiles:
  strong:
    model: openai/gpt-oss-120b     # ganti baris ini
```

## Dua model dan hasil ukur

Dipilih dua model dari Groq (tier gratis), keduanya mendukung pemanggilan alat dan berkonteks 131k token:

- **GPT-OSS 120B** (`strong`, default aplikasi): model terbuka OpenAI, kuat bernalar, harga resmi $0,33 masuk / $0,71 keluar per juta token.
- **Qwen 3.8 27B** (`alt`): arsitektur dan keluarga berbeda sebagai pembanding, $0,80 / $4,00.
- **GPT-OSS 20B** (`cheap`, baris ketiga opsional): $0,17 / $0,36.

Pengukuran: 21 pertanyaan tim, kunci jawaban ditulis tangan di `eval/gold.yaml` (tidak pernah terlihat model), 3 kali jalan per model, penilai deterministik tanpa LLM (status, verdict, sumber yang dikutip, fakta kunci). Biaya per 1.000 pertanyaan dihitung dari token nyata yang dipakai (semua panggilan dalam satu pertanyaan, termasuk pengulangan) dikali harga resmi Groq, kurs Rp16.500/USD. Pemakaian sebenarnya gratis karena tier gratis; angka biaya adalah harga list.

<!-- RESULTS:START -->
_Tabel hasil diisi dari `uv run brain table` setelah eval final._
<!-- RESULTS:END -->

Selain 21 pertanyaan, `eval/variants.yaml` berisi parafrase dan kombinasi baru yang dipakai untuk menyetel prompt, supaya penyetelan tidak menghafal 21 soal.

## Update dari chat dengan persetujuan

1. Tempel potongan chat di layar **Aturan** (ada tombol contoh chat Grup Admin 12 Des).
2. Sistem mengusulkan perubahan, bukan mengubahnya. Usulan hanya muncul bila pembicara berwenang untuk domain aturan itu (`data/people.yaml`) dan kalimatnya sebuah keputusan, bukan pertanyaan atau ide.
3. Baris yang diabaikan ditampilkan dengan alasannya (obrolan biasa, tanpa kewenangan, ditunda ke weekly, dan seterusnya).
4. Perubahan baru berlaku setelah **Setujui**. Persetujuan menambah versi aturan baru di `data/state/rules.overlay.yaml` (seed tidak pernah diubah), lalu menghitung ulang jawaban yang mengutip aturan itu dan menampilkan sebelum dan sesudahnya.

Dari chat contoh, dua usulan muncul: tahan K09 (belum final) dan ubah durasi K06 dari 20 ke 25 menit mulai 15 Des. Setelah keduanya disetujui, jawaban soal 4 (durasi) dan soal 6 (budget 700 rb) berubah, 19 lainnya tidak.

## Struktur repo

| Jalur | Isi |
|---|---|
| `SPEC.md` | kontrak: skema jawaban, retrieval, API, alur update, evaluasi |
| `data/` | aturan (`rules.yaml`), data mentah, alias guru, kewenangan |
| `eval/gold.yaml` | kunci jawaban 21 pertanyaan; `eval/*.py` penjalan dan penilai |
| `models.yaml` | satu-satunya tempat model dan harga disebut |
| `server/brain/` | FastAPI, agen, pembersih dan pencocok data, pengekstrak usulan |
| `web/` | UI (Vite, React, TypeScript, Tailwind, Motion) |
| `design/DESIGN.md` | arah desain dan token |

## Deploy ke Vercel (opsional)

Lokal adalah jalur utama. `vercel.json` mendeskripsikan satu proyek: UI di `/`, FastAPI di `/api`. Penyimpanan usulan dan versi aturan harus di luar filesystem fungsi serverless; lihat `SPEC.md` bagian 9 (`StateStore`).

<!-- DEPLOY-STATUS -->

## Catatan

Dibangun dengan bantuan AI; rincian ada di `docs/CATATAN.md`.
