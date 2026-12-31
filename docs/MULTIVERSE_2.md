# Szuper Boss Multiverzum 2.0

A fejlesztés célága a [#11-es PR](https://github.com/vherczeg/brainrot-defense/pull/11).
Kiindulás: `315a9f5`. A #13-as időmérőjavítás a mainen `7b35297` lett, és a
PR már tartalmazza ugyanezt a javítást. Az éles verzió átadása külön döntés.

## Munkaszakaszok

- [x] Dzsungel: profilonként állandó különleges hullámok, regeneráció, finálé, böngészőpróba.
- [x] A többi világ, veszélyjelzések, taktika és ellenfélelőnézet.
- [x] Csataelemzés, ünneplés, trófeaszoba, visszafelé kompatibilis adatok.
- [x] Valódi gazdasággal tesztelt előrehaladás, több száz felállás, nehézségi eredmények.
- [x] Grafikus próba mind a kilenc világban, #11 frissítése.
- [ ] A teljes GitHub Actions-futás ellenőrzése.

## Kipróbálás és ellenőrzés

- Helyi fejlesztői indítás: `npm run dev`. A 100. hullám befejezése után a
  főmenüből is választható a Multiverzum.
- Balanszmérés: `npx vite-node scripts/balanceMultiverse.ts`. A kampányfutások
  vásárolnak, egyesítenek, bővítenek, fejlesztenek és szükség esetén gyakorolnak.
  A mentési pontokon a szimulátor különböző felállásokat és taktikákat próbál ki.
- A szerepkörök új együttműködése a Multiverzumban: a Rinó a közelében
  védi a többieket, a Bagoly által lassított boss könnyebben sebezhető,
  a Skorpió villáma pedig két közeli célpontra is átugorhat.
- A bossok saját szerepköre és szintje megmarad. A sokbosszos felállások
  együttes életerejét és támadását a hullám létszámához és szakaszához
  igazítjuk. A különleges eseményeknél az előnézet jelzi a szabályt.

## Az első ellenőrzések eredménye

- 12 kampányfuttatás a tényleges gazdasággal (6516 csata), 252 külön auditprofil
  (1728 csata) és 144 külön próba a 999. hullámon. A 999. hullámos csapatot
  a Normál kampány futtatása során vásároltuk és egyesítettük.
- A 999. hullám Végtelenen a Villámháborúval és a Totális támadással egyaránt
  12/12 győzelmet hozott. A Kiegyensúlyozott és a Vasfal 0/12-t. A 18-as
  seregben kilenc 10. rangú Krokodil és egy-egy 1–9. rangú Krokodil volt.
- A hosszú, Nehéz és Végtelen kampányfuttatások még találtak falakat. Ez a
  #11 leírásában külön szerepel a 999. hullám győztes próbáitól.
- A 2026-12-30-i Actions-futásban a lint, a TypeScript, az 504 unit és
  integration teszt, a build és az asset-ellenőrzés átment. A böngészőteszt
  176 sikeres teszt mellett két Dzsungel-próbán hibázott. A teszt a gyors
  győzelem és a „Feladás” közötti időzítéstől függött. A választott taktika
  visszatöltését most a csata előtt ellenőrzi, majd megvárja az élő csataórát.

A mentési sémát csak opcionális mezőkkel bővítjük. A már teljesített világok
trófeái visszamenőleg is láthatók lesznek. A régi mentésekhez hiányzó harci
rekordokat a játék az első rögzített eredménytől gyűjti.
