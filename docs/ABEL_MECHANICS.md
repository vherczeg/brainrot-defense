# Ábel játékmechanikái

A fejlesztés a [#11-es Multiverzum PR](https://github.com/vherczeg/brainrot-defense/pull/11)
ágára készül. A kiindulási commit `6f37998`.

- Ábel Szerencsecsillagának első lehetséges hulláma profiltól függően az 5–9. hullám.
  A további alkalmak között 20–31 hullámnyi előrehaladás van. A csillagot a felkészülés
  látható, a védők mellett elhelyezett oldalsávja aktiválja. A megjelenés és a lejárati idő bekerül a profilba.
  A harcos megőrzi az azonosítóját, XP-jét és mezőjét, és a profil egyetlen frissítésben
  rögzíti a ranglépést és a beváltást. Azonos profil korábbi mentésének importálásakor
  a legutóbbi csillag határideje és beváltása megmarad.
- A kampányban a határ a 10. merge-rang. Az első Multiverzum-belépéstől 12 a határ
  a korábbi hullámok gyakorlásakor is. A 11. és 12. rang lépésenként 24%-kal növeli
  a támadást és 27%-kal az életerőt. Az 1–10. rang meglévő fejlődési görbéje érvényes.
- A bolt a jelenleg birtokolt legmagasabb, azonos típusú rangig enged választani.
  Az alapárat rangonként megduplázza a kézi egyesítés. A közvetlen vásárlás erre
  50% felárat számít, az 1. rang kivételével. Az új harcos 0 XP-vel érkezik.
- A korábbi mentések ugyanazzal a sémaverzióval betölthetők. Az új adatok opcionálisak.
  Az új magas rangú egységek importja a Multiverzumot feloldott profilokra korlátozott.

## Ellenőrzés

- [x] Szabályok és mentési kompatibilitás egység- és integrációs tesztekkel.
- [x] Valódi egér, érintés és billentyűzet asztali és mobil böngészőben.
- [x] Kampány és Multiverzum szimulációja.
- A teljes GitHub Actions-ellenőrzés a [#11-es PR-on](https://github.com/vherczeg/brainrot-defense/pull/11/checks) követhető.

A célzott böngészőtesztek az `npx playwright test tests/e2e/abel-mechanics.spec.ts`
paranccsal futtathatók. A gazdasági és csataszimulációt az
`npx vite-node scripts/balanceAbel.ts` ismétli meg.

## Az első mérés eredménye

12 kampányfuttatás, egy 500 hullámos referenciafutás, 240 felkészítő csata és
2592 célzott Multiverzum-csata összesen 4647 szimulált csatát adott. A kampányban
profilonként négy csillagot használt a modell. A két Végtelen párban 67 helyett
26 vereség történt. Az egyik csillag nélküli futás a 91. hullámig jutott, míg
ugyanez a profil négy csillaggal befejezte a 100. hullámot.

A 18 tagú, azonos rangú sereg a benchmarkban kézi építéssel 674 000 érmébe,
a rangválasztót használva 870 100 érmébe került. Az utóbbi esetben a mért
vásárlások száma 3583-ról 1548-ra, az egyesítéseké 3568-ról 1533-ra csökkent.
A csapatok harci eredménye közel azonos volt. A legendás változat a Végtelen
999. hullámon átlagosan 61,4 másodperc alatt győzött a kézzel épített csapat
70,1 másodpercével szemben. Mindkét összeállítás 32/32-szer nyert ebben a
próbában. Ezek előrehaladott, felkészített seregek mérései.

További 768 csata futott 14 férőhellyel, 21-es Sereg ereje és Sereg szíve
fejlesztéssel. A Végtelen 999. hullámon a 10. rangig fejlődött sereg 20/32,
a legendás sereg 32/32 csatát nyert. A két mérés összesen 5415 csatát fed le.

