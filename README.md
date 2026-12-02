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

