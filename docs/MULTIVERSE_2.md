# Szuper Boss Multiverzum 2.0

A fejlesztés célága a [#11-es PR](https://github.com/vherczeg/brainrot-defense/pull/11).
Kiindulás: `315a9f5`. A #13-as időmérőjavítás a mainen `7b35297` lett, és a
PR már tartalmazza ugyanezt a javítást. Az éles verzió átadása külön döntés.

## Munkaszakaszok

- [x] Dzsungel: profilonként állandó különleges hullámok, regeneráció, finálé, böngészőpróba.
- [x] A többi világ, veszélyjelzések, taktika és ellenfélelőnézet.
- [x] Csataelemzés, ünneplés, trófeaszoba, visszafelé kompatibilis adatok.
- [ ] Valódi gazdasággal tesztelt előrehaladás, több száz felállás, nehézségi eredmények.
- [ ] Grafikus próba mind a kilenc világban, teljes tesztkészlet, #11 frissítése és CI.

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

A mentési sémát csak opcionális mezőkkel bővítjük. A már teljesített világok
trófeái visszamenőleg is láthatók lesznek. A régi mentésekhez hiányzó harci
rekordokat a játék az első rögzített eredménytől gyűjti.
