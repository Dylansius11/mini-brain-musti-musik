# Otak Mini Musti Musik

Company Brain Mini untuk menjawab pertanyaan tim dari aturan dan data, dengan sumber serta persetujuan manusia untuk perubahan aturan.

**Demo langsung:** https://otak-mini-musti-musik.vercel.app (tier gratis Groq dan state sementara di `/tmp`; bila muncul "Groq sedang penuh", tunggu beberapa menit. Tanpa backend, tambahkan `?mock=1` untuk data contoh.)

![Python](https://img.shields.io/badge/Python-3.12+-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-19-087EA4?logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?logo=tailwindcss&logoColor=white)
![Groq](https://img.shields.io/badge/Groq-F55036?logo=groq&logoColor=white)
![uv](https://img.shields.io/badge/uv-DE5FE9?logo=uv&logoColor=white)
![pnpm](https://img.shields.io/badge/pnpm-F69220?logo=pnpm&logoColor=white)

Data dalam proyek ini fiktif dan digunakan untuk take-home AI Engineer.

![Layar Tanya dengan pertanyaan dan jawaban bersumber](docs/img/tanya-hero.webp)

| Konflik aturan | Data yang dibersihkan | Hasil evaluasi |
|---|---|---|
| ![Jawaban yang menunjukkan konflik](docs/img/tanya-konflik.webp) | ![Layar data murid dan pembayaran](docs/img/data.webp) | ![Layar skor model](docs/img/skor.webp) |

## Yang dikerjakan

| Kebutuhan | Implementasi |
|---|---|
| Tanya jawab dengan sumber | Jawaban menyertakan ID aturan `K`, murid `M`, atau pembayaran `P`. Status `unknown` berarti dasar jawaban tidak ditemukan, `conflict` berarti aturan aktif bertentangan, dan `ambiguous` menunjukkan beberapa kandidat. |
| Data berantakan | Kode membersihkan dan mencocokkan data secara deterministik sebelum hasilnya diberikan ke model. Nomor telepon, nama guru, status, tanggal, nama murid, dan pembayaran diproses dalam kode. |
| Perbandingan model | Setiap profil punya satu baris `model:` di `models.yaml`. Dua model utama adalah `openai/gpt-oss-120b` dan `qwen/qwen3.8-27b`; profil ketiga `openai/gpt-oss-20b` menjadi pembanding biaya. Ganti model sebuah profil dengan mengubah baris tersebut. |
| Akurasi dan biaya | Masing-masing model diukur tiga kali pada 21 pertanyaan dengan penilai deterministik. Token aktual dipakai untuk menghitung estimasi biaya per 1.000 pertanyaan. |
| Update dari chat | Ekstraksi menghasilkan usulan dan baris yang diabaikan beserta alasannya. Manusia memilih penyetuju dan memutuskan; setelah disetujui, versi aturan bertambah dan jawaban terdampak ditanyakan ulang untuk ditampilkan sebelum dan sesudahnya. |

## Arsitektur

```mermaid
flowchart LR
  UI["React: Tanya, Aturan, Data, Skor"] --> API["FastAPI"]
  API --> Agent["Agen tanya jawab"]
  Agent --> Model["Model Groq"]
  Agent --> Data["Pembersih dan pencocok data"]
  Agent --> Rules["Aturan dan versi berlaku"]
  API --> Extract["Ekstraksi usulan chat"]
  Extract --> Store["Inbox dan state"]
  Store --> Rules
  API --> Results["Hasil evaluasi"]
```

Aturan awal berada di `data/rules.yaml`; versi yang disetujui disimpan terpisah. Untuk tanggal pertanyaan `as_of`, aturan dimuat ke prompt bersama anotasi relevan seperti aturan yang ditahan atau digantikan. **Aturan bukan tool**: model melihat daftar aturan dalam konteks, sementara prompt sistem berisi instruksi umum.

### Perjalanan satu pertanyaan

```mermaid
flowchart LR
  Q["Pertanyaan dan as_of"] --> Code["Kode memuat aturan untuk tanggal tersebut"]
  Code --> Prompt["Model menerima prompt dan aturan"]
  Prompt -->|bila perlu| Tools["find_students / find_payments"]
  Tools --> Clean["Kode membersihkan, memfilter, dan mencocokkan"]
  Clean --> Prompt
  Prompt --> Answer["Tool answer"]
  Answer --> Validate["Validasi skema oleh kode"]
  Validate --> Result["Jawaban, status, sumber, dan jejak"]
```

Model tidak menerima tabel mentah. Pencocok nama mengembalikan kandidat dan skor, termasuk nama yang mirip; pembayaran juga memiliki kandidat dan alasan kecocokan. Nomor telepon pada respons disamarkan. Model tetap bisa salah menafsirkan hasil atau aturan, sehingga hasil evaluasi di bawah perlu dibaca bersama jawabannya.

### Perubahan aturan dari chat

```mermaid
flowchart LR
  Chat["Potongan chat"] --> LLM["Model mengekstrak usulan"]
  LLM --> Check["Kode memeriksa keputusan dan kewenangan pembicara"]
  Check --> Ignored["Baris diabaikan dan alasan"]
  Check --> Inbox["Inbox usulan"]
  Inbox --> Human["Manusia memilih penyetuju dan keputusan"]
  Human --> Authority{"Server memeriksa kewenangan"}
  Authority -->|setuju| Version["Versi aturan baru"]
  Version --> Impact["Tanya ulang dan bandingkan dampak"]
  Authority -->|tolak dengan alasan| Rejected["Usulan ditolak"]
  Authority -->|tidak berwenang| Forbidden["403 no_authority"]
```

`data/people.yaml` menentukan kewenangan per domain. Pembicara pada chat diperiksa saat ekstraksi; penyetuju atau penolak juga diperiksa server saat keputusan. Penolakan wajib menyertakan alasan. Usulan tersimpan di inbox melalui `StateStore`; ekstraksi ulang mengenali usulan pending atau approved yang sama dengan `already_known`, sedangkan usulan yang ditolak dapat diajukan lagi. Versi aturan hasil persetujuan mencatat `decided_by`, `decided_at`, dan `proposal_id`.

Belum ada login: pemanggil API mengirim `decided_by`, sehingga pemeriksaan kewenangan belum membuktikan identitas dan tidak mencegah penyamaran. Detail kontrak ada di [docs/api-approval.md](docs/api-approval.md).

## Hasil model

Hasil tersimpan di [`eval/results.json`](eval/results.json), untuk tanggal aturan 14 Desember 2026. Setiap run menjawab 21 pertanyaan dari `eval/gold.yaml`; penilai memeriksa status, sumber, verdict, dan fakta sesuai kunci. Angka token adalah rata-rata per pertanyaan, termasuk panggilan dalam loop dan pengulangan.

| Profil | Model | Benar run 1 | Run 2 | Run 3 | Rata-rata | Token masuk / keluar per pertanyaan | USD / 1.000 | Rp / 1.000 |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| `strong` | `openai/gpt-oss-120b` | 15/21 | 18/21 | 17/21 | 79,4% | 3.634 / 151 | $1,306 | Rp21.556 |
| `alt` | `qwen/qwen3.8-27b` | 20/21 | 20/21 | 20/21 | 95,2% | 4.175 / 147 | $3,928 | Rp64.812 |
| `cheap` | `openai/gpt-oss-20b` | 14/21 | 16/21 | 17/21 | 74,6% | 3.630 / 120 | $0,660 | Rp10.895 |

Qwen paling akurat pada set ini, tetapi estimasi biayanya sekitar tiga kali `strong`. Dalam ketiga run, Qwen memilih salah satu aturan pada konflik K08/K09 di soal 6 alih-alih menandai konflik. GPT-OSS 120B mendeteksi konflik tersebut dan lebih murah, tetapi lebih sering salah pada fakta atau verdict lain. GPT-OSS 20B paling murah sekaligus memiliki akurasi terendah. `models.yaml` tetap memilih `default: strong`; pilihan ini mengutamakan deteksi konflik dan biaya dibanding akurasi keseluruhan Qwen pada pengukuran ini.

Biaya adalah estimasi harga daftar dari `models.yaml`, bukan tagihan aktual: `(token masuk × harga masuk + token keluar × harga keluar) / 1.000.000 × 1.000`. Kurs yang dipakai `usd_idr: 16500`. Pengukuran menggunakan Groq free tier; pemakaian pada tier gratis tidak dikenai biaya, tetapi kuota dan batas laju tetap berlaku. Harga dan batas dapat berubah.

Pemeriksaan setelah persetujuan **gagal pada ketiga model**. Ekspektasinya hanya jawaban `[4, 6]` yang berubah; hasil yang tercatat adalah `strong: [1, 4, 6, 7, 18]`, `alt: [2, 4, 17, 18]`, dan `cheap: [4, 6, 7, 9]`. Perbandingan mendeteksi perubahan status, verdict, atau angka dalam jawaban; variasi keluaran LLM dapat membuat jawaban yang tidak terkait tampak berubah atau perubahan yang diharapkan tidak terdeteksi. Jadi alur dampak tersedia, tetapi hasilnya belum stabil untuk menjamin hanya dua soal itu berubah.

### Alur evaluasi

```mermaid
flowchart LR
  Gold["21 soal dan kunci gold"] --> Runs["3 run per model"]
  Models["Profil dan harga models.yaml"] --> Runs
  Runs --> Judge["Penilai deterministik"]
  Judge --> Results["results.json: akurasi dan token"]
  Models --> Cost["Estimasi biaya dan kurs"]
  Results --> Cost
  Gold --> After["Uji ulang setelah persetujuan"]
  After --> Diff["Bandingkan ID berubah dengan 4 dan 6"]
```

## Menggunakan Tanya

Pilih pertanyaan unggulan atau tulis pertanyaan sendiri di composer. Jawaban menampilkan sumber dan statusnya. Riwayat jawaban tersedia di browser, tetapi setiap pertanyaan dikirim sebagai pertanyaan tersendiri tanpa memori percakapan multi-turn. Dengan begitu, setiap jawaban dapat ditelusuri terhadap aturan pada satu tanggal, tanpa bergantung pada konteks percakapan sebelumnya.

Untuk melihat antarmuka tanpa backend, buka `http://localhost:5173/?mock=1` setelah server pengembangan web berjalan. Mode ini memakai data contoh dan menampilkan label **Data contoh**, bukan hasil model langsung.

## Jalankan secara lokal

Prasyarat: Python 3.12 atau lebih baru, [`uv`](https://docs.astral.sh/uv/), Node.js 20 atau lebih baru, dan [`pnpm`](https://pnpm.io/installation). Jalankan dari root repo:

```bash
cp .env.example .env
uv sync
pnpm --dir web install
```

Di Windows PowerShell, `Copy-Item .env.example .env` dapat menggantikan `cp`. Isi `GROQ_API_KEY` di `.env` dengan kunci Groq sendiri; `GROQ_API_KEY_FALLBACK` opsional. Jangan masukkan kunci ke repo atau frontend.

Jalankan backend dan frontend di dua terminal:

```bash
uv run brain serve
```

```bash
pnpm --dir web dev
```

Buka http://localhost:5173. Vite meneruskan `/api` ke backend di http://127.0.0.1:8000. Untuk menyajikan build web dari FastAPI, jalankan `pnpm --dir web build` lalu buka http://127.0.0.1:8000.

| Perintah | Fungsi |
|---|---|
| `uv run brain ask "Free trial berapa menit?"` | Mengajukan satu pertanyaan lewat CLI. |
| `uv run pytest -q` | Menjalankan tes lokal tanpa jaringan. |
| `uv run brain eval` | Evaluasi `strong,alt`, tiga run secara default; memakai Groq dan dapat menghabiskan kuota. |
| `uv run brain eval --profiles strong,alt,cheap --runs 3` | Evaluasi ketiga profil; hasil run dapat digunakan kembali dari cache. |
| `uv run brain eval --after-approval --profiles strong` | Uji dampak setelah persetujuan untuk satu profil. |
| `uv run brain table` | Mencetak tabel hasil; dapat menggabungkan ringkasan profil ke `eval/results.json`. |

## Peta repo

| Jalur | Kegunaan |
|---|---|
| `SPEC.md` | Kontrak produk, skema, retrieval, API, dan evaluasi. |
| `data/raw/` | Data mentah murid, pembayaran, dan contoh chat. |
| `data/rules.yaml`, `data/people.yaml`, `data/teachers.yaml` | Aturan awal, kewenangan, dan alias guru. |
| `data/state/` | State lokal, termasuk usulan dan overlay aturan; tidak masuk Git. |
| `models.yaml` | Profil model, harga, dan kurs. |
| `server/brain/` | API, agen, pembersih, pencocok, penyimpanan, dan evaluator. |
| `web/` | Antarmuka React, Vite, TypeScript, dan Tailwind. |
| `eval/gold.yaml`, `eval/results.json`, `eval/runs/` | Kunci evaluasi, ringkasan hasil, dan cache run. |
| `tests/`, `docs/fixtures/` | Tes dan contoh hasil yang diharapkan. |
| `docs/api-approval.md`, `server/HANDOFF.md` | Kontrak persetujuan dan catatan implementasi backend. |
| `vercel.json` | Konfigurasi layanan web, API, dan routing Vercel. |

## Batasan dan langkah berikutnya

- Ekstraktor usulan memakai LLM sehingga hasilnya dapat bervariasi; periksa kutipan, perubahan, tanggal, dan baris yang diabaikan sebelum mengambil keputusan.
- Tidak ada autentikasi pengguna. Jangan gunakan pemilihan nama penyetuju sebagai kontrol akses produksi.
- Secara lokal state disimpan di `data/state/`. Pada Vercel tanpa Upstash, state berada di `/tmp/brain-state`, bersifat sementara dan tidak dibagi antar-instance. Konfigurasi Upstash diperlukan untuk state hosted yang bertahan; lihat [kontrak approval](docs/api-approval.md#hosted-state).
- Groq free tier memiliki batas token dan permintaan. Evaluasi penuh memakan kuota; ketika batas habis, tunggu jendela kuota berikutnya atau gunakan konfigurasi kunci cadangan yang tersedia.

Untuk agen **Data** minggu depan, urutan yang disarankan:

1. Tetapkan kontrak ingestion per sumber: skema mentah, hasil bersih, asal nilai, flag, dan fixture, mengikuti pola `data/raw/` dan `docs/fixtures/`.
2. Ukur kualitas pencocokan identitas dan nama dengan kasus ambigu, near match, serta metrik false match dan missed match; gunakan `server/brain/matchers.py` sebagai titik awal.
3. Rancang write-back sebagai usulan yang perlu persetujuan, dengan identitas terautentikasi dan audit trail sebelum menulis ke sumber asli.
4. Buat gold set dan evaluator per sumber, termasuk contoh data kotor, kandidat ambigu, dan regresi setelah perubahan.
5. Tambahkan batas biaya dan kuota per pekerjaan, dengan pencatatan token dan estimasi biaya seperti pada `models.yaml` dan evaluasi saat ini.

[Catatan pengerjaan](docs/CATATAN.md)
