# Brainrot Defense: Chaos Invasion – Definitive Edition

Átadás 2026. december 28-án. A kész változat a helyi munkafában van.

## Munkakörnyezet és folytatás

- A fejlesztés az M2-es `36bda66` verzióból indult. A PC-ről az Asus laptopra költözéshez az átadás külön PR-ágra kerül a távoli M3-as `main` tetején. A PR ellenőrzésre készül. A közzététel külön művelet.
- A felhasználó folytatási kérése szerinti, egyszeri, azonos helyi szálra kapcsolt Codex-ütemezést létrehoztuk 2026. december 28. 13:13-ra (Europe/Budapest). Aktívként ellenőrizve. Csak akkor kezdjen módosítani, ha az eredeti futás már nem dolgozik.
- Az eredeti részletes kérés a beszélgetés csatolt szövegfájlja. A későbbi kiemelt követelmény a professzionális, anatómiafüggő és képkockasebességtől független animáció, valamint annak tényleges játékvideós ellenőrzése.

## Újabb ellenőrzési pont

- Az egyszeri folytatás időben elindult. A Codex a folytatás elején 93% szabad ötórás keretet jelzett.
- Elkészült az interpolált harctéri megjelenítés és a WebGL-en futó, végtagokra súlyozott Phaser-háló. A járás a megtett úthoz kötött, a támadás külön felkészülési, találati és levezetési szakaszt kapott. Elkészült a 20. hullám első WebGL-videója, a megjelölt képkockákat Chrome-ban dekódoltuk és áttekintettük.
- A végleges sólyomfestmény és szárnyanimáció, a lézer- és villámeffekt, a pályabetöltési visszajelzés, valamint a Tükörinvázió pontosabb előnézete az első E2E futás után került be. Ezekkel a változtatásokkal a production build és a böngészős mérés megismétlődött.
- A folytatás első teljes mérése 457 zöld Vitest-tesztet és 122 zöld Playwright-esetet adott. A Playwright 18 kihagyása eltérő eszközre korlátozott vagy külön kapcsolható képfelvételi eset. Érintés, mentésmigráció, offline újranyitás, valamint a 10., 20., 100. hullám sikeresen futott. A véglegesített változathoz újramérés indult.
- Az új, élő játékból felvevő kiegészítő QA futtatása `node scripts/qa-definitive-animation.mjs <kimenet>` a production build után. A játék videójához a helyi böngésző MediaRecorder API-ja elég.

## Elkészült és ellenőrzött

- A 100 hullámos kampányt tartalmazó `origin/feature/m3.7-defeat-rewards` (`d594d30`) a `main` közvetlen leszármazottja. A meglévő fejlesztéseket munkafás diffként alkalmaztuk, a Git ág és a HEAD változtatása nélkül. Így bekerült a négy nehézség, Ábel sólyma, a főellenfelek, meglepetéshullámok, a négy játszható egységtípus, az eladás, a fejlesztések, a Tükörinvázió és a mentési migrációk. A nagy történeti QA-képek és nyers riportok nem kerültek át.
- Alapállapotban `npm.cmd test` 273/273, a kiinduló feature-ág alkalmazása után 452/452 sikeres. Mindkét állapot típusellenőrzése sikeres volt. A képes krokodil- és arénareferencia production buildje is lefutott.
- Telepítés Windowson `npm.cmd ci`. Ez a környezet a csomagletöltéshez a Windows rendszer tanúsítványtárát igényelte, a Node `--use-system-ca` opciójával.
- A Chrome-ban elkészült az eredeti menü, aréna és harc képe, valamint a krokodil és az aréna első integrált referenciájának képe. Fájlok a szál vizualizációs mappájában `before-*.png` és `reference-*.png`. A referencia animációs minősége még nem végleges.
- Javítottuk a bolt kapacitásjelzését a bővítési sorhoz. A bolt elveti a natív dupla kattintás második aktiválását. A pályabővítés vezérlője egy feladaton belül is kiszűri az ismétlődő kérést. Két külön vásárlási művelet továbbra is két tételt enged.
- A mobilos mentéstesztnél egy gyors újratöltés megelőzte az IndexedDB-írás befejezését. A felület most a legfrissebb mentés tényleges befejezését jelzi, a teszt ezt megvárja újratöltés előtt.

