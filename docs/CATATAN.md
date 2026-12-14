# Catatan singkat

## Jam kerja
Total: **{{isi_jam}} jam** (batas 4 jam kerja, 24 jam kalender). Diisi oleh pengirim dari jam kerja nyata.

## Bagian yang dibantu AI
Hampir seluruh kode ditulis oleh agen AI di bawah arahan dan tinjauan saya. Pembagian:

| Bagian | Dikerjakan oleh | Peran saya |
|---|---|---|
| Rancangan: `SPEC.md`, skema jawaban, aturan retrieval, arsitektur pembaruan dengan persetujuan, `design/DESIGN.md` | Claude (sesi orkestrator) bersama saya | Memutuskan arah dan batas, memeriksa hasilnya |
| Data awal: `data/`, `eval/gold.yaml` (kunci jawaban 21 pertanyaan), fixture | Claude (sesi orkestrator) | Memeriksa jebakan data dan isi kunci jawaban |
| Backend `server/`, tes, penjalan eval | Antigravity CLI, Gemini 4 Neon (High), satu sesi | Meninjau, memverifikasi dengan menjalankan sendiri |
| Frontend `web/` | Antigravity CLI, Gemini 4 Neon (High), satu sesi | Meninjau tangkapan layar dan perilaku |
| README, skrip video | Claude (sesi orkestrator) | Menyunting, merekam sendiri |

Model yang dipakai sistem saat berjalan (bukan alat pengembangan): GPT-OSS 120B dan Qwen 3.8 27B di Groq.

## Yang saya kerjakan sendiri
Keputusan arsitektur (retrieval berbasis kode bukan RAG vektor, pembaruan lewat persetujuan, dua model dari keluarga berbeda), pemeriksaan kunci jawaban terhadap aturan dan data, tinjauan hasil agen, dan video demo.

## Batas yang jujur
- Hasil ukur adalah 21 pertanyaan dan satu set parafrase kecil; bukan bukti akurasi umum.
- Tier gratis Groq memiliki batas laju; hasil dapat sedikit berbeda antar kali jalan, itu sebabnya 3 run.
- Deploy Vercel hanya dideskripsikan di `vercel.json` dan belum diuji end to end di mesin ini.
