=== PANDUAN EDIT TEMPLATE TEKS PERMANEN ===

Cukup edit file .txt di folder ini lalu SIMPAN (tidak perlu restart bot).
Perubahan akan otomatis menjadi teks bawaan baru untuk semua grup yang belum di-custom lewat command settext.

Daftar File:
- menu.txt    -> Tampilan & simbol command "menu"
- list.txt    -> Template daftar produk command "list"
- proses.txt  -> Template bawaan command "proses"
- done.txt    -> Template bawaan command "done"
- close.txt   -> Template bawaan command "close" (tutup grup)
- open.txt    -> Template bawaan command "open" (buka grup)
- welcome.txt -> Template bawaan pesan selamat datang (welcome)
- left.txt    -> Template bawaan pesan keluar grup (left)

=== CARA KERJA BARIS PRODUK DI list.txt ===
Tulis langsung 1 baris contoh produk menggunakan {ITEM} (atau {ITEM_UPPER} / {ITEM_LOWER}) di posisi daftar produk.
Bot otomatis mengulang baris tersebut untuk setiap produk di grup.

Contoh baris di dalam list.txt:
  ▸ {NO}. *{ITEM}*
  - *{ITEM_UPPER}*
  ⋆˙⟡ _{ITEM}_

=== FORMAT KHUSUS menu.txt (@ITEM / @HEADER / @FOOTER) ===
Di bagian atas menu.txt (sebelum garis ---), kamu bisa atur gaya perulangan menu:
  @HEADER = *{CATEGORY_UPPER}*
  @ITEM   = ▸ {NO}. {CMD}
  @FOOTER = ──────────

=== PLACEHOLDER UTAMA ===
list.txt:
- {ITEM}, {ITEM_UPPER}, {ITEM_LOWER}, {NO}
- {GROUPNAME}, {TAG}, {JAM}, {NAMAHARI}, {TANGGAL}

close.txt, open.txt, welcome.txt, left.txt:
- {GROUPNAME}, {TAG}, {JAM}, {NAMAHARI}, {TANGGAL}

proses.txt & done.txt:
- {GROUPNAME}, {TAGDIRI}, {TAGREPLY}, {PESANAN}
- {HARI}, {TANGGAL}, {BULAN}, {NAMABULAN}, {TAHUN}
- {JAM}, {MENIT}, {DETIK}

menu.txt:
- {RUNTIME}, {CREATOR}, {NAME}, {NUMBER}, {STATUS}, {MENU} (wajib ada)
- @HEADER: {CATEGORY}, {CATEGORY_UPPER}, {CATEGORY_LOWER}
- @ITEM: {CMD}, {CMD_UPPER}, {CMD_LOWER}, {NO}