## Végleges kampánymérés

A 14 stratégia 10 profilmagon és négy nehézségen futott. A szimulátor a játék csataseed-képletét, a Tükörinvázió tényleges hullámfeloldását és az élő egységárakat használja. Az egységeladás csak megfizethető, eltérő egységre váltáskor történik, legfeljebb egyszer egy felkészülés alatt. Ez megszüntette a korábbi szimulátor saját, egyes seregeket kivéreztető visszavásárlási hurkát. A kezdő és a migrált profilok rendes játékvagyonnal indultak. A vereségeket, a gold farmolását és az Őrzőpajzsot használó stratégiát is mértük. Hullámonként 60 próbálkozás volt a határ.

| Nehézség | Eljutott a 100. hullám győzelméig | Összes vereség |
| --- | ---: | ---: |
| Könnyű | 130/140 | 657 |
| Normál | 130/140 | 2016 |
| Nehéz | 110/140 | 10264 |
| Végtelen | 73/140 | 16838 |
| **Összesen** | **443/560** | **29775** |

- A hat mezőre gyűjtő stratégia mind a tíz Könnyű és mind a tíz Normál futásban teljesítette a bővítést. Az érintett Nehéz és Végtelen futások öt mezőt szereztek. A teljes ár a mérés idején 210 000 arany volt. A szimuláció célzott hullámismétlésből és a kampányjutalmakból fedezte.
- A vegyes sereget és a pajzsot merev szabályokkal használó bot a Normál 40. hullámon rendszeresen elakadt. A Végtelen leggyakoribb elakadása a 10. hullám, a Nehéz módban a 100. hullám a szimulált stratégiák egyik komoly akadálya.
- A bolti árak, a hat bővítés ára és a Normál/Nehéz vereségjutalom 50/30 arany értéke maradt. A csata változatosságát az időzíthető Őrzőpajzs adja. Az ellenfelek sebzéséhez, HP-jához és a bossok időzítéséhez nem nyúltunk balanszkísérletként.
- Jelentések a helyi vizualizációs mappában `final-balance-{easy,normal,hard,extreme}.json`. A teljes minta újrafuttatható PowerShellben a `BALANCE_SEEDS=10` és a `BALANCE_DIFFICULTIES=easy,normal,hard,extreme` környezeti változókkal.

## Az első átadás grafikája és vizuális ellenőrzése

- 29 új WebP miniatűrhöz tartozik külön portré. Az öt arénával együtt a csomag 63 fájl és 2 039 224 bájt. A régebbi magas rangú krokodil- és skorpióformák, valamint a Mini Brainrot, a Páncélozott Csiga, az Árny Futó és a Mega Brainrot Gorilla ismert megjelenései továbbra is szerepelnek. A galériában 37 portrét dekódoltunk.
- A beépített ImageGen eredeti figurákat és színpadokat készített. A promptok egy közös, enyhén felülnézeti kamerát, meleg főfényt, hideg peremfényt, átlátszó hátteret és olvasható sziluettet kértek. Ábel sólymához barna tollazatot, nagy fekete karmokat, zöld mérget és külön mozgatható szárnyakat adtunk meg. A végleges csomag a `public/assets/definitive/` mappában van.
- A Phaser-háló szem-, fej-, farok-, végtag- és szárnyvezérlést használ. A lépések fázisa a megtett úthoz kötött. A két utolsó szimulációs állapot közötti interpoláció csak a renderpozíciót módosítja. A videós ellenőrzésnél egy irányváltásban a figura túlságosan elvékonyodott. A két teljes sziluett rövid átkeverése javítja ezt. A kamera és a harci szabályok külön maradnak.
- Blender és Blender MCP nem volt elérhető. A játék Phaser WebGL-en mutatja a részletes deformációt. Canvas2D alatt a kompatibilis képkockás animáció és az egyszerűbb megjelenítés használható. A rögzítés asztali Chrome-ban és Pixel 7 emulációban történt. A tényleges gyerek-tablet és Asus laptop teljesítményét helyben nem mértük.
- A bossok eredeti képességei, a megőrzött mentésverziók és az offline shell ellenőrzését a böngészőtesztek fedik. A hangok a meglévő, helyben szintetizált Web Audio rendszert használják. A hangerő 0–100% között állítható és profilonként mentődik. Régi mentéseknél az alapérték 80%.

