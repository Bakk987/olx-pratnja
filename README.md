# OLX Praćenje

Web aplikacija za praćenje oglasa na **OLX.ba**:

- **Spremljene pretrage** – npr. „golf 7”, kategorija *Automobili*, do 15.000 KM, kubikaža 2.0, transmisija *Manuelni*.
  Čim se na OLX-u pojavi novi oglas koji odgovara, dobijete obavijest. Radi za **svaku kategoriju** – filteri
  (gorivo, godište, kilometraža, broj soba, memorija…) se automatski učitavaju s OLX-a za odabranu kategoriju.
- **Praćenje cijene postojećeg oglasa** – zalijepite link oglasa, dobijete obavijest kad se cijena promijeni,
  kad padne ispod vaše ciljne cijene, ili kad oglas nestane. Historija cijene s grafikonom.
- **Korisnički nalozi** (Firebase Auth: email/lozinka ili Google) – sve pretrage, praćeni oglasi, obavijesti i
  postavke se čuvaju u Firestore bazi.
- **Obavijesti**: u aplikaciji (uživo), web push na računar/mobitel (Firebase Cloud Messaging) i opcionalno email.

## Kako radi

```
 ┌──────────────┐   Firestore (živo)   ┌──────────────────┐
 │  web (React) │ ◄──────────────────► │ Firebase         │
 │  Vite        │                      │ Auth + Firestore │
 └──────┬───────┘                      │ + Messaging      │
        │ /api (kategorije, pregled,   └────────▲─────────┘
        │  dodavanje oglasa)                    │ Admin SDK
 ┌──────▼───────────────────────────────────────┴─────────┐
 │ server (Node/Express)                                  │
 │  • proxy prema api.olx.ba (browser ne može zbog CORS)  │
 │  • svakih N minuta: za svakog korisnika provjeri       │
 │    pretrage i praćene oglase → upiše obavijest,        │
 │    pošalje push / email                                │
 └────────────────────────────────────────────────────────┘
```

Server koristi javni OLX API (`api.olx.ba/search`, `/listings/{id}`, `/categories/{id}/attributes`), sortira po
datumu i pamti već viđene oglase. Pri prvoj provjeri nove pretrage samo „upozna” postojeće oglase (da ne dobijete
100 obavijesti odjednom); nakon toga javlja svaki novi. Filteri atributa (npr. kubikaža, mjenjač) provjeravaju se
na detaljima svakog novog oglasa.

## Podešavanje (jednom)

### 1. Firebase projekat

1. Otvorite <https://console.firebase.google.com> → **Add project**.
2. **Build → Authentication → Get started** → uključite **Email/Password** i (po želji) **Google**.
3. **Build → Firestore Database → Create database** (production mode, regija npr. `eur3`).
4. Pravila baze: zalijepite sadržaj `firestore.rules` u **Firestore → Rules → Publish**
   (ili `npx firebase-tools deploy --only firestore:rules`).
5. **Project settings → General → Your apps → Web (`</>`)** → registrujte aplikaciju i kopirajte config.
6. **Project settings → Cloud Messaging → Web Push certificates → Generate key pair** → kopirajte ključ (VAPID).
7. **Project settings → Service accounts → Generate new private key** → spremite fajl kao
   `server/service-account.json` (ne dijelite ga i ne stavljajte na GitHub!).

### 2. Konfiguracija

```bash
cp web/.env.example web/.env          # upišite Firebase config + VAPID ključ
cp server/.env.example server/.env    # putanja do service-account.json, interval, (opc.) SMTP
```

### 3. Instalacija i pokretanje (razvoj)

```bash
npm run install:all
npm run dev:server     # terminal 1 → http://localhost:3001
npm run dev:web        # terminal 2 → http://localhost:5173
```

Otvorite <http://localhost:5173>, napravite nalog, pa u **Postavke** kliknite „Uključi na ovom uređaju” za push.

## Produkcija

Server servira i izgrađeni frontend, pa je dovoljan jedan proces:

```bash
npm run build      # napravi web/dist
npm start          # server na PORT (zadano 3001) – aplikacija + API + periodične provjere
```

Server mora raditi stalno da bi provjere išle (VPS, Raspberry Pi, Render/Railway/Fly.io…). Na hostingu bez
fajlova koristite `FIREBASE_SERVICE_ACCOUNT_JSON` umjesto putanje. Postavite `APP_URL` na javnu adresu, i dodajte
tu domenu u **Firebase → Authentication → Settings → Authorized domains**.

Alternativa bez stalno upaljenog servera: `npm --prefix server run check-once` (jedna provjera pa izlaz) preko
crona, npr. `*/5 * * * *`.

**Push na mobitelu:** Android/Chrome radi odmah. Na iPhone-u (iOS 16.4+) aplikaciju treba dodati na početni ekran
(Share → *Add to Home Screen*) i otvoriti je odatle. Push zahtijeva HTTPS (osim na `localhost`).

**Email (opcionalno):** popunite `SMTP_*` u `server/.env` (npr. Gmail sa *App password*), pa korisnik u
Postavkama uključi „Šalji obavijesti i na email”.

## Struktura baze (Firestore)

```
users/{uid}                      email, displayName, fcmTokens[], settings{push,email,emailAddress}
users/{uid}/searches/{id}        name, q, titleMode, categoryPath[], categoryId, priceFrom, priceTo,
                                 attrs[{id,name,inputType,value|min|max}], active,
                                 initialized, seenIds[], matchCount, recentMatches[], lastCheckedAt
users/{uid}/tracked/{listingId}  title, url, image, initialPrice, currentPrice, lowestPrice, targetPrice,
                                 notifyOn(any|down), priceHistory[{price,at}], active, status
users/{uid}/notifications/{id}   type(new_listing|price_change|target_reached|listing_removed),
                                 title, body, url, image, read, createdAt
```

## Napomene

- OLX.ba nema zvanični javni API za ovo; aplikacija koristi isti API koji koristi njihova stranica. Zahtjevi idu
  jedan po jedan s razmakom (`OLX_MIN_REQUEST_GAP_MS`), a interval nemojte stavljati ispod par minuta.
- Ako OLX promijeni API, prilagodbe su u `server/src/olx.js`.
