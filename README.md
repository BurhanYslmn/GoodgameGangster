# 🎯 Mafia XP Optimizer

**v2.9.8 · Chrome 118+ · Manifest V3 · Free**

Optimize your missions, save energy and keep playing in the background.

[🇹🇷 Türkçe](#türkçe) · [🇬🇧 English](#english) · [🎮 Play Mafia Reborn](https://mafiareborn.com/game/godfather)

---

## Türkçe

**Mafia XP Optimizer**, Mafia Reborn (Goodgame Gangster) için geliştirilmiş ücretsiz bir Google Chrome eklentisidir.

Görevleri otomatik olarak analiz eder, seçilen hedefe göre (XP, para veya Activity Points) harcanan enerji başına en yüksek kazancı belirler ve ilgili NPC'yi hedefin rengiyle işaretler. İstersen görevleri otomatik tamamlar, enerji içeceklerini kullanır ve sen başka bir sekmede veya uygulamada çalışırken görev döngüsünü sürdürür.

### ✨ Özellikler

| Özellik | Açıklama |
| :--- | :--- |
| 🎯 **Optimizasyon hedefi** | XP, para veya Activity Points arasından tek bir hedef seç. Varsayılan XP. Her hedefte kazanç / Enerji oranı hesaplanır. |
| 🟢 **NPC işaretleme** | Mevcut enerjiden bağımsız olarak yalnızca seçili hedefin en verimli NPC'sini gösterir: XP yeşil, para kırmızı, Activity Points turuncu. Otomasyon kapalıyken de çalışır. |
| 🤖 **Auto Missions** | Her zaman seçilen hedefin en yüksek kazanç / Enerji oranına sahip görevini hedefler. Görevi başlatır, görev süresini bekler, Okay / Skip ekranlarını tamamlar ve sonraki göreve geçer. |
| ⚡ **Auto Refill Energy** | En verimli göreve enerji yetmiyorsa önce ücretsiz içecekleri kullanır; ardından 125 Gold karşılığında +20 enerji alır. Gerekirse yeterli enerjiye ulaşana kadar içecek alımını tekrarlar. Varsayılan olarak kapalıdır. |
| 🖥️ **Arka plan modu** | Başka sekmedeyken, başka bir uygulamadayken veya Chrome simge durumuna küçültüldüğünde çalışmaya devam etmek için tasarlanmıştır. |
| 🛡️ **Otomatik bildirim kontrolü** | Polis karşılaşmalarında Escape'i seçer; seviye atlama ve Family War bildirimlerini kapatır. |
| 📊 **Anlık istatistikler** | Kazanılan para, XP, tamamlanan görev sayısı ve günlük içecek sayısını gösterir. |

### 🍹 Enerji içeceği sistemi

Ücretsiz ve ücretli içecekler ayrı ayrı takip edilir. Her içecek +20 enerji sağlar. Ücretsiz içecek kullanımı günlük ücretli içecek sayacını artırmaz.

| Drinks Today | Free drinks | Eklentide gösterim | Auto Refill açıkken |
| :---: | :---: | :---: | :--- |
| 8/10 | 2 | `8/10` | Devam eder |
| 10/10 | 2 | `10+2/10` | Devam eder |
| 10/10 | 1 | `10+1/10` | Devam eder |
| 10/10 | 0 | `10/10` | Durur |

`10+N/10` ifadesindeki **N**, kalan ücretsiz içecek sayısıdır. Günlük ücretli içecek limiti dolduktan sonra altın harcanmaz; varsa ücretsiz içecekler kullanılabilir.

> **Not:** Auto Refill Energy açıkken ücretli içecek limiti dolmuş ve ücretsiz içecek kalmamışsa otomasyon durur. Auto Refill Energy kapalıyken içecek alınmaz; en verimli göreve enerji yetmiyorsa otomasyon durur ve daha düşük verimli bir görevi seçmez. İçecek alımı doğrulanamazsa güvenlik amacıyla yeni satın alma işlemi yapılmaz.

### 📦 Kurulum

**Gereksinim:** Google Chrome 118 veya üzeri (masaüstü).

1. Eklentinin ZIP dosyasını indir ve bir klasöre çıkart.
2. Chrome adres çubuğuna `chrome://extensions/` yaz.
3. Sağ üst köşedeki **Geliştirici modu** seçeneğini etkinleştir.
4. **Paketlenmemiş öğe yükle** seçeneğine tıkla.
5. İçinde `manifest.json` bulunan eklenti klasörünü seç (`MafiaXP`, `GoodgameGangster-main` veya ZIP'ten çıkan klasör).
6. [The Godfather](https://mafiareborn.com/game/godfather) sayfasını aç veya yenile.

> 💡 Hızlı erişim için Chrome'un uzantılar menüsünden Mafia XP Optimizer'ı araç çubuğuna sabitleyebilirsin.

### ⚙️ Chrome ayarları

#### 1. Oyun sekmesini etkin tut (önerilir)

Chrome'un bellek tasarrufu nedeniyle oyun sekmesini devre dışı bırakmasını önlemek için:

1. `chrome://settings/performance` adresini aç.
2. **Bu siteleri her zaman etkin tut** bölümünü bul ve **Ekle** seçeneğine tıkla.
3. `mafiareborn.com` adresini ekle.

Diğer siteler için Bellek Tasarrufu özelliğini kapatmana gerek yoktur.

#### 2. Hata ayıklama bildirimi (isteğe bağlı)

Arka plan modu, Chrome'un `debugger` iznini kullanır. Auto Missions başlatıldığında Chrome bir hata ayıklama bildirimi gösterebilir. Bildirimi kapatmak veya **İptal** düğmesine basmak oturumu ve otomasyonu durdurur.

Bu bildirimi açık bırakmak güvenlik açısından önerilir. Bildirimin görünmesini istemiyorsan Windows'ta Chrome kısayolunu aşağıdaki şekilde düzenleyebilirsin:

1. Google Chrome kısayoluna sağ tıkla ve **Özellikler** menüsünü aç.
2. **Kısayol → Hedef** alanındaki mevcut yolu koru.
3. Yolun sonuna bir boşluk bırakarak `--silent-debugger-extension-api` parametresini ekle.

Örnek hedef:

```text
"C:\Program Files\Google\Chrome\Application\chrome.exe" --silent-debugger-extension-api
```

4. **Uygula → Tamam** seçeneğine bas.
5. Tüm Chrome pencerelerini kapat. Chrome arka planda çalışmaya devam ediyorsa tamamen çıkış yap ve düzenlediğin kısayoldan tekrar aç.

> ⚠️ Bu parametre arka plan modunun çalışması için zorunlu değildir; yalnızca bildirimi gizler. Chrome genelinde diğer eklentilerin hata ayıklama uyarılarını da gizler. Güvenlik uyarılarını geri getirmek için parametreyi kaldırıp Chrome'u yeniden başlat.

### 🚀 Kullanım

1. The Godfather ana ekranına gel.
2. Auto Missions altındaki XP, Cash veya Activity Points kutusundan hedefini seç. Görevler okunduğunda yalnızca seçilen hedefin en verimli NPC'si ilgili renkte işaretlenir.
3. Otomatik enerji yenileme istiyorsan **Auto Refill Energy → On** seçeneğini etkinleştir. Bu seçenek gerektiğinde altın harcanmasına izin verir.
4. **Auto Missions** düğmesine bas. Artık başka bir sekmeye veya uygulamaya geçebilirsin.
5. Otomasyonu durdurmak için oyun sekmesine dön, eklentiyi aç ve **Stop** düğmesine bas.

Arka plan modunda çalışırken oyun sekmesi ve Chrome açık kalmalıdır. Bilgisayarın uykuya geçmesi, oyunun bağlantısının kopması veya sekmenin tamamen dondurulması otomasyonu kesintiye uğratabilir. Oyun ekranına manuel tıklamak otomasyonu durdurur.

### 🛠️ Sorun giderme

| Durum | Çözüm |
| :--- | :--- |
| Auto Missions düğmesi pasif | The Godfather ana ekranına dön veya sayfayı yenile. |
| Background mode / Background session ended | Chrome 118+ kullandığını kontrol et. Eklentiyi yeniden yükle, oyun sayfasını yenile ve otomasyonu tekrar başlat. Etkin DevTools oturumu varsa kapat. |
| Başka sekmedeyken görevler ilerlemiyor | Oyun sekmesini her zaman etkin tutulan sitelere ekle. Güncel eklentiyi yüklediğinden ve sayfayı yenilediğinden emin ol. |
| NPC işaretlenmiyor | Açık görev veya içecek pencerelerini kapatıp ana ekrana dön; görev taramasının tamamlanmasını bekle. |
| 10/10 limit uyarısı | Ücretsiz içecek sayısını kontrol et. Ücretsiz içecek kalmadıysa otomatik yenileme durur. |

### 🔄 v2.9.8 yenilikleri

- XP, Cash ve Activity Points seçimleri oyun sayfasından onaylanır; önceki sürümden kalan sayfalar için yenileme uyarısı gösterilir.
- NPC açıklamasında seçili ödül eksikse, görev başlatılmadan ayrıntı ekranından okunmaya çalışılır.
- Ücretli içecek limiti dolduğunda ücretsiz içecek sayısı, otomasyon kapalıyken de barmenin panelinden kontrol edilir. Bu kontrol sırasında içecek alınmaz.

### v2.9.7 yenilikleri

- XP (yeşil), Cash (kırmızı) ve Activity Points (turuncu) hedefleri için görselli, tek seçimli butonlar.
- NPC işaretleme ve Auto Missions aynı hedefi kullanır; mevcut enerji sıralamayı değiştirmez.
- Enerji yetmezse Auto Refill açıksa seçilen görevin enerji ihtiyacına göre içecek alınır.
- Sayfa yüklenince XP seçilidir. Çalışan bir görev veya içecek işlemi varsa hedef değişikliği sonraki görev seçiminde uygulanır.

### v2.9.6 yenilikleri

- NPC işaretleme ve otomatik görev seçimi mevcut enerjiden tamamen bağımsız hâle getirildi.
- Enerji yenileme artık en ucuz görevin değil, en verimli görevin enerji ihtiyacına göre yapılıyor.
- Auto Refill Energy kapalıysa en verimli göreve enerji yetmediğinde otomasyon duruyor.

### v2.9.5 yenilikleri

- Arka plan sekmeleri ve küçültülmüş Chrome pencereleri için geliştirilen kare zamanlama desteği.
- Chrome odak emülasyonu ve arka plan servisi üzerinden daha dayanıklı görev döngüsü.
- Auto Missions başlatma komutunun durum sorgulamalarıyla çakışmasının giderilmesi.
- Önceki sürümlerin ücretsiz içecek, `10+N/10` gösterimi ve bağımsız NPC işaretleme özelliklerinin korunması.

---

## English

**Mafia XP Optimizer** is a free Google Chrome extension developed for Mafia Reborn (Goodgame Gangster).

It automatically analyzes missions, finds the best return per unit of energy for the selected target (XP, cash or Activity Points) and highlights the corresponding NPC in the target color. It can also complete missions, refill your energy and keep the mission cycle running while you use another tab or application.

### ✨ Features

| Feature | Description |
| :--- | :--- |
| 🎯 **Optimization target** | Select exactly one target: XP (default), Cash or Activity Points. Each target is ranked by reward / Energy. |
| 🟢 **NPC highlighting** | Highlights only the best NPC for the selected target: green for XP, red for Cash, orange for Activity Points, regardless of available energy and even when automation is off. |
| 🤖 **Auto Missions** | Always targets the mission with the highest reward / Energy ratio for the selected target, waits for completion, handles Okay / Skip screens and moves on to the next mission. |
| ⚡ **Auto Refill Energy** | If the best mission requires more energy, uses free drinks first, then purchases +20 energy for 125 Gold. Repeats verified refills as needed until the required energy is available. Off by default. |
| 🖥️ **Background mode** | Designed to keep running while you switch tabs, use other applications or minimize Chrome. |
| 🛡️ **Automatic notification handling** | Selects Escape during police encounters and dismisses level-up and Family War notifications. |
| 📊 **Live statistics** | Displays cash earned, XP earned, completed missions and the daily drink count. |

### 🍹 Energy drink system

Free and paid drinks are tracked separately. Each drink restores 20 energy. Free drinks do not increase the daily paid-drink counter.

| Drinks Today | Free drinks | Extension display | With Auto Refill on |
| :---: | :---: | :---: | :--- |
| 8/10 | 2 | `8/10` | Continues |
| 10/10 | 2 | `10+2/10` | Continues |
| 10/10 | 1 | `10+1/10` | Continues |
| 10/10 | 0 | `10/10` | Stops |

In `10+N/10`, **N** is the number of remaining free drinks. Once the daily paid-drink limit is reached, no more Gold is spent; any available free drinks can still be used.

> **Note:** With Auto Refill Energy on, automation stops when the paid-drink limit is reached and no free drinks remain. With Auto Refill Energy off, no drinks are used or purchased, and automation stops if the best mission requires more energy. It never falls back to a less efficient mission. Unverified refills prevent further purchases as a safety measure.

### 📦 Installation

**Requirement:** Google Chrome 118 or later (desktop).

1. Download and extract the extension ZIP file.
2. Open `chrome://extensions/` in Chrome.
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked**.
5. Select the extension folder containing `manifest.json` (`MafiaXP`, `GoodgameGangster-main` or the extracted folder).
6. Open or refresh [The Godfather](https://mafiareborn.com/game/godfather) page.

> 💡 Pin Mafia XP Optimizer to the Chrome toolbar from the Extensions menu for quick access.

### ⚙️ Chrome settings

#### 1. Keep the game tab active (recommended)

To help prevent Chrome's Memory Saver from deactivating the game tab:

1. Open `chrome://settings/performance`.
2. Find **Always keep these sites active** and click **Add**.
3. Add `mafiareborn.com`.

You do not need to disable Memory Saver for other websites.

#### 2. Debugging notification (optional)

Background mode uses Chrome's `debugger` permission. Chrome may show a debugging notice when Auto Missions starts. Dismissing the notice or clicking **Cancel** ends the debugging session and stops automation.

Keeping the notice visible is recommended for security. If you prefer to hide it on Windows, you can edit your Chrome shortcut:

1. Right-click the Google Chrome shortcut and select **Properties**.
2. In **Shortcut → Target**, keep the existing executable path.
3. Add a space followed by `--silent-debugger-extension-api` at the end.

Example target:

```text
"C:\Program Files\Google\Chrome\Application\chrome.exe" --silent-debugger-extension-api
```

4. Click **Apply → OK**.
5. Close all Chrome windows. If Chrome remains running in the background, exit it completely, then relaunch it using the modified shortcut.

> ⚠️ This parameter is not required for background mode; it only hides the notice. It also suppresses debugging warnings from other extensions across Chrome. Remove the parameter and restart Chrome to restore those warnings.

### 🚀 How to use

1. Open The Godfather main screen.
2. Select XP, Cash or Activity Points below Auto Missions. Wait for the extension to highlight the best NPC in the selected target color.
3. Enable **Auto Refill Energy → On** if you want automatic energy refills. This allows Gold to be spent when necessary.
4. Click **Auto Missions**. You can now switch to another tab or application.
5. To end automation, return to the game tab, open the extension and click **Stop**.

Chrome and the game tab must remain open. System sleep, connection loss or a fully frozen tab may interrupt automation. Manual clicks on the game page stop automation.

### 🛠️ Troubleshooting

| Issue | Solution |
| :--- | :--- |
| Auto Missions is disabled | Return to The Godfather main screen or refresh the page. |
| Background mode / Background session ended | Check that you are using Chrome 118+. Reload the extension, refresh the game and restart automation. Close any active DevTools session. |
| Missions do not progress in another tab | Add the game to the always-active sites list. Make sure the extension is up to date and refresh the game. |
| NPC is not highlighted | Close mission or drink panels, return to the main screen and wait for the mission scan to finish. |
| 10/10 limit warning | Check remaining free drinks. Automatic refills stop when none are left at the paid-drink limit. |

### 🔄 What's new in v2.9.8

- Mode changes are acknowledged by the game page; outdated content scripts prompt a page refresh.
- When the selected reward is absent from the NPC tooltip, the mission preview is checked without starting it.
- At the paid-drink limit, the bartender's panel is checked even while automation is off. This read-only check never purchases drinks.

### What's new in v2.9.7

- Three mutually exclusive icon buttons: XP (green), Cash (red) and Activity Points (orange).
- NPC highlighting and Auto Missions use the same target; available energy does not affect the ranking.
- When Auto Refill is enabled, refills target the energy required by the best mission for the selected mode.
- XP is the default on page load. If a mission or drink action is already in progress, a target change takes effect on the next mission selection.

### What's new in v2.9.6

- NPC highlighting and automatic mission selection are now independent of available energy.
- Refills now target the energy required by the most efficient mission, rather than the cheapest mission.
- If Auto Refill Energy is off, automation stops when there is not enough energy for the best mission.

### What's new in v2.9.5

- Improved animation-frame scheduling for background tabs and minimized Chrome windows.
- More resilient mission cycles with Chrome focus emulation and a background service worker.
- Fixed Auto Missions start commands conflicting with status updates.
- Preserved free-drink handling, `10+N/10` display and independent NPC highlighting from previous releases.

---

## 💬 Support

- **Discord:** `burhany`
- **GitHub:** [BurhanYslmn/GoodgameGangster](https://github.com/BurhanYslmn/GoodgameGangster)
- **Game:** [Mafia Reborn – The Godfather](https://mafiareborn.com/game/godfather)

## 📚 Chrome references

- [Chrome performance settings](https://support.google.com/chrome/answer/12929150)
- [Chrome debugger API](https://developer.chrome.com/docs/extensions/reference/api/debugger)
- [Chrome command-line flags](https://github.com/GoogleChrome/chrome-launcher/blob/main/docs/chrome-flags-for-tools.md)

---

*Bu eklenti bağımsız bir projedir. Kullanırken oyunun kurallarına dikkat et.*

*This is an independent project. Follow the game's rules when using it.*