## Helyi átadás

Futtatás Windows alatt `npm.cmd ci`, majd `npm.cmd run dev`. Az első offline csomag a production build és a preview első sikeres betöltése után érhető el.

A kész képek és a WebGL csatajelenet videója a szál vizualizációs mappájában van. A `falcon-battle.webm` tényleges játékból készült 760×740-es felvétel, a `falcon-motion-frames.png` hat megvizsgált képkockát mutat. Az `after-finale-full-board.png` mind a tizennyolc védőhelyet és a hat beérkező tükörerősítés kiemelését mutatja.

## Végső ellenőrzés

- Production build, TypeScript, ESLint és buildellenőrzés sikeres. A buildellenőrzés 277 csoportosított eszközt és a verziózott service workert ellenőrizte. A Vite továbbra is jelez nagy JavaScript-csomagot a Phaserrel együtt.
- Vitest 457 sikeres teszt. Playwright 126 sikeres teszt asztali és mobil Chromiumon, 18 eszközspecifikus vagy külön kapcsolható teszt kihagyva. A 10., 20., 100. hullám, az első offline újranyitás, a mentések, az egy- és dupla vásárlás, valamint a mobilos érintés zöld.
- A külön WebGL-képsor 37 portrét dekódolt. A Pixel 7 nézetben nulla vízszintes túllógást mértünk. A négyes CPU-lassítású, WebGL nélküli Canvas2D-próba befejezte a kezdőcsatát. A vizuális QA során nem érkezett böngészős futásidejű hiba.
- A külön `npm.cmd run simulate` futás mind a 11 forgatókönyvet végigvitte. A numerikus és gazdasági határellenőrzés zöld. A maximális rangot vizsgáló szintetikus határeset külön futás, nem része az 560 normál kampánypróbának.
- A helyi Git HEAD továbbra is `36bda66`. Commit, push és deploy nem történt.

## Grafikai regresszió javítása – 17. hullám, E5

