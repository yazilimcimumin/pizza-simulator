# Hamurhane — Mahalle Pizzacısı

Arkadaşlarınla aynı restoranda çalış, pizzanı hazırla ve mahalleye teslim et. Hamurhane; Türkçe arayüzlü, yerel ağda oynanan üç boyutlu bir pizza restoranı oyunudur.

## Başlat

Node.js 20.19+ veya 22.12+ gerekir.

```sh
npm install
npm run build
npm start
```

Sunucu `0.0.0.0:3000` üzerinde çalışır. Aynı ağdaki oyuncular ana bilgisayarın gösterdiği adrese tarayıcıdan bağlanabilir. Geliştirme sırasında sunucuyu `npm start`, Vite arayüzünü ayrı bir terminalde `npm run dev` ile başlat.

İsteğe bağlı `PORT` ve `SERVER_NAME` ortam değişkenleri HTTP sunucusunu yapılandırır. UDP LAN duyurusu ve taraması varsayılan olarak `41234` numaralı bağlantı noktasını kullanır; bunu `DISCOVERY_PORT` ile değiştirebilirsin.

## Oyun

Lobide oyuncu adını yaz, **Restoranı Aç** ile bu makinedeki sunucuya bağlan veya **LAN Sunucularını Bul** seçeneğini kullan. Sunucu bulunmazsa IP adresini elle girebilirsin.

W A S D ile hareket et, fareyle kamerayı çevir, E ile görev istasyonunda etkileşime geç ve TAB ile rolünü değiştir. Altı rol; Kasiyer, Aşçı, Paketleyici, Kurye, Tedarikçi ve Yönetici'dir. Kasiyer sipariş açar, aşçı pizzayı hazırlar ve fırınlar, paketleyici kutular, kurye adresine ulaştırır. Kurye teslimat garajında F ile scootera biner.

`npm test` oyun durumu testlerini çalıştırır.
