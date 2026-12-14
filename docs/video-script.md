# Skrip video (maksimal 5 menit)

Rekam layar browser di `http://localhost:8000` (build produksi, bukan mode contoh) sambil bicara. Siapkan sebelum merekam: `uv run brain serve`, tab di layar Tanya, tab kedua `uv run brain table` di terminal, tombol Reset demo sudah ditekan (state bersih), tanggal "Per 14 Des 2026". Angka bertanda `{{...}}` diisi dari `eval/results.json` setelah eval final; jangan mengarang angka.

Target kecepatan bicara: tenang, jelas, tanpa menjelaskan hal yang terlihat di layar.

## 0:00 - 0:25 Masalah (layar: Tanya, kosong)
"Di Musti Musik aturan tersebar di SOP, catatan rapat, dan chat. Data murid tidak rapi. Akibatnya agent Data sering salah ambil data dan tim bertanya hal yang sebenarnya sudah diputuskan. Ini Otak Mini: ia menjawab dari aturan dan data, menyebut sumbernya, dan tahu kapan harus bilang tidak tahu."

## 0:25 - 1:25 Demo tanya jawab (layar: Tanya)
Klik berurutan, beri jeda 2 detik di tiap jawaban:
1. Soal 4 "Free trial berapa menit?" - "20 menit, sumbernya K06." Klik tuts K06: teks aturan dan riwayat versi. (Nanti angka ini berubah.)
2. Soal 6 "Budget 700 rb boleh free trial?" - badge Konflik, dua kolom. "Dua aturan bertentangan, K08 dan K09. Sistem tidak memilih, ia menyebut keduanya."
3. Soal 17 "Sisa sesi Budi Santoso?" - Ambigu, dua kandidat M03 dan M17. "Ada dua Budi Santoso. Sistem tidak menebak."
4. Soal 14 "Harga paket 8 sesi?" - Tidak tahu. "Harganya memang tidak ada. Ia tidak mengarang dari nominal pembayaran."
5. Soal 19 "Nomor 0812-0000-0109 itu murid siapa?" - M09 Gita Lestari. "Di data nomornya ditulis `62-812-0000-0109`. Tetap ketemu."

## 1:25 - 2:05 Kenapa datanya bisa dipercaya (layar: Data)
"Data tidak diserahkan mentah ke model. Kode membersihkannya dulu." Tunjukkan tabel mentah di samping bersih: nomor, ejaan guru "rina s", "Rina S.", status AKTIF. Ketik "Cherry" di kotak cocokkan: dua kandidat, "sistem tidak memilih". Tunjuk baris pembayaran P01 (Hendra Wijaya, berita "cherry"): Ambigu. "Pembayaran atas nama orang tua dicocokkan dengan skor dan alasan, bukan ditebak. Dan karena yang menghitung adalah kode, 'berapa murid aktif Kak Rina' selalu 6, bukan perkiraan."

## 2:05 - 3:10 Update dari chat (layar: Aturan)
Klik "Pakai contoh 12 Des", lalu "Cari usulan". "Dari chat Grup Admin, sistem mengusulkan, bukan mengubah." Tunjuk dua usulan: tahan K09, ubah K06 jadi 25 menit mulai 15 Des. Tunjuk daftar diabaikan: "Admin B mengusulkan trial Minggu ditiadakan: diabaikan karena bukan keputusan dan tanpa kewenangan. 'Dibahas di weekly': ditunda." Klik Setujui keduanya: dampak sebelum dan sesudah. "Setelah disetujui, soal durasi berubah dari 20 ke 25 menit dan soal budget 700 rb dari konflik menjadi boleh asal kuis dan video masuk. {{19}} pertanyaan lain tidak berubah."

## 3:10 - 4:15 Dua model dan hasilnya (layar: Skor, lalu terminal `uv run brain table`)
"Saya pakai dua model dari Groq, tier gratis, keduanya mendukung tool calling: GPT-OSS 120B sebagai model utama dan Qwen 3.8 27B sebagai pembanding dari keluarga model berbeda. Ganti model hanya mengubah satu baris di models.yaml, tidak ada pengetahuan di prompt." Tampilkan tabel: model, akurasi run 1, 2, 3, biaya per 1.000 pertanyaan {{...}}. Sebut satu kelemahan nyata dari peta lulus (soal yang sering gagal dan kenapa) {{...}}. "Kunci jawaban saya tulis tangan, penilainya deterministik tanpa LLM, dan prompt disetel pada soal parafrase, bukan pada 21 soal ini."

## 4:15 - 5:00 Minggu depan untuk agent Data (layar: kembali ke Tanya, atau slide teks)
"Yang saya bangun duluan, berurutan:
1. Lapisan identitas untuk agent Data di grup WhatsApp: pembersih dan pencocok yang sama dengan ini, dengan memori alias yang dipelajari dari persetujuan (misalnya pengirim 'HENDRA WIJAYA' berarti orang tua Cherry Wijaya). Ambigu selalu ditanyakan balik, tidak ditebak.
2. Mode bayangan: agent menjawab diam-diam di grup dan dibandingkan dengan jawaban manusia, supaya kita tahu salahnya di mana sebelum ia bicara.
3. Set uji dari riwayat grup yang nyata, dijalankan setiap kali aturan atau prompt berubah.
4. Pengecek konflik antar aturan setiap ada aturan baru, supaya K08 vs K09 tertangkap saat ditulis, bukan saat ditanya.
Pagar yang sudah ada tetap: tidak kirim pesan bebas ke customer (K18), nomor HP tidak masuk log (K19)."

## Cek sebelum kirim
- Durasi di bawah 5:00. Suara jelas, tidak ada kunci API atau `.env` terlihat di layar.
- Link Drive atau Loom: akses "siapa saja yang punya link".
