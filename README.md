# Pecel Lele Life Simulator (Android)

Game simulasi kehidupan & jualan **Pecel Lele Lamongan** bergaya isometrik 2.5D cozy khas kampung Indonesia — terinspirasi penuh dari *Warung Life Simulator*, dengan sistem rumah, lingkungan warga, lapak tenda pecel lele, Masjid Al-Ikhlas, HP pintar (Wasap, Belanja, DANA+, Upgrade, Buku Kas, Atur Menu, Promosi, Peta Desa), misi, kerja sampingan, dan mini-game goreng lele & ulek sambal terasi!

## Cara Build APK Otomatis di GitHub (Gratis, Tanpa Android Studio!)

1. Buat repository baru di **GitHub** (misal: `pecel-lele-life-simulator`).
2. Ekstrak file ZIP ini, lalu upload **semua isi folder** ke root repository GitHub kamu (pastikan folder `.github/workflows/build-apk.yml` ikut ter-upload!).
3. Buka tab **Actions** di repository GitHub kamu.
4. Workflow **Build Android APK (Pecel Lele Life Simulator)** akan berjalan otomatis (atau klik **Run workflow** secara manual).
5. Tunggu ~1-2 menit sampai centang hijau (✅).
6. Klik hasil workflow → gulir ke bagian **Artifacts** → download **`PecelLeleLifeSimulator-APK`**.
7. Ekstrak file ZIP artifact tersebut, lalu install **`PecelLeleLifeSimulator-Release.apk`** di HP Android manapun (Android 5.0 sampai Android 15+!).

## Keunggulan Kompatibilitas Android
- **Universal Android Support:** `minSdk = 21` (Android 5.0+) sampai `targetSdk = 34` (Android 14/15+).
- **Signed Release APK (V1 + V2 + V3 + V4):** Ditandatangani otomatis oleh GitHub Actions menggunakan `keytool` + Gradle Signing, sehingga langsung bisa diinstall di semua merek HP Android (Samsung, Xiaomi, Oppo, Vivo, Realme, Infinix, Pixel, dll).
- **Tanpa Native ABI Conflict:** Berjalan ringan di semua chipset (ARMv7, ARM64, x86) dengan ukuran APK kecil (~2–3 MB) dan 100% offline.