- A korábbi ranghatár és a Canvasra külön megadott Sólyom-kivétel régi karaktergrafikához vezetett. A bolti és részletes egységportré, az ellenfél-előnézet és az élő csata egy teljes, típusellenőrzött katalógusból választ grafikát. A harctéri megjelenítő a korábbi csomagokból csak a szükséges effektlapokra hivatkozik. A régi karakterlapok az archív assettesztek részeként szerepelnek a production csomagban. Hiányzó textúránál a harctér a faj egyszerűsített, rajzolt helyettesítőjét használhatja.
- A négy védő mindegyike három páncélformát kapott az 1–3., 4–7. és 8–10. rangra. Az XP-szint (1–100) a statisztikákat és a számjelzést módosítja. A megjelenés az egyesítés után a célmezőn rögtön a megemelt rangból számolódik.
- A Mini Brainrot, Páncélozott Csiga, Árny Futó és Mega Brainrot Gorilla új portrét és harctéri grafikát kapott. A rangformákkal együtt 12 új átlátszó ImageGen-forrásból 24 WebP készült a `public/assets/definitive/` mappába. A promptok megőrizték a meglévő fajt, alapszíneket és enyhén felülnézeti nézetet. A 4. rangra tagoltabb páncélt és erősebb foglalatokat, a 8. rangra aranyozott címert és nagyobb ékköveket kértek. Az ellenfelek egyedi ismertetőjegye a vörös pikkely és lila kristály, a réz csigaház türkiz testtel, az ibolya árnyékfarok, illetve a bronzpáncélos, sötét szőrű gorilla.
- A Canvas2D most ugyanazt a súlyozott pózt és textúrát használja, mint a WebGL, kisebb háromszöghálóval és legfeljebb 30 képkocka/másodperces textúrafrissítéssel. A Sólyom szárnymozgását és védőpózát a közös vezérlés adja. Az Árny Futó farka és a gorilla támaszkodó mellső végtagjai külön beállítást kaptak.
- A helyi, önállóan megnyitható galériában 40 védőrang és 29 ellenfél szerepel, köztük 16 főellenfél. Felül a portré, alul a production textúra nyugalmi képkockája látható. Újragenerálás build után `npx vite-node scripts/qa-creature-gallery.ts`. A `scripts/qa-definitive-animation.mjs` külön rögzíti a Hétpróbás hullámot az E5-ös 4. rangú krokodillal és a Sólyom harcát mindkét megjelenítőn.
- A production build és a 301 csoportosított eszköz ellenőrzése sikeres, a 457 Vitest-teszt zöld. A 41 különböző portré–textúra pár dekódolható. A tényleges WebGL- és Canvas2D-felvételek képsorain nyolc-nyolc különböző képkockát ellenőriztünk. A négyes CPU-lassítású Canvas2D-n a kezdőcsata befejeződött. Pixel 7 emulációban nulla vízszintes túllógást mértünk. Fizikai mobilkészüléken nem történt mérés.
- A LAN-előnézet újból fut a `http://192.168.88.254:4173/` címen. A végleges csomag és a 4. rangú krokodil, a Csiga és a Sólyom textúrája közvetlen helyi hálózati HTTP-próbán 200-as választ adott.
- A végleges Playwright-futás 136 sikeres és 18 előre feltételesen kihagyott esetet jelentett. A 17. hullámos regresszióteszt ellenőrzi a 3→4 egyesítést az E5-ön, a 7→8 egyesítést, a korábbi gyorsítótár törlését és az egyesített egységek offline újranyitását. A rangtesztek az 1., 50. és 100. XP-szintet is használják. A Git HEAD `36bda66`. Commit, push és deploy nem történt.

## Egységek helycseréje húzáskor

- Ha egy védőt olyan saját védőre engedünk, amellyel nem egyesíthető, a két egység egyetlen mentett műveletben helyet cserél. Ez eltérő típusú, eltérő rangú és maximális rangú egységeknél is működik. A kék keret helycserét, a lila egyesítést, a zöld üres célmezőt jelez.
- Az egységek azonosítója, rangja, XP-je és az arany változatlan. A megszakított húzás, az ellenséges terület és a zárolt mező nem módosítja a felállást.
- A production build, az assetellenőrzés és az ESLint sikeres. A teljes Vitest-csomagban 464 teszt, a helycsere, játékmenet és grafika célzott Playwright-futásában 40 teszt ment át. Két asztalispecifikus eset mobilon ki volt kapcsolva. A teszt ellenőrizte az egérhúzást, a mobilos érintést, az egyesítést, a megszakított és érvénytelen elengedéseket, valamint a mentés utáni újratöltést. A `192.168.88.254:4173` előnézet HTTP 200-zal szolgálta ki a helycserés csomagot.

## Normál kampány egyensúlyvizsgálata

