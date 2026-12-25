# Artha di Telegram

Bot pencatat keuangan untuk grup Telegram, sekaligus layar Artha yang datanya sama. Semuanya jalan di akun Cloudflare milikmu sendiri, memakai paket gratis.

## Cara pasang

### 1. Buat bot di Telegram
1. Buka chat dengan **@BotFather**, kirim `/newbot`.
2. Isi nama bot, misalnya `Artha`, lalu username yang berakhiran `bot`.
3. BotFather memberi **token**. Simpan dulu. Jangan kirim token ini ke siapa pun atau ke chat mana pun.

### 2. Pasang di Cloudflare
1. Buat akun di dash.cloudflare.com dan verifikasi emailnya.
2. Tekan tombol ini:

   [![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/elgaden/Uwit-App/tree/main/artha)

3. Sambungkan GitHub saat diminta. Cloudflare membuat salinan kode ini di akun GitHub-mu dan membuat databasenya.
4. Isi dua isian rahasia:
   - `BOT_TOKEN`: token dari BotFather
   - `SANDI`: kata sandi buatanmu, minimal 12 karakter, bukan sandi akun lain
5. Tekan **Create and deploy**, lalu tunggu sampai selesai.

Kalau isian rahasianya tidak muncul, tambahkan setelah terpasang: buka proyeknya, menu **Settings**, bagian **Variables and Secrets**, jenis **Secret**.

### 3. Sambungkan
1. Buka alamat proyekmu ditambah `/pasang`, misalnya `https://artha.namamu.workers.dev/pasang`.
2. Masukkan `SANDI`, lalu tekan tombol yang muncul untuk menjadi pemilik bot.
3. Tekan **Masukkan ke grup**, pilih grup keuanganmu, dan jadikan bot sebagai **admin**.

## Cara pakai
- Kirim foto bukti bayar ke grup. Keterangan foto boleh berisi catatan, misalnya `makan bareng pakai gopay`.
- Tulis `kopi 25rb pakai gopay`, `gajian 12jt masuk bca`, `bayar netflix`, atau `tagihan berikutnya apa?`.
- Salah catat? Tekan **Batal** atau **Ganti kantong**, atau balas pesan bot dengan nominal yang benar.
- Untuk membuka Artha, kirim `/artha` di chat pribadi dengan bot.

## Yang perlu diketahui
- Pembacaan foto memakai jatah gratis peramban Cloudflare, 10 menit per hari. Kalau habis, bot meminta nominalnya ditulis.
- Pengingat tagihan dikirim jam 8 pagi WIB. Matikan dengan `/pengingat`. Untuk WITA atau WIT, ubah `ZONA` di `wrangler.jsonc` menjadi 8 atau 9.
- Semua orang di grup bisa mencatat, melihat jawaban bot, dan membuka Artha. Orang di luar grup tidak bisa.
- Foto tetap tersimpan di Telegram. Artha hanya menyimpan tautannya. Siapa pun yang memegang tautan foto bisa membukanya.

## Isi folder
- `src/`: server dan bot
- `public/`: layar Artha dan mesin baca struk (PP-OCRv6 tiny, Apache-2.0; ONNX Runtime Web, MIT)
- `tambahan/` dan `rakit.sh`: hanya dipakai saat layar Artha diperbarui
