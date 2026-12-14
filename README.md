# Feedback Radar

Kullanıcı geri bildirimlerini (uygulama mağazası yorumları, destek talepleri, anket cevapları) LLM ile analiz eden ve
**hangi sorunun önce çözülmesi gerektiğini RICE çerçevesiyle sıralayan** bir ürün yönetimi aracı.

> _An LLM-powered product tool that clusters user feedback into themes and ranks them with the RICE framework._

![Feedback Radar dashboard: RICE'a göre sıralı temalar ve kategori bazında duygu dağılımı](docs/dashboard.png)

<sub>Görüntü, örnek veri anahtar kelime tabanlı (heuristic) motorla analiz edilerek alındı.</sub>

## Neden?

Bir ürün yöneticisi her hafta yüzlerce yorum alır ama hepsini okuyup "en çok kimi, ne kadar etkileyen sorun hangisi?"
sorusunu cevaplamak saatler sürer. Sonuçta öncelikler genelde en son okunan ya da en yüksek sesle söylenen yoruma göre
belirlenir. Feedback Radar bu okumayı LLM'e yaptırır, sıralamayı ise şeffaf ve tartışılabilir bir formüle (RICE)
bırakır: Model temaları bulur ve tahmin yapar, karar ve son söz ekipte kalır.

## Ne yapar?

1. **Topla:** CSV yükle (`text`/`yorum` sütunu zorunlu; `source`, `rating`, `date` isteğe bağlı).
2. **Anla:** Her geri bildirim için duygu (olumlu/nötr/olumsuz), kategori (hata, özellik isteği, kullanılabilirlik,
   performans, fiyat, övgü), 15 kelimelik özet ve kısa bir konu etiketi çıkarılır.
3. **Birleştir:** Benzer konu etiketleri en fazla 10 ürün temasında toplanır.
4. **Önceliklendir:** Her tema için `RICE = Erişim × Etki × Güven ÷ Efor` hesaplanır. Erişim gerçek yorum
   sayısıdır; etki, güven ve efor modelin tahminidir. PM eforu ekibin tahminiyle düzeltebilir, sıralama anında güncellenir.

Örnek CSV:

```csv
text,source,rating,date
"Telefonu kilitleyince sayaç sıfırlanıyor, çok sinir bozucu.",play_store,1,03.11.2026
"Karanlık mod eklense süper olur.",app_store,4,05.11.2026
```

Ayraç olarak virgül veya noktalı virgül, tarih olarak `GG.AA.YYYY` veya ISO biçimi kabul edilir; en fazla 2000 satır.

## Ekran görüntüleri (geliştiriliyor)

Destek talepleri ve hata bildirimlerinin önemli bir kısmı metinle değil ekran görüntüsüyle gelir: "şurası bozuk" yazıp
ekranı paylaşırlar. Bu görseller analiz dışında kaldığında temalar eksik çıkar. Amaç, ekran görüntülerindeki arayüz
öğelerini (buton, form alanı, menü…) bir nesne tespit modeliyle bulup şikâyetleri ekrandaki öğelerle eşleştirmek.

Adımlar:

- [x] Ekran görüntüsü yükleme ve galeri
- [ ] Tarayıcıda kutu çizerek etiketleme, YOLO formatında dışa aktarma
- [ ] Sentetik eğitim verisi: arayüz sayfaları üretip etiketleri DOM'dan otomatik çıkarma
- [ ] Nesne tespit modeli: sentetik veriyle eğitim, elle etiketlenmiş gerçek görüntülerle doğrulama
- [ ] Değerlendirme paneli: mAP, sınıf bazında hata analizi, modelin yanıldığı görseller
- [ ] Tespit edilen öğeleri geri bildirim temalarıyla ilişkilendirme

Yükleme tarafında dosya türüne uzantıdan ya da tarayıcının bildirdiği MIME tipinden değil, dosyanın ilk baytlarından
karar verilir (`src/lib/image.ts`); boyutlar da ek bir kütüphane olmadan başlıktan okunur. Dosyalar diske sunucunun
ürettiği adlarla yazılır, galeri `next/image` ile küçük ve tembel yüklenen önizlemeler gösterir.

## Mimari

```mermaid
flowchart LR
  CSV[CSV yükleme] -->|papaparse + doğrulama| DB[(PostgreSQL)]
  DB --> P[Analiz pipeline'ı]
  P -->|40'lık partiler, 3 paralel| C1[Sınıflandırma<br/>effort: low]
  C1 --> DB
  DB -->|etiket özetleri| C2[Tema birleştirme<br/>effort: medium]
  C2 --> R[RICE hesaplama]
  R --> DB
  DB --> UI[Dashboard]
```

- **`Analyzer` arayüzü** (`src/lib/analysis/types.ts`): Pipeline hangi motorun çalıştığını bilmez.
  - `ClaudeAnalyzer`: Anthropic SDK, Zod şemasıyla **yapılandırılmış çıktı** (`messages.parse`), reddetme durumunda
    sunucu tarafı yedek model (`fallbacks`), token kullanımı kaydı.
  - `HeuristicAnalyzer`: Türkçe anahtar kelime tabanlı motor. API anahtarı olmadan demo ve testler için; LLM ile
    farkı görmek için karşılaştırma tabanı.
- **Deterministik RICE** (`src/lib/analysis/rice.ts`): Model serbest sayı döndürse bile değerler çerçevenin ölçeğine
  oturtulur (etki 0.25–3, güven 0.5–1, efor 0.5–20 kişi-hafta). Skor kodda hesaplanır, modelde değil.
- **Dayanıklılık:** Model bir öğeyi atlarsa ya da var olmayan bir kimlik uydurursa öğe analiz edilmemiş kalır ve sonraki
  çalıştırmada tekrar denenir. Her çalıştırma `AnalysisRun` kaydı bırakır (durum, hata, token).
- **Prompt injection'a karşı:** Geri bildirim metni kullanıcı mesajında veri olarak gider; sistem talimatı metindeki
  talimatların uygulanmamasını söyler.

### Klasör yapısı

```
src/
  app/                    Sayfalar ve server action'lar (actions.ts)
  components/             Arayüz bileşenleri (grafik, içe aktarma paneli)
  lib/
    analysis/             Analiz motorları, pipeline, RICE ve yardımcılar (+ testler)
    csv.ts                CSV ayrıştırma ve doğrulama
    queries.ts            Dashboard sorguları
prisma/                   Şema ve migration'lar
data/sample-feedback.csv  Kurgusal örnek veri (60 yorum)
```

## Teknolojiler

Next.js 16 (App Router, Server Actions, Cache Components) · React 19 · TypeScript · Tailwind CSS 4 · Prisma 7 +
PostgreSQL · Anthropic SDK (Claude) · Zod · Recharts · Vitest · Biome · GitHub Actions

## Yerelde çalıştırma

Gereksinimler: [Bun](https://bun.sh) 1.3+, Docker.

```bash
bun install
cp .env.example .env          # ANTHROPIC_API_KEY'i girersen Claude, boş bırakırsan heuristic motor çalışır
bun run db:up                 # Postgres'i 5440 portunda başlatır
bun run db:deploy             # migration'ları uygular
bun dev
```

`http://localhost:3000` → proje oluştur → **Örnek veriyi ekle** (kurgusal bir ders planlayıcı uygulaması için 60 yorum)
→ **Analizi başlat**.

| Ortam değişkeni     | Açıklama                                                      |
| ------------------- | ------------------------------------------------------------- |
| `DATABASE_URL`      | PostgreSQL bağlantısı                                         |
| `ANTHROPIC_API_KEY` | Varsa analiz Claude ile yapılır                               |
| `ANALYZER`          | `claude` veya `heuristic` ile motoru zorla                    |
| `ANTHROPIC_MODEL`   | Varsayılan `claude-opus-5-5`                                  |
| `STORAGE_DIR`       | Yüklenen ekran görüntülerinin klasörü; varsayılan `./storage` |

## Komutlar

```bash
bun run test        # Vitest (ağa çıkmaz; Claude istemcisi taklit edilir)
bun run typecheck
bun run lint        # Biome
bun run build
```

## Bilinen sınırlamalar

- **Kimlik doğrulama yok.** Herkes proje oluşturabilir ve analiz başlatabilir. Bu yüzden herkese açık bir demoyu
  `ANTHROPIC_API_KEY` ile yayınlamayın; anahtarsız (heuristic) modda maliyet riski yoktur.
- **Heuristic motor konu çıkaramaz.** Anahtar kelimelerle yalnızca kategori bulur; temalar bu modda kategorilerle aynıdır.
  "Arka planda duran zamanlayıcı" gibi somut temalar Claude modunda çıkar.
- **Analiz istek içinde çalışır.** Birkaç bin yorumluk veri setlerinde bir arka plan iş kuyruğu gerekir.
- Örnek veri kurgusaldır; "Odakla" gerçek bir uygulama değildir.

## Yol haritası

- [ ] Uygulama mağazası yorumlarını doğrudan çekme (App Store / Google Play)
- [ ] Embedding ile anlamsal arama ve tekrar eden yorumları bulma
- [ ] Zaman içinde tema eğilimi (bu hafta artan sorunlar)
- [ ] Kimlik doğrulama ve çok kullanıcılı projeler
- [ ] Message Batches API ile büyük veri setlerinde %50 daha ucuz analiz
- [ ] Claude ve heuristic motoru etiketli bir veri setinde karşılaştıran değerlendirme (eval) betiği

## Lisans

[MIT](LICENSE)