- Önállóan lefutott a teljes Normál kampány 168 stratégia–profil párossal, illetve a célzott 448 indulásos és 1440 10. boss utáni mérés. A production Chrome-próbában egy 10 egységes tesztmentés hét csatát nyert meg a 11–17. hullámon egymás után, felkészülési beavatkozás nélkül.
- A 11–14. hullám túl alacsony nyomást ad a boss után. A 12. és 14. felállás kisebb változtatása szorosabb csatákat adott, az egész fejezet egyidejű erősítése túl nagy törést okozott. A 8–9. hullámon a meglévő sereg felállása már jelentős döntés. A 40. hullám kettős lánctalálata és a 13. meglepetésboss jutalomeltérése külön ellenőrzött jelenség.
- A tesztek, számok és sorrendbe tett javaslatok a [Normál egyensúlyjelentésben](qa/NORMAL_BALANCE_AUDIT.md) találhatók. A balanszváltozatokat szimulációs bemenetként mértük.

## Kampányhangolás a Normál audit után

- A 4., 8. és 9. hullám előnézete konkrét felállási tippet ad. A 12. hullámban gyorsabb szélső roham és Méreg Darázs, a 14.-en egymástól elkülönített Vihar Varjú és Pajzs Rák, a 16.-on Gyógy Gomba változtatja meg a feladatot.
- A Varjú és a Garuda villáma egy másodlagos célpontra ugrik. A meglepetésboss legyőzéséért és újrajátszásáért a hullám előnézetében számított arany jár.
- A korábban kimért torlódásokhoz igazítottuk a 26., 29., 30., 50., 92–95. és 100. hullámot. A Nehéz és Végtelen bónusza az első boss után fokozatosan éri el a teljes értéket a 40. hullámon. A botstratégiák 100 hullámon mért jelentése hullámonként az első próbás győzelmet és a győztes csaták medián idejét és sereg-HP-ját is rögzíti.

### A 100 hullámos kampány újramérése

Ugyanaz a 14 stratégia és 10 profilazonosító futott mind a négy módban. A „végigért” a 100. hullám legyőzését jelenti. A bot hullámonként legfeljebb 60-szor próbálkozhat, és a stratégiájától függően vásárolhat, egyesíthet és újrajátszhat hullámokat.

| Nehézség | Végigért előtte → utána | Vereség előtte → utána |
| --- | ---: | ---: |
| Könnyű | 130 → 130 / 140 | 657 → 653 |
| Normál | 130 → 130 / 140 | 2 016 → 1 924 |
| Nehéz | 110 → 125 / 140 | 10 264 → 5 991 |
| Végtelen | 73 → 73 / 140 | 16 838 → 11 158 |

A 288 befagyasztott Normál sereg egyező rendes felállásain a 12. hullám medián megmaradt sereg-HP-ja 80,49%-ról 71,34%-ra, a 14.-é 78,04%-ról 66,58%-ra változott. A 16.-ot 260 helyett 287 sereg nyerte meg folyamatosan az előző hullámokkal együtt. A 17.-ig az új változatban 142 jutott győzelemmel, a korábbiban 139.

A rögzített vegyes Őrzőpajzs-stratégia Könnyűn még elakad a 92–96. hullám között. Normálon a 40. hullámon egyetlen futás sem akadt el. A rögzített stratégia szűk keresztmetszete a későbbi fejezetekbe került. Nehézen a 30. hullám, Végtelenen a 10., 30., 95. és 100. hullám továbbra is kiugróan nehéz ezeknek a botoknak.

A nyers új jelentések a szál helyi vizualizációs mappájában `balance-tuned-{easy,normal,hard,extreme}.json` és `balance-tuning-frozen-armies.json`. A LAN-on az új production csomag 200-as választ adott a `http://192.168.88.254:4173/` címen.

A production build, a csomagolt eszközök ellenőrzése és az ESLint sikeres volt. Mind a 469 Vitest-teszt átment. A célzott böngészős csomagban 49 eset az első futásban, a nehézségválasztó két, előző súgószövegre hivatkozó esete a szövegelvárás frissítése utáni újrafuttatásban ment át. 11 eset eszköz szerint ki volt kapcsolva. A böngésző ellenőrizte a 12. hullám előnézetét, a meglepetésboss előnézetével egyező kifizetést és a kampánydöntő győzelmét.

## Páncél nélküli ellenfelek életerőpróbája

