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
- [ ] Kampány és Multiverzum szimulációja és a teljes GitHub Actions-futás.

A célzott asztali és mobil böngészőteszt parancsa: `npx playwright test tests/e2e/abel-mechanics.spec.ts`.
A megismételhető gazdasági és csataszimuláció parancsa: `npx vite-node scripts/balanceAbel.ts`.

