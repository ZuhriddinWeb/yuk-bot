# Yuk Logistika — Telegram bot + Mini App

Admin yuk joylaydi, haydovchilar hududini tanlab faol yuklarni ko‘radi va yuk egasi bilan bog‘lanadi.

```
yuk-bot/
├── server/     Node.js + TypeScript: Fastify API, grammY bot, Knex (SQLite | MySQL), cron
├── miniapp/    React + Vite: Telegram Mini App (haydovchi + admin panel)
├── package.json  Railway uchun build/start
└── railway.json
```

## 1. Localda ishga tushirish (SQLite)

Talab: Node.js 20+.

```bash
# 1) Paketlar
cd server && npm install
cd ../miniapp && npm install

# 2) .env fayllar
cd ../server && cp .env.example .env        # BOT_TOKEN, ADMIN_IDS ni to'ldiring
cd ../miniapp && cp .env.example .env.local  # VITE_DEV_USER_ID = sizning Telegram ID

# 3) Server (1-terminal). Birinchi ishga tushganda jadvallar va viloyatlar avtomatik yaratiladi
cd server && npm run dev

# 4) Mini App (2-terminal)
cd miniapp && npm run dev
```

- Brauzerda **http://localhost:5173** ni oching. `DEV_AUTH_BYPASS=true` bo‘lgani uchun Telegram'siz ishlaydi, foydalanuvchi `VITE_DEV_USER_ID` bo‘ladi.
  Bu ID `ADMIN_IDS` da bo‘lsa, bosh sahifada qalqon belgisi chiqadi, u admin panelni ochadi.
- Bot localda **polling** rejimida ishlaydi: Telegram'da botga `/start` yozing.
- O‘z Telegram ID'ingizni bilish uchun @userinfobot ga yozing.

### Mini App'ni Telegram ichida localda sinash

Telegram Mini App faqat **HTTPS** manzilni ochadi. Tunnel oching:

```bash
cloudflared tunnel --url http://localhost:5173
# yoki: ngrok http 5173
```

Chiqqan `https://...` manzilni `server/.env` dagi `WEBAPP_URL` ga yozing va serverni qayta ishga tushiring.
Shunda botda "Yuklarni ko‘rish" tugmasi va pastki menyuda "Yuklar" tugmasi paydo bo‘ladi.

## 2. Railway'ga joylash (MySQL)

1. Kodni GitHub'ga yuklang (`.env` fayllar yuklanmaydi, `.gitignore` da).
2. Railway → **New Project → Deploy from GitHub** → shu repo.
3. Shu loyihaga **+ New → Database → MySQL** qo‘shing.
4. Servis **Variables** bo‘limiga `server/.env.production.example` dagi qiymatlarni kiriting.
   `DATABASE_URL` uchun `${{MySQL.MYSQL_URL}}` havolasini tanlang.
5. **Settings → Networking → Generate Domain**. Olingan manzilni `PUBLIC_URL` va `WEBAPP_URL` ga yozing.
6. Deploy. Server ishga tushganda:
   - MySQL'da jadvallar yaratiladi (migratsiya) va boshlang‘ich viloyatlar qo‘shiladi;
   - webhook `PUBLIC_URL/bot/webhook` ga o‘rnatiladi;
   - Mini App shu domenning o‘zidan beriladi.
7. @BotFather → Bot Settings → **Configure Mini App** → URL = `WEBAPP_URL`, short name = `app`.
   Keyin `MINIAPP_LINK=https://t.me/<bot_username>/app`. Bu havola kanal postlaridagi tugma uchun kerak.
8. Kanalga avto-post uchun botni kanalga **admin** qiling va `CHANNEL_ID` ni yozing.

Tekshirish: `https://<domen>/health` → `{"ok":true,"db":"mysql"}`.

## Asosiy imkoniyatlar

**Haydovchi:** davlat → viloyat (yuklar soni avtomatik) → faol yuklar → tafsilot → qo‘ng‘iroq yoki Telegram.
Filtrlar: qayerga, mashina turi. Saqlanganlar. Obunalar: mos yuk chiqqanda bot xabar yuboradi.

**Admin** (faqat `ADMIN_IDS`):
- yuk qo‘shish, tahrirlash, nusxalash, yopish, o‘chirish, muddatini uzaytirish;
- statistika: faol, bugun tugaydigan, arxiv, davlat va viloyatlar bo‘yicha;
- har bir yuk bo‘yicha ko‘rishlar, qo‘ng‘iroq va Telegram bosishlari;
- foydalanuvchilarni qidirish va bloklash;
- davlat va viloyatlarni qo‘shish, yashirish, tartiblash, nomini o‘zgartirish.

**Avto-arxiv:** ro‘yxatlar `expires_at > hozir` bo‘yicha filtrlanadi, shuning uchun muddati o‘tgan yuk darhol yashirinadi.
Har 10 daqiqada cron ularni bazada `archived` statusiga o‘tkazadi.
Tugash sanasi `TZ_OFFSET` bo‘yicha o‘sha kunning 23:59:59 da tugaydi.

## Spravochniklar va sozlamalar (admin)

Kodga qattiq yozilgan ro‘yxatlar yo‘q — hammasini admin o‘zi to‘ldiradi:

| Ro‘yxat | Qayerda ishlatiladi |
|---|---|
| Davlat va viloyatlar | hudud tanlash, yuk qo‘shish, obunalar |
| Transport turlari | yuk qo‘shish, filtr, obunalar |
| Yuk nomlari | yuk qo‘shishda tez tanlash |
| To‘lov turlari | yuk qo‘shish |
| Valyutalar (kod + belgi) | narx |
| Umumiy: standart telefon/Telegram, e’lon muddati, kanalga avto-post | yangi yuk |

- **Mini App:** Admin → **Sozlamalar** (qo‘shish, nomini o‘zgartirish, yashirish, tartiblash, o‘chirish).
- **Bot:** 🛠 Admin panel → **📚 Spravochniklar** / **⚙️ Sozlamalar**. Hududlar uzun ro‘yxat bo‘lgani uchun Mini App’da.
- Birinchi ishga tushishda standart qiymatlar qo‘shiladi (migratsiya `002_dictionaries`).
- Transport yoki to‘lov turi nomi o‘zgarsa, eski yuklar va obunalar ham yangilanadi. Yashirilgan element eski yuklarda qoladi.

## API qisqacha

Barcha so‘rovlar `Authorization: tma <initData>` sarlavhasi bilan yuboriladi. Server imzoni `BOT_TOKEN` orqali tekshiradi.

| Metod | Yo‘l | Vazifasi |
|---|---|---|
| GET | `/api/me` | joriy foydalanuvchi, `isAdmin` |
| GET | `/api/regions` | davlatlar → viloyatlar + yuklar soni |
| GET | `/api/loads?regionId=&countryId=&toCountryId=&truckType=` | faol yuklar |
| GET | `/api/loads/:id` | tafsilot (+1 ko‘rish) |
| POST | `/api/loads/:id/contact` `{type: call\|tg}` | bosishni hisoblash; `call` da bot kontaktni chatga yuboradi |
| GET/POST/DELETE | `/api/saved[/:id]` | saqlanganlar |
| GET/POST/PATCH/DELETE | `/api/subscriptions[/:id]` | obunalar |
| GET | `/api/dicts` | faol spravochniklar + sozlamalar |
| * | `/api/admin/...` | stats, loads, users, regions, countries, dicts, settings |