- 784 kampányfutás az élő harci motorral, azonos 14 stratégiával. Változatonként 140 Normál és 56 Nehéz futás. A változatok a jelenlegi beállítás, minden 0% alappáncélú ellenfél +15% és +30% HP-ja, valamint csak a Méreg Darázs és a Vihar Varjú +15% HP-ja. A Pajzs Ráknak 30% alappáncélja van.

| Változat | Normál, 100. hullám győzelem | Normál vereség | Nehéz, 100. hullám győzelem | Nehéz vereség |
| --- | ---: | ---: | ---: | ---: |
| Jelenlegi | 130/140 | 1 924 | 50/56 | 2 409 |
| Minden páncél nélküli +15% | 130/140 | 1 750 | 45/56 | 2 754 |
| Minden páncél nélküli +30% | 130/140 | 2 191 | 43/56 | 3 313 |
| Darázs és Varjú +15% | 130/140 | 1 953 | 49/56 | 2 515 |

- Hat változatban ugyanaz a 288 sereg folytatta a 10. bosstól vásárlás, átrendezés, fejlesztés és pajzs nélkül. A mindenkit érintő +30%-nál a 16. rendes hullám közös 226 belépőjéből 226 helyett 140 nyert. A 14. rendes hullám viszont szorosabb lett, 67% helyett 45% medián sereg-HP-val és továbbra is 260/260 győzelemmel.
- Csak a Darázs és Varjú +30%-os, 288 sereges ellenpróbájában a 14. hullám 260/260 győzelem mellett 67% helyett 58% medián sereg-HP-t és 14 helyett 15 másodperces medián csatát adott. A 12. hullámon a Darázs növelése alig változtatott az eredményen. A 14. rendes hullámon a kettő közül csak Varjú szerepel, ezért ott a próba egyben az egyetlen Varjú erősítésének a mérése.
- A Páncélozott Csiga 35% → 30% páncélpróbájában a 17. hullámon ugyanannyi sereg nyert. A 18.-on 97 helyett 124. Célzott első változtatásként a 14. hullám Varjújának erősítése indokolt, a csiga páncéljához akkor érdemes nyúlni, ha a csigás hullámok a célpontok. A live játék adataihoz a mérés során nem nyúltunk. Nyers jelentések a szál vizualizációs mappájában `balance-zero-armor-*.json`, az ellenpróba a `balance-zero-armor-frozen` alkönyvtárban.

## Játékélmény és győzelmi visszajelzések

Az induláskor az előfizetésben foglalt keret elérhető volt. A kiinduló production csomag külön helyi Chrome-profiljaiban a Gorilla, a Rém Álomlepke és a Méreg Király Krokodil legyőzése azonos eredményképernyőt adott. A Gorilla elleni vereség után a vigaszdíj és az XP megjelent, a felállás javításához a képernyő általános tanácsot adott. A 22. hullámon a Tükörinvázió első megvett mezője egy ellenséget adott a Darázs rajhoz, és a csata győzelem lett.

- A normál eredmény hamarabb jelenik meg. A győzelmet rövid trófeamozdulat, repülő érmék, fokozatos TP-jóváírás és kiemelt szintlépés jelzi. Az eredményképernyőn a frissen befejezett hullám látszik, a következőre külön gombbal lehet továbblépni.
- A főbossok és a meglepetésbossok saját portrét és színvilágot kapnak. A konfetti és az aranyfény egyszer fut le. A túlélők a boss legyőzése után fejjel, szárnnyal, karral vagy farokkal ünnepelnek a saját csontvázuk szerint. Az első bossgyőzelmet külön üzenet jelzi. A 100. hullámnak saját fináléja van. A normál győzelemhez, a bossokhoz és a fináléhoz külön eredeti hangeffekt tartozik.
- Az ünneplés átugorható, a továbblépés azonnal elérhető. A játékbeállítás és a rendszer csökkentett mozgás beállítása is leállítja a győzelmi mozgáseffekteket. A mentés és jóváírás az eredmény megjelenése előtt történik. Az átugrás és az újratöltés után is egyszer maradt jóváírva a jutalom.
- A táblán külön felirat jelzi az új harcost, az új bővítőmezőt és az egyesítéssel elért rangot. Az erős találat jelölést kap, a boss sebezhetősége alatt felerősített találat saját effektet. A vesztes csata végén látszik, hány ellenfél maradt talpon, és milyen felállást vagy pajzsidőzítést érdemes kipróbálni. A forgó pajzshoz, a szellemalakhoz és a földrengéshez a hullám előnézetében konkrét taktikai segítség került. Az egységek harci értékei és a jutalomtáblák változatlanok.

