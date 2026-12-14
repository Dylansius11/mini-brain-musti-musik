# Deploy ke Vercel

Aplikasi berjalan sebagai dua Vercel Services dalam satu proyek: Vite di `/` dan FastAPI di `/api`. Proyek harus sudah terhubung dengan Vercel CLI. Deploy produksi dari root repo:

```bash
npx vercel deploy --prod --yes --cwd .
```

Di Vercel Project Settings → Environment Variables, isi `GROQ_API_KEY`, dan bila tersedia `GROQ_API_KEY_FALLBACK`, untuk Production dan Preview. Atur juga `STATE_BACKEND=auto` untuk kedua environment. Simpan kunci hanya sebagai secret server, jangan memakai awalan `VITE_`. Deploy ulang setelah mengubah environment variable. `.env`, `.env.local`, dan `.vercel/` tetap lokal dan tidak boleh masuk Git atau upload.

Tanpa Redis, `auto` memakai `/tmp/brain-state` di Vercel. Usulan, versi aturan, dan riwayat bisa hilang saat instance diganti dan tidak dibagikan antar-instance. Ini hanya cocok untuk demo, bukan penyimpanan permanen.

Untuk penyimpanan bersama, pemilik perlu menyetujui ketentuan Upstash dan membuat database Redis sendiri. Tambahkan `UPSTASH_REDIS_REST_URL` dan `UPSTASH_REDIS_REST_TOKEN` sebagai environment variable server untuk Production dan Preview, lalu deploy ulang. `STATE_BACKEND=auto` akan memilih Upstash saat keduanya tersedia; gunakan `STATE_BACKEND=upstash` untuk mewajibkannya. Jangan memasukkan token ke repo atau frontend.

Periksa `/api/health`, `/api/rules`, dan `/api/people` setelah deploy, lalu coba satu pertanyaan di aplikasi. URL produksi publik tidak memiliki autentikasi aplikasi: nama penyetuju dapat dipalsukan, dan endpoint perubahan serta reset dapat diakses publik. Jangan pakai data nyata atau mengandalkan persetujuan sebagai kontrol akses.
