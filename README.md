# 🎯 Goodgame Gangster XP/MONEY/ACTIVITY POINT's Optimizer

**v2.9.8 · Google Chrome 118+ · Manifest V3 · Free**

[🇹🇷 Türkçe](#türkçe) · [🇬🇧 English](#english) · [🎮 Mafia Reborn](https://mafiareborn.com/game/godfather)

---

## Türkçe

**XP Optimizer**, Mafia Reborn (Goodgame Gangster) için geliştirilmiş ücretsiz bir Chrome eklentisidir. Enerjini daha verimli kullanmanı sağlar, en kazançlı görevleri belirler ve istersen görevleri senin yerine tamamlar.

### ✨ Özellikler

| Optimizasyon | Hesaplama | NPC rengi |
| :--- | :--- | :--- |
| 🧠 XP (varsayılan) | XP / Enerji | 🟢 Yeşil |
| 💵 Cash | Para / Enerji | 🔴 Kırmızı |
| 📈 Activity Points | Activity Points / Enerji | 🟠 Turuncu |

- **NPC işaretleme:** Mevcut enerjinden bağımsız olarak seçtiğin kategorideki en verimli NPC'yi gösterir. Otomasyon kapalıyken de çalışır ve aynı anda yalnızca bir hedef seçilebilir.
- **Auto Missions:** Her zaman seçili kategorinin en verimli görevini yapar; Okay ve Skip ekranlarını otomatik geçer. Daha düşük verimli görevlere yönelmez.
- **Auto Refill Energy:** Hedeflenen göreve enerji yetmiyorsa önce ücretsiz, ardından 125 Gold karşılığında +20 enerji veren içecekleri kullanır. Varsayılan olarak kapalıdır.
- **Arka plan modu:** Başka sekmedeyken, başka bir uygulamadayken veya Chrome küçültüldüğünde çalışmaya devam eder.
- **Otomatik bildirim kontrolü:** Polis karşılaşmalarında Escape'i seçer; seviye atlama ve Family War bildirimlerini kapatır.
- **İstatistikler:** Kazanılan para, XP, tamamlanan görevler ve günlük içecek sayısını gösterir.

### 🍹 Enerji içecekleri

Ücretsiz içecekler günlük ücretli içecek limitine dahil değildir. Limit dolsa bile kalan ücretsiz içecekler kullanılabilir.

| Ücretli içecek | Kalan ücretsiz | Gösterim |
| :---: | :---: | :---: |
| 8/10 | 2 | `8/10` |
| 10/10 | 2 | `10+2/10` |
| 10/10 | 1 | `10+1/10` |
| 10/10 | 0 | `10/10` |

Otomatik enerji yenileme açıkken ücretli limit dolduğunda ve ücretsiz içecek kalmadığında otomasyon durur. Yenileme kapalıysa en verimli göreve enerji yetmediğinde durur.

### 📦 Kurulum ve kullanım

1. ZIP dosyasını indir ve çıkart.
2. Chrome'da `chrome://extensions/` adresini aç ve **Geliştirici modu** seçeneğini etkinleştir.
3. **Paketlenmemiş öğe yükle** seçeneğiyle `manifest.json` dosyasının bulunduğu klasörü seç.
4. [The Godfather](https://mafiareborn.com/game/godfather) sayfasını aç veya yenile.
5. Eklentiden XP, Cash veya Activity Points hedefini seç.
6. İstersen **Auto Refill Energy → On** yap ve **Auto Missions** düğmesine bas. Otomasyonu durdurmak için **Stop** düğmesini kullan.

> 💡 Auto Refill Energy açıkken gerektiğinde altın harcanabilir. Oyun ekranına manuel müdahale otomasyonu durdurur.

### ⚙️ Chrome ayarları

**Oyun sekmesini etkin tutmak (önerilir)**

`chrome://settings/performance` adresinden **Bu siteleri her zaman etkin tut** listesine `mafiareborn.com` adresini ekle. Böylece Chrome'un bellek tasarrufu özelliğinin oyun sekmesini devre dışı bırakma ihtimali azalır.

**Hata ayıklama bildirimi (isteğe bağlı)**

Arka plan modu Chrome'un `debugger` iznini kullanır. Bildirimi kapatmak veya İptal'e basmak otomasyonu durdurur. Bildirimi gizlemek istersen Windows'ta Chrome kısayoluna sağ tıkla, **Özellikler → Kısayol → Hedef** alanındaki mevcut yolun sonuna bir boşluk bırakarak `--silent-debugger-extension-api` ekle:

```text
"C:\Program Files\Google\Chrome\Application\chrome.exe" --silent-debugger-extension-api
```

Chrome'u tamamen kapatıp düzenlediğin kısayoldan tekrar aç.

> ⚠️ Bu parametre zorunlu değildir ve diğer eklentilerin hata ayıklama güvenlik bildirimlerini de gizler. Güvenlik açısından bildirimi açık bırakmak önerilir.

Arka plan modunda Chrome ve oyun sekmesi açık kalmalıdır. Bilgisayarın uykuya geçmesi, sekmenin dondurulması veya bağlantının kopması otomasyonu kesintiye uğratabilir.

### 🆕 v2.9.8 yenilikleri

- XP, Cash ve Activity Points butonları arasındaki geçişler iyileştirildi.
- Eksik ödül bilgileri gerektiğinde görev başlatılmadan ayrıntı ekranından okunur.
- Ücretli içecek limiti dolduğunda ücretsiz içecek sayısı, otomasyon kapalıyken bile barmen panelinden kontrol edilir. Bu kontrol sırasında içecek alınmaz.

> Sorun yaşarsan güncel eklentiyi yükle, The Godfather ana ekranına dön ve sayfayı yenile. Arka plan bağlantı hatasında açık geliştirici araçlarını da kapatıp tekrar dene.

---

## English

**XP Optimizer** is a free Chrome extension for Mafia Reborn (Goodgame Gangster). It helps you use energy efficiently, find the most rewarding missions and automatically complete them for you.

### ✨ Features

| Optimization | Calculation | NPC color |
| :--- | :--- | :--- |
| 🧠 XP (default) | XP / Energy | 🟢 Green |
| 💵 Cash | Cash / Energy | 🔴 Red |
| 📈 Activity Points | Activity Points / Energy | 🟠 Orange |

- **NPC highlighting:** Highlights the best NPC for your selected target regardless of available energy, even when automation is off. Only one target can be selected at a time.
- **Auto Missions:** Always targets the most efficient mission for the selected category and handles Okay and Skip screens. Never falls back to less efficient missions.
- **Auto Refill Energy:** If more energy is needed for the best mission, uses free drinks first, then buys +20 energy for 125 Gold. Off by default.
- **Background mode:** Keeps running while you switch tabs, use other applications or minimize Chrome.
- **Automatic notification handling:** Selects Escape during police encounters and dismisses level-up and Family War notifications.
- **Statistics:** Displays cash earned, XP earned, completed missions and the daily drink count.

### 🍹 Energy drinks

Free drinks do not count toward the daily paid-drink limit and can still be used once that limit is reached.

| Paid drinks | Free drinks left | Display |
| :---: | :---: | :---: |
| 8/10 | 2 | `8/10` |
| 10/10 | 2 | `10+2/10` |
| 10/10 | 1 | `10+1/10` |
| 10/10 | 0 | `10/10` |

With Auto Refill enabled, automation stops when the paid-drink limit is reached and no free drinks remain. With Auto Refill disabled, it stops if the best mission requires more energy.

### 📦 Installation and usage

1. Download and extract the ZIP file.
2. Open `chrome://extensions/` and enable **Developer mode**.
3. Click **Load unpacked** and select the folder containing `manifest.json`.
4. Open or refresh [The Godfather](https://mafiareborn.com/game/godfather) page.
5. Select XP, Cash or Activity Points in the extension.
6. Optionally enable **Auto Refill Energy → On**, then click **Auto Missions**. Click **Stop** to end automation.

> 💡 Auto Refill Energy may spend Gold when needed. Manual interaction with the game page stops automation.

### ⚙️ Chrome settings

**Keep the game tab active (recommended)**

Open `chrome://settings/performance` and add `mafiareborn.com` to **Always keep these sites active** to help prevent Memory Saver from deactivating the game tab.

**Debugging notification (optional)**

Background mode uses Chrome's `debugger` permission. Closing the notification or clicking Cancel stops automation. To hide the notification on Windows, right-click your Chrome shortcut, open **Properties → Shortcut → Target** and append a space followed by `--silent-debugger-extension-api` to the existing path:

```text
"C:\Program Files\Google\Chrome\Application\chrome.exe" --silent-debugger-extension-api
```

Fully exit Chrome and reopen it using the modified shortcut.

> ⚠️ This parameter is optional and also hides debugging security warnings from other extensions. Keeping the notification visible is recommended for security.

Chrome and the game tab must remain open. System sleep, a frozen tab or connection loss may interrupt automation.

### 🆕 What's new in v2.9.8

- Improved switching between XP, Cash and Activity Points.
- Missing reward information is checked in the mission preview without starting the mission.
- Remaining free drinks are checked in the bartender's panel at the paid-drink limit, even when automation is off. No drinks are purchased during this check.

> If you encounter an issue, load the latest extension, return to The Godfather main screen and refresh the page. For background connection errors, close any open DevTools and try again.

---

### Lütfen Oku/Please Read !!!

*Bu eklentiyi kullanmadan önce oyun kurallarına göz atmayı unutmayın. Kullanımdan doğabilecek sorunlarda sorumluluk kabul etmiyoruz ve ban yememe garantisi vermiyoruz.*

*Please make sure to review the game's rules before using this plugin. We take no responsibility for any issues that may arise and cannot guarantee that you won't get banned.*

## 💜 Geliştiriciyi Destekle / Support the Developer

Eklentiyi beğendiyseniz ve geliştiriciyi desteklemek isterseniz Discord üzerinden bana ulaşabilirsiniz. Önerileriniz ve geri bildirimleriniz de benim için çok değerli. Şimdiden teşekkürler! 🙌

If you enjoy the extension and would like to support the developer, feel free to reach out to me on Discord. Your suggestions and feedback are always welcome. Thanks for your support!


- **Discord:** `burhany`
- **GitHub:** [BurhanYslmn/GoodgameGangster](https://github.com/BurhanYslmn/GoodgameGangster)

---

```text
**Bu eklentinin daha gelişmiş ve olası anti-cheat (hile koruma) sorunlarına karşı daha dayanıklı versiyonu için belirli bir ücret karşılığında bana ulaşabilirsiniz.**

**Contact me if you're interested in purchasing a more advanced version of this plugin that handles potential anti-cheat issues much better.**
```