### Grafikus játékpróba és mobilmérés

- Két teljes, egymást követő 1–100. hullámos Normál menet futott a Chrome grafikus felületén. A kiinduló csomagban egy krokodilokra épülő vegyes sereg, az átdolgozott csomagban egy Rinó–Skorpió–Bagoly felállás jutott el a Mega Káosz Király legyőzéséig. Mindkét menet a teljes útvonalat kattintással járta be importált, előre felerősített tesztsereggel. A produkciós csomag ezen próbái a kampány és az eredményképernyők működését ellenőrzik.
- Külön friss Normál profilból rendes vásárlással, egyesítéssel és egérrel végzett helycserével az 1–10. hullám mindegyike győzelem lett. Ebben a próbában a Gorilla csatája 1× sebességen a kattintástól az eredmény megjelenéséig 43,6 másodpercig tartott. Külön ellenpróbán egy alacsony rangú Lézer Krokodil elvesztette ugyanezt a hullámot. Győzelemmel zárult a 16. hullám meglepetésbossa, a 22. hullám megvett Tükörinvázióval, az 50. hullám főbossa, a 96. hullám érintéses próbája és a 100. hullám fináléja.
- A 96. hullám összehasonlítása ugyanazon a gépen, Pixel 7 méretemulációban, négyszeres CPU-lassítással, azonos importált sereggel és videorögzítéssel futott. Az eredményképernyő képkockái közti medián idő 37,6 ms-ról 4,2 ms-ra, a 95. percentilis 45,8 ms-ról 8,4 ms-ra változott. A harc mediánja 50,0 ms-ról 54,1 ms-ra változott, így a mért javulás az eredményképernyőre vonatkozik. A 412 px széles nézetben a 372 px-es panelnél nem volt vízszintes túlgörgetés, és érintéssel megnyílt a 97. hullám. A mérés böngészőemulációban történt.
- A helyi felvételek a beszélgetés vizualizációs mappájában találhatók. A `final-presentation/boss-100.webm` a 100. hullámot mutatja, a `final-presentation/boss-100-audio.wav` a játék saját hangcsatornáját rögzíti a finálé alatt. A `final-mobile/late-96-mobile.webm` a 96. hullám érintéses próbája, az `after-scenarios/fresh-run.webm` az 1–10. hullámos menet. A videón egymást követő képkockákon ellenőriztem a boss utolsó találatát, a túlélők mozdulatát és a győzelmi effekteket. A normál, boss- és fináléjel eltérő hangrétegei a böngészőben elindultak. A finálé hangfelvétele mérhető jelet adott túlvezérlés nélkül.

A végleges production build, a csomagolt eszközök és a buildfüggő offline gyorsítótár ellenőrzése, az ESLint és mind a 470 Vitest-teszt sikeres. Az utolsó mobilos optimalizálás után megismételt teljes böngészős futásban 142 eset átment, 20 eset eszköz vagy külön QA-kapcsoló szerint kimaradt. A módosítások a helyi munkafában vannak. A tesztprofilok külön böngészős tárhelyet használtak.

## Bővítőmezők árai nehézség szerint

Normálon a hat mező ára sorrendben 5 000, 6 500, 8 000, 9 500, 11 000 és 12 500 arany, összesen 52 500. Könnyűn 10% kedvezmény jár, Nehézen 10%, Végtelenen 20% a felár. A bolt a vásárláskor kiválasztott nehézség és a már feloldott mezők száma alapján jeleníti meg és vonja le a következő mező árát.

## Esélykiegyenlítő bónusz

Egy még meg nem nyert hullámon az első hét vereség után 100, 200, 400, 800, 1 600, 3 200 és 6 400 arany jár. A hetedik kifizetés után, valamint a már megnyert hullámok újrajátszásakor a nehézség szerinti alapvigaszdíj jár. A támogatás hullámonként halad, és újratöltés vagy nehézségváltás után is megmarad. A feladás nem ad kifizetést. A vereségért járó TP külön követi a hullámonkénti három alkalmat.

Az adott hullám második vereségétől az eredményképernyő egy fokozattal könnyebb módot ajánl. A játékos a felkészülésnél válthat.

## 3×-os csatasebesség

A 3×-os tempó a csata sebességgombján, a szünetmenüben és a beállításokban is választható. A kiválasztott sebesség a profilhoz mentődik. A csata és az animáció ugyanahhoz a tempóhoz igazodik. A szimuláció 3×-on is megőrzi a részleges lépést lassabb képkockák esetén.

## A Bomba Manó robbanása

A 45. hullámtól felbukkanó Bomba Manó legyőzésekor a két mezőnyi körben álló védőket a saját támadásának 150%-ával sebzi az eddigi 120% helyett. Normálon a 45. hullám robbanása páncél előtt 52 helyett 65 sebzés. A lökéshullám jelöli a valódi hatósugarat, a szikrák és a füst mutatják a robbanás helyét, az érintett védők sebzésszámai narancsszínűek. Csökkentett mozgásnál a kör a helyén marad.

A 45., 46., 73., 85. és 100. hullámban 200 páros csatapróba futott a régi és az új szorzóval, azonos seregekkel és magokkal, mind a négy nehézségen. Mindkét változat 173 győzelmet hozott ebben a mintában. A 45. hullám futó játékban asztalon és mobilon is lezárult, mindhárom robbanás megjelent.

## A késői bossok páncélja

A 60–69. hullám bossai +5, a 70–79. hullám bossai +10, a 80–89. hullám bossai +15, a 90–99. hullám bossai +20 százalékpontnyi páncélt kapnak. A Mega Káosz Király bónusza a 100. hullámon +30 százalékpont. A szabály a meglepetésbossokra és mindkét Káosz Ikerre is vonatkozik. A 92. hullámon megjelenő Üresség Szem páncélja 10%-ról 30%-ra, a Királyé 30%-ról 60%-ra nő. A Király dühfázisaiban ez 63%, majd 66%. A felkészülésnél minden érintett ellenfél neve alatt látszik a bónusz.

A 60., 70., 80., 90., 92. és 100. hullámon mind a négy nehézségen hullámonként és módonként 20 azonos felállás és véletlenmag futott le a régi és az új páncéllal, összesen 480 páros csatapróba. Normálon a 92. és a 100. hullám egyaránt 19/20 helyett 18/20 tesztgyőzelmet hozott. A mindkét változatban megnyert küzdelmek átlagosan 12,7, illetve 17,9 másodperccel hosszabbodtak. A minta különböző méretű és erősségű tesztseregekből állt.

A production buildben Chrome-ból, elkülönített tesztprofilokkal a 92. és a 100. hullám is győzelemmel zárult. Mindkét előnézetben helyes volt a páncélbónusz, és a 100. hullámon a kampányzárás 3×-os sebességen is működött. A 480 Vitest-teszt, az ESLint és a csomagolt eszközök ellenőrzése sikeres.

A teljes asztali és mobilnézetes Playwright-futásban 142 eset átment, 21 eset kimaradt. A 92. hullám új tesztje az 5 másodperces várakozási időbe ütközött. A teszt hosszabb várakozási idejével a 92. és a 100. hullám célzott újrafuttatása is sikeres volt.
