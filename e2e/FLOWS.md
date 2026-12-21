# Tokovi i testovi

Svaki tok iz perspektive igrača, organizatora i admina, i test koji ga pokriva (ili "nema"). Sekcije su u
[`sekcije/`](sekcije/README.md), plan u [`../E2E_SUITE_PLAN.md`](../E2E_SUITE_PLAN.md). Voditelj upisuje retke iz
izvještaja sekcija; sesija koja doda tok ili test dopiše svoj redak u istom commitu.

| Tok | Uloga | Test |
| --- | --- | --- |
| Blok u pregledniku mobitela nudi instalaciju aplikacije kao Početna; Nastavi u pregledniku je skloni na tjedan i na Bloku | gost | `blok/blok-instalacija.spec.ts` › Blok u pregledniku nudi instalaciju aplikacije … |
| Prijava kroz API i Početna | igrač | `tests/smoke/baza.spec.ts` › a player logged in through the API lands on Početna |
| Novo kolo → Tko igra večeras (Potvrdi dolazak, Otišli, Vrati ekipu; Ne igra s Dolaskom; slobodna runda kod neparnog broja) → Kreiraj → Skica kola → Odobri sva → Objavi → Dnevni poredak (Belin DECISIONS 146, 149) | admin | `tests/liga/c1-novo-kolo.spec.ts` › the admin creates tonight's Kolo with Novo kolo, approves and publishes it, and Dnevni poredak shows it |
| Skica s ekipom koja više nije tu (Odlazimo nakon Skice): Objavi odbijen, Skica je imenuje, objava kad je ekipa opet tu (Belin DECISIONS 121) | admin, igrač | `tests/liga/c1-skica-nije-tu.spec.ts` › ekipa iz odobrene Skice koja stisne Odlazimo: Objavi je odbijen, Skica je imenuje i ne da objaviti dok ekipa nije opet tu |
| Tko igra (zamjena igrača) i upis igre: Zvanja 3/4, 11-split | igrač | `tests/liga/c1-stol.spec.ts` › Tko igra starts the table, and hands entered with zvanja and the keypad are listed with their totals |
| Ručno i „s ovim dosta” (pobjeda s manje bodova, Završi meč) | igrač | `tests/liga/c1-stol.spec.ts` › a custom hand that takes both teams past 41 asks "s ovim dosta", and the team that called it wins with fewer points |
| Ručno bez poziva („Ne, nitko nije zvao”) | igrač | `tests/liga/c1-stol.spec.ts` › a custom hand below the target asks nothing, and "Ne, nitko nije zvao" leaves the match to the points |
| Izjednačeno na 41+ → Do 51 | igrač | `tests/liga/c1-stol.spec.ts` › teams level at 41 or more play on to 51 (Do 51), and only then is there a winner |
| Ispravak spremljene igre (obična i ručna) | igrač | `tests/liga/c1-ispravak.spec.ts` › a corrected hand is still one hand, with the new points and zvanja in the list, the score and the database |
| Ispravak spremljene igre na `tables.correction` | igrač | `tests/liga/c1-ispravak.spec.ts` › tables.correction: the second of the seeded hands corrected on team1's phone, and the match moved by the difference |
| Korak adminovog semafora na mobitelu (samo upit, &korak=) bez zastoja prijelaza (#82) | admin | `tests/liga/c1-ispravak.spec.ts` › admin: korak Ispravi korak po korak dolazi odmah, ne čeka 1,5 s prijelaza (#82) |
| Adminov semafor na mobitelu pokazuje zadnju igru (na vrhu popisa) pri otvaranju i nakon Custom / Upiši igru, a ispravljenu nakon ispravka (#102) | admin | `tests/liga/c1-semafor-zadnja-igra.spec.ts` › admin na semaforu vidi najnoviju igru na vrhu popisa kad otvori stol i kad upiše igru, a ispravljenu nakon ispravka (#102) |
| Igračev semafor nakon Spremi pokazuje upravo upisanu igru na vrhu popisa i kad je igara više nego stane u popis (#107) | igrač | `tests/liga/c1-igrac-zadnja-igra.spec.ts` › igrač nakon Spremi vidi upravo upisanu igru na vrhu popisa i kad meč ima više igara nego stane u popis (#107) |
| Dvostruki dodir na Nema zvanja na adminovom semaforu na mobitelu na sporoj vezi broji jedan korak, a Spremi vraća na ploču istog stola (Belin #131) | admin | `tests/liga/c1-semafor-dvostruki-dodir.spec.ts` › the admin double-taps Nema zvanja on slow Wi-Fi … |
| Custom na adminovom semaforu na mobitelu: prazno polje vrijedi 0, pa 13 : 0 sprema odmah (Belin #132) | admin | `tests/liga/c1-rucno-prazno-polje.spec.ts` › the admin types 13 for one team in Custom … |
| Neaktivna uz ime ekipe u Ekipama lige i Novom kolu (pa Dolazak), Zabrana samo na prijavama turnira i njenom filtru Lista čekanja (Belin DECISIONS 145; liga bez zabrana) | admin (računalo) | `tests/liga/c1-oznake-ekipa.racunalo.spec.ts` › Neaktivna stands beside a team's name … |
| Novo kolo na mobitelu: ekipa sa zabranom prijava igra kao i druge (liga bez zabrana), neaktivna koja je došla igra s oznakom Neaktivna, a ona koja nije u Ne igra s Dolaskom (Belin DECISIONS 145, 149) | admin | `tests/liga/c1-oznake-ekipa.spec.ts` › on the phone a team with a sign-up ban plays Novo kolo like any other … |
| Novo kolo na računalu: Potvrdi dolazak → Otišli → Vrati ekipu, filtri i brojke, kolo samo od ekipa koje su tu; server odbija ekipu koja nije tu (Belin DECISIONS 146) | admin | `tests/liga/c1-dolazak-novo-kolo.racunalo.spec.ts` › Potvrdi dolazak, Otišli i Vrati ekipu odlučuju koje ekipe igraju novo kolo |
| Novo kolo prije okupljanja: na dan kad liga ne igra pokazuje sljedeću večer s njezinim popisom i napomenom "Okupljanje … u 18:30", Potvrdi dolazak je onemogućen, Dodaj na popis radi, Kreiraj kolo otvara prozor s Odustani i Otvori Datume, server odbija Potvrdi dolazak i Kreiraj kolo; otvorena stranica pusti dolazak kad večer počne; na mobitelu isto, a kartica Novo kolo kaže kad je okupljanje (Belin DECISIONS 153, 154) | admin | `tests/liga/c1-novo-kolo-okupljanje.racunalo.spec.ts` › Novo kolo prije okupljanja: dolazak onemogućen, popis se uređuje, Kreiraj kolo otvara prozor; › Novo kolo koje čeka okupljanje samo pusti dolazak kad večer počne, bez osvježavanja; `tests/liga/c1-novo-kolo-okupljanje.spec.ts` › Novo kolo na mobitelu prije okupljanja: dolazak čeka, popis se uređuje, Kreiraj kaže kad |
| Večer samo za odabrane ekipe na mobitelu: Datumi → Tko igra ovu večer → Samo odabrane; igrač ekipe izvan popisa večer vidi zatvorenu u Natjecanjima; Novo kolo → Izvan popisa → dodir doda ekipu na popis (Belin DECISIONS 147) | admin, igrač | `tests/liga/c1-ekipe-veceri.spec.ts` › Samo odabrane: ekipa izvan popisa večer vidi zatvorenu, a kad je admin doda u Novom kolu igra je |
| Večer samo za odabrane ekipe na računalu: Datumi → Samo odabrane, Novo kolo → stupac Popis večeri, filtar Izvan popisa, Dodaj i Makni (dolazak maknute ekipe ne broji se) (Belin DECISIONS 147) | admin | `tests/liga/c1-ekipe-veceri.racunalo.spec.ts` › Popis večeri: Samo odabrane u Datumima, pa Dodaj i Makni u Novom kolu |
| Datumi · Makni večer: večer za koju su ekipe rekle Tu smo prvo pita Maknuti večer? s brojem ekipa, Odustani je čuva, potvrda je miče; prazna večer odlazi odmah (#113) | admin | `tests/liga/c1-makni-vecer.spec.ts` › Makni večer na večeri za koju su ekipe rekle Tu smo prvo pita…; `tests/liga/c1-makni-vecer.racunalo.spec.ts` › Ukloni večer na računalu pita za večer s potvrđenim dolascima… (#113) |
| Završi meč dvaput (Bela #74; `test.fail` dok sync ne donese Belin e721909) | igrač | `tests/liga/c1-kraj.spec.ts` › Završi meč tapped twice opens Meč 2 and no hand entry (Bela #74) |
| Meč 2, Kraj kola, Dnevni i Ukupni poredak, rejting | igrač | `tests/liga/c1-kraj.spec.ts` › Meč 1 and Meč 2 won on the phone end the Kolo, and Dnevni poredak, Ukupni poredak and the ratings follow |
| Dugo ime ekipe na mobitelu: manja slova, pa dva sitna retka (riječ duža od retka se lomi), kratko ime ostaje 16 px; stolovi kola, Tablica okupljanja, Pregled stola, Ukupni poredak (Belin DECISIONS 135) | igrač | `tests/liga/imena-ekipa.spec.ts` › dugo ime ekipe na mobitelu: manja slova, pa dva sitna retka … |
| Konferencije na Podacima: dodaj dvije, ime i boja, odbijanja (isto ime, jedna, ista boja, boja izvan palete) | admin (računalo) | `tests/liga/k-upravljanje.racunalo.spec.ts` › the admin adds two conferences with their names and colors on Podaci, and the editor refuses what a league can't have |
| Ekipe: konferencija ekipe, filter, Rasporedi ravnomjerno | admin (računalo) | `tests/liga/k-upravljanje.racunalo.spec.ts` › the admin puts a team in a conference, and Rasporedi ravnomjerno deals all eight out in snake order of the table |
| Preimenuj, dodaj i obriši konferenciju (ekipe ostaju bez nje) | admin (računalo) | `tests/liga/k-upravljanje.racunalo.spec.ts` › the admin renames a conference, adds a third and deletes one, whose teams are left without a conference |
| Točka konferencije: Ukupni i Dnevni poredak, stolovi kola | igrač | `tests/liga/k-tocka.spec.ts` › each team's dot in its conference color shows on Ukupni poredak, Dnevni poredak and the Kolo's tables |
| Točke na kartici Započni igru (svoja ekipa prva, s obje strane stola) | igrač | `tests/liga/k-tocka.spec.ts` › Započni igru on Početna shows the two teams' conference colors, the player's own team first on both sides of the table |
| Točke u Poretku i kolima ispod plave kartice Početne: Ukupni, Dnevni, stolovi kola (Tresetino) | igrač | `tests/liga/k-tocka.spec.ts` › Poredak i kola under Početna's blue box shows each team's dot in its conference color on Ukupni and Dnevni poredak and the Kolo's tables |
| Točke na kartici Sljedeći stol (svoja ekipa prva) (Tresetino) | igrač | `tests/liga/k-tocka.spec.ts` › Sljedeći stol on Početna shows the two teams' conference colors, the player's own team first |
| Poredak po konferenciji (Ukupni i Dnevni, ostaje nakon osvježavanja) | igrač | `tests/liga/k-poredak.spec.ts` › Ukupni poredak and Dnevni poredak with a conference picked show only its teams, ranked from 1, and the pick stays after a reload |
| Novo kolo „Samo unutar konferencija” uključeno | admin | `tests/liga/k-novo-kolo.spec.ts` › with Samo unutar konferencija on, every table of the new Kolo pairs two teams of one conference |
| Novo kolo „Samo unutar konferencija” isključeno | admin | `tests/liga/k-novo-kolo.spec.ts` › with Samo unutar konferencija off, the pairing ignores conferences |
| Novo kolo: premalo ekipa u konferenciji | admin | `tests/liga/k-novo-kolo.spec.ts` › with Samo unutar konferencija on, a conference with too few teams tonight is refused with its name |
| Liga bez konferencija: bez točaka, filtera i prekidača | igrač, admin | `tests/liga/k-bez-konferencija.spec.ts` › a league without conferences shows no dots and no conference filter, and Novo kolo has no Samo unutar konferencija |
| Lokacije: dodaj, uredi, obriši nekorištenu | admin | `tests/liga/l-lokacije.spec.ts` › the admin adds a place, changes it, and deletes it while nothing uses it |
| Lokacija u upotrebi se ne briše (zaključano i API 400) | admin | `tests/liga/l-lokacije.spec.ts` › a place in use can't be deleted: Obriši is locked with what uses it, and the server refuses |
| Zadano lige i vlastito mjesto večeri (Uredi večer), Raspored i Početna | admin, igrač | `tests/liga/l-zadano.spec.ts` › a night plays at the league's place until Uredi večer gives it its own, and Raspored and Početna show which |
| Druga lokacija i Podjela ekipa (premjesti, Zamijeni, Neraspoređene, Kopiraj raspored) | admin | `tests/liga/l-dvije-lokacije.spec.ts` › Uredi večer adds the night's second place, and Podjela puts each team at one place or the other |
| Novo kolo, Skica i Objavi po lokaciji, zajednički brojevi kola, Dnevni poredak Sve / lokacija | admin | `tests/liga/l-dvije-lokacije.spec.ts` › each place makes, approves and publishes its own Kola on the night's Kolo numbers, and Dnevni poredak shows each place |
| Vaša lokacija i „Još niste raspoređeni.” (Početna, Raspored) | igrač | `tests/liga/l-igraci.spec.ts` › Početna and Raspored show the team's own place on a two-place night, and both places before Podjela |
| Tu smo po lokaciji, odbijen bez lokacije (API, Novo kolo) | igrač, admin | `tests/liga/l-igraci.spec.ts` › the server takes Tu smo only from a placed team and counts it at its own place |
| Tu smo na Početni i Javi se adminu | igrač | `tests/liga/l-igraci.spec.ts` › Tu smo on Početna: a placed team comes in at its place, one without a place sees Javi se adminu |
| „Kolo k/N” na stolu igrača | igrač | `tests/liga/l-igraci.spec.ts` › the player's table says which of its place's Kola it is |
| Pauza na lokaciji | igrač | `tests/liga/l-igraci.spec.ts` › a team that sits its place's Kolo out sees Pauza at that place |
| Večer na jednoj lokaciji kao prije (bez slota) | admin, igrač | `tests/liga/l-jedna-lokacija.spec.ts` › a one-place night makes, approves and publishes its Kolo without a place, and writes no slot |
| Admin ispravi odigran meč (obriše odlučujuću igru): meč se vraća u igru s preostalim vremenom, poredak i rejting ga ne broje dok se ne završi | admin, igrač | `tests/liga/c5-vraca-u-igru.spec.ts` › the deciding hand of a closed table's last match deleted: the match is back in play with the time it had left, and the standings and ratings drop the table until it closes |
| Ispravak Meča 1 na tipkovnici dok je Meč 2 prazan: Meč 1 opet u igri, prazni Meč 2 nestaje | admin | `tests/liga/c5-vraca-u-igru.spec.ts` › Meč 1 corrected on the keypad while Meč 2 has no hand: Meč 1 is played again and the empty Meč 2 is dropped |
| „S ovim dosta” koji više ne stoji (Custom ispod 41): meč opet u igri | admin | `tests/liga/c5-vraca-u-igru.spec.ts` › a "s ovim dosta" win whose calling hand is corrected below 41: the call no longer stands and the match is played again |
| „S ovim dosta” ispravljen na 41 : 41: do 51 i pitanje „s ovim dosta” (Treseta #1, popravljeno) | admin | `tests/liga/c5-vraca-u-igru.spec.ts` › a "s ovim dosta" win corrected to 41 : 41 is played again to 51, and the admin is asked "s ovim dosta" as after any custom hand |
| Meč ostaje bez pobjednika? (sljedeći meč ima igru) → Obriši svejedno | admin | `tests/liga/c5-bez-pobjednika.spec.ts` › the next match already has a hand: Meč 1 can't be played again, the warning says so, and Obriši svejedno leaves it without a winner |
| Mobitel: meču bez pobjednika dopiše se odigrana igra (odluka 16.11.) | admin | `tests/liga/c5-bez-pobjednika.spec.ts` › a match left without a winner on the phone gets the hand that was played added again, and its winner back, as the warning says |
| Meč ostaje bez pobjednika? (isteklo vrijeme, Skica sljedećeg kola) → Odustani / Obriši svejedno, poredak | admin | `tests/liga/c5-bez-pobjednika.spec.ts` › a closed table's last match without time left, then with the next Kolo made: each warning says why, and Obriši svejedno recounts the table and the standings |
| `tables.adminEdit`: Meč 1 nakon odigranog Meča 2 → upozorenje, Odustani | admin | `tests/liga/c5-bez-pobjednika.spec.ts` › tables.adminEdit: Meč 1 can't be played again once Meč 2 was played; the warning says so, and Odustani changes nothing |
| Stol od prošlog tjedna: „Stol nije od večeras” | admin | `tests/liga/c5-bez-pobjednika.spec.ts` › a table of last week: its match can't be played again tonight, the warning says so, and Odustani changes nothing |
| Meč zatvoren Vremenom partije: ispravak seli pobjedu, izjednačeno pita | admin | `tests/liga/c5-vrijeme.spec.ts` › a match closed by Vrijeme partije goes to the team with more points after a correction, and a level score is asked first and left without a winner |
| Računalo: meču bez pobjednika dopiše se odigrana igra | admin (računalo) | `tests/liga/c5-ispravak.racunalo.spec.ts` › a match left without a winner on the computer gets the hand that was played added again, and its winner back |
| Računalo: `tables.adminEdit` dodaj i obriši igru (pobjednik ostaje) | admin (računalo) | `tests/liga/c5-ispravak.racunalo.spec.ts` › tables.adminEdit on the computer: a hand added to the last match for its winner keeps the win and moves the score, and deleting it puts the table back |
| Otključaj partiju na turnirskom stolu (Belin, sa syncom 17.11.): Kolo 1 dok je Kolo 2 vani, upozorenje kaže zašto se meč ne vraća sam, Obriši svejedno, stol ostaje zaključan; Otključaj (bez biranja minuta, 45 min turnira od sada, i na stolu s ranijim svojim vremenom) nastavlja meč s igrama | admin | `tests/liga/c5-otkljucaj.spec.ts` › Kolo 1's table when Kolo 2 is out: the warning says why the match can't go back in play, the table stays locked, and Otključaj partiju puts it back in play with the tournament's Vrijeme partije |
| Otključaj partiju meča izjednačenog na 41 (do 51): 45 min turnira od sada, bez 5 za već podignuti cilj, sat igrača ih odbrojava, a sljedeća igra ih ne mijenja | admin, igrač | `tests/liga/c5-otkljucaj.spec.ts` › a match level at 41 and played on to 51 goes back in play with the tournament's 45 minutes, and its next hand keeps them |
| Sakrij broj prijava: admin vidi broj i popis; gost, igrač, prijavljena ekipa i tuđi organizator ne vide ni na ekranu ni u odgovoru (Belin DECISIONS #93, sa syncom 17.11.) | gost, igrač, organizator, admin | `tests/turniri/c3-prijave.spec.ts` › Sakrij broj prijava: whoever runs the tournament sees how many teams signed up and which; a guest, a player, the team signed up and an organizer who doesn't run it see neither |
| Sakrij broj prijava na organizatorovom turniru: organizator vidi ekipe, igrač ne | organizator, igrač | `tests/turniri/c3-prijave.spec.ts` › Sakrij broj prijava on the organizer's own tournament: he sees its teams, a player doesn't |
| Isti upis s dva telefona: drugi dobiva „Je li ovo nova igra?”, igra se upiše jednom (Belin `3efe0f4`, na masteru od synca 17.11.) | igrač | `tests/liga/c2-dva-telefona.spec.ts` › the same hand saved from both phones of a team is saved once: the second phone is asked „Je li ovo nova igra?” (Bela #57) |
| Nakon pitanja Odustani: semafor pokazuje igru s drugog telefona, igra se dalje | igrač | `tests/liga/c2-dva-telefona.spec.ts` › after the question, Odustani shows the other phone's hand on the board, and the phone goes on with the next hand (Bela #57) |
| Otvoren semafor sam povuče igru s drugog telefona (osvježavanje 15 s) | igrač | `tests/liga/c2-dva-telefona.spec.ts` › a board left open picks up the other phone's hand on its own refresh, and that phone's next hand is saved once |
| Ispravak na jednom telefonu dok drugi upisuje novu igru | igrač | `tests/liga/c2-dva-telefona.spec.ts` › one phone corrects a hand while the other enters a new one: nobody is asked, the correction stays in place and the new hand is saved once |
| Prijavi se i Odjavi se (otvorene prijave) | igrač | `tests/turniri/c3-prijave.spec.ts` › Prijavi se signs the player's team up for an open tournament, and Odjavi se takes it off again |
| Lista čekanja, redoslijed, odjava pušta prvu ekipu s liste | igrač, admin | `tests/turniri/c3-prijave.spec.ts` › a full tournament takes new teams on the waiting list in sign-up order, and a team that signs off lets the first waiting team in |
| Prijave zatvorene / turnir otkazan | igrač | `tests/turniri/c3-prijave.spec.ts` › closed and cancelled tournaments offer no sign-up, and the server refuses one with the reason |
| Turnir „na prolaz” (pravila, prijavljena ekipa) | igrač | `tests/turniri/c3-prijave.spec.ts` › a tournament played "na prolaz" says so in its rules, with the player's team signed up |
| Gost: Prijavi se na stranici turnira otvara „Sjedni za stol.” i vodi na Prijavu s povratkom (Gost i poziv) | gost | `tests/turniri/c3-prijave.spec.ts` › a guest's Prijavi se on a tournament's page opens Sjedni za stol., which goes to Prijava with the way back |
| Na mobitelu Lista čekanja u Prijavama ispod prijavljenih (bez taba Čekanje), ?view=cekanje otvara Prijave na njoj, Ubaci, kanta na listi čekanja ne pušta nikoga (Belin DECISIONS 150) | admin | `tests/turniri/c3-prijave.spec.ts` › on the phone Lista čekanja is in Prijave under the teams in … |
| Novi turnir s formatom Švicarac + playoff: Ekipa u playoffu, Repasaž i cijena, partije po rundi, Cijeli turnir i Automatski sivi, Švicarac i natrag čuva playoff, premali Najveći broj ekipa odbijen, Trajanje turnira, Kako će teći; spremljen i promijenjen u Podacima (Belin DECISIONS 158) | admin | `tests/turniri/c3-format.racunalo.spec.ts` › Novi turnir sa Švicarac + playoff: playoff 8 s repasažom,… |
| Nakon Kola 1 format turnira je zaključan, ostali Podaci se spremaju (Belin DECISIONS 158) | admin | `tests/turniri/c3-format.racunalo.spec.ts` › nakon Kola 1 format ostaje: kartice formata su zaključane,… |
| Švicarac + playoff koji je počeo: veličina playoffa, repasaž i cijena zaključani, partije po rundi se spremaju (Belin DECISIONS 158) | admin | `tests/turniri/c3-format.racunalo.spec.ts` › Švicarac + playoff koji je počeo: veličina playoffa, repasaž i cijena… |
| Stranica turnira Švicarac + playoff: red formata i Repasaž s cijenom u O turniru, prijava ekipe; Švicarac kao dosad (Belin DECISIONS 159) | igrač | `tests/turniri/c3-format.spec.ts` › igrač na turniru Švicarac + playoff vidi format i cijenu repasaža te prijavljuje… |
| Tu smo, Potvrdi dolazak, početak (ekipa koja nije tu ne igra, ulazak s liste čekanja; Belin DECISIONS 148) | igrač, admin | `tests/turniri/c3-dolazak.spec.ts` › Tu smo confirms a team, the admin marks the others with Potvrdi dolazak, and at the start time the team that isn't here doesn't play while a confirmed waiting team comes in |
| Prijave turnira na računalu kao jedna tablica: filteri i pretraga, kanta u Obrisane prijave (prva s liste čekanja ulazi), + s liste čekanja, Vrati prijavu, Otišli i Vrati ekipu prije Kola 1 (Belin DECISIONS 148) | admin | `tests/turniri/c3-prijave-tablica.racunalo.spec.ts` › Prijave kao jedna tablica: filteri, kanta u Obrisane prijave,… |
| Složi Kolo 1 → Objavi kolo | admin | `tests/turniri/c3-nedolazak.spec.ts` › Kolo 1 › the admin makes Kolo 1 of a tournament ready to start (Složi Kolo 1, Objavi kolo) and the players see their table |
| Nedolazak za stol 4/6/10, 5 : 0, zabrana, preskočen stol | igrač, admin | `tests/turniri/c3-nedolazak.spec.ts` › Nedolazak za stol: the question at 4 minutes with Da, tu su at once, Ne, nisu došli from 6 (5 : 0 every match, the absent team out and banned), a table nobody answered skipped at 10 |
| Uredi ishod i Vrati stol na turniru uživo | admin | `tests/turniri/c3-popravci.spec.ts` › the live tournament's Kolo 2 offers Uredi ishod and Vrati stol on the table the admin gave a team and on every table closed without play |
| Nedolazak u Kolu 2 turnira uživo | admin | `tests/turniri/c3-popravci.spec.ts` › the live tournament's Kolo 2 has the no-show its manifest names ("Kolo 2 nedolazak"), with Uredi ishod and Vrati stol |
| Uredi ishod (preskočen → pobjeda) i Vrati stol (nedolazak → u igri) | admin | `tests/turniri/c3-popravci.spec.ts` › Uredi ishod gives a skipped table to a team (5 : 0, the other out, the bans follow) and Vrati stol brings a no-show back in play |
| Stol „na prolaz”: Kaput, izjednačeno → još jedna igra | igrač | `tests/turniri/c3-na-prolaz.spec.ts` › na prolaz: Kaput is the players' custom key (11 : 0), a level 44 : 44 plays one more hand without a raise, and 50 : 49 wins |
| Kolo 2 (švicarski), slobodna runda, konačni poredak, kraj turnira | admin, igrač | `tests/turniri/c3-kolo2.spec.ts` › Kolo 2 pairs the teams by the standings with Slobodna runda for the lowest, and after the last Kolo the winner and the final standings are shown |
| Slobodna runda: `winner_side` | admin | `tests/turniri/c3-kolo2.spec.ts` › a bye's match is won by the team that has the bye (winner_side), as a no-show's is |
| Završeni turnir: pobjednici, konačni poredak, kola | igrač | `tests/turniri/c3-kolo2.spec.ts` › a finished tournament shows its winners, the final standings and every Kolo |
| Vrijeme partije: malo vremena (odbrojavanje, Još … do kraja partije), istek → reload zatvara Meč 1, vodeća ekipa pobjeđuje, Meč 2 | igrač | `tests/liga/c4-istek.spec.ts` › tables.timeLimit: little time left shows on the countdown and in Još … do kraja partije; once it is up, the reload closes Meč 1 with the score entered and the team ahead wins |
| Vrijeme partije: `/api/cron/tick` zatvara Meč 2, Kraj kola i poredak | igrač | `tests/liga/c4-istek.spec.ts` › /api/cron/tick closes Meč 2 that nobody is reading, and the table ends: Kraj kola, and the standings count it |
| Vrijeme partije: izjednačeno nakon isteka → još jedna igra odlučuje | igrač | `tests/liga/c4-istek.spec.ts` › a level score when the time is up plays one more hand: the board says so, nothing closes it, and that hand decides the match |
| Vrijeme partije: igra spremljena nakon isteka se odbija (`TIME_UP`) | igrač | `tests/liga/c4-kasna-igra.spec.ts` › a hand saved after the time is up is refused and doesn't count, and the match closes with the score it had |
| Vrijeme partije: Spremi nakon isteka kaže da igra nije spremljena, Na meč vodi na stol (Belin DECISIONS #83 i e721909; Treseta #2, popravljeno) | igrač | `tests/liga/c4-kasna-igra.spec.ts` › Spremi refused after the time says the hand wasn't saved, and Na meč takes the phone to the table, which has moved on to Meč 2 (Bela DECISIONS #83) |
| Vrijeme partije: 45 min, +5 po podizanju cilja, odbrojavanje prema bazi | igrač | `tests/liga/c4-sat.spec.ts` › a match has 45 minutes from its start, each raise of the target 5 more, and the countdown shows what the database says |
| Prijava korisničkim imenom | igrač | `tests/prijava/c6-prijava.spec.ts` › logging in with the username opens Početna as that player |
| Prijava u bilo kojim slovima, s razmacima oko imena | igrač | `tests/prijava/c6-prijava.spec.ts` › logging in with the username with capitals and spaces around it opens Početna as that player |
| Prijava emailom u bilo kojim slovima | igrač | `tests/prijava/c6-prijava.spec.ts` › logging in with the email in any case opens Početna as that player |
| Kriva lozinka i nepostojeće ime, iste riječi | igrač | `tests/prijava/c6-prijava.spec.ts` › a wrong password or an unknown username is refused with the same words, and the right password then logs in |
| Ime Trešeta Liga i Google gumb prvi (samo se gleda) | gost | `tests/prijava/c6-prijava.spec.ts` › Prijava carries Treseta's name; Prijava and Registracija offer Google first, above the form (the button is only looked at, never pressed) |
| Deaktiviran račun se ne prijavi (Belin DECISIONS #40) | igrač | `tests/prijava/c6-prijava.spec.ts` › a deactivated account can't log in: the right password says so, a wrong one doesn't tell (Bela's DECISIONS #40) |
| Odjava završi sesiju; zaštićena stranica vodi na Prijavu, pa natrag na nju (`?next=`) | igrač | `tests/prijava/c6-prijava.spec.ts` › Odjava on Moj profil ends the session: the old cookie is refused, a page that needs a login opens Prijava, and Prijava brings the player back to it |
| Gost s Prijavi se na turniru → „Sjedni za stol.” → Prijava → turnir s otvorenom prijavom; Natrag vraća putem kojim je došao (Bela #79) | gost | `tests/prijava/c6-prijava.spec.ts` › a guest who logs in from a tournament's Prijavi se is back on it with the sign-up open, and Natrag still steps back the way they came (Bela #79) |
| Obrazac Burze bez prijave → Prijava → natrag na obrazac | gost | `tests/prijava/c6-prijava.spec.ts` › a Burza form opened without a login: Prijava keeps the way back, and logging in opens the form |
| Gost: Liga na Početnoj otvara Ukupni poredak; Raspored, Dnevni poredak i Rejting zaključani → „Sjedni za stol.” s `?next=` (Tresetino: liga javna) | gost | `tests/prijava/c6-prijava.racunalo.spec.ts` › a guest's Liga on the computer's Početna opens Ukupni poredak and keeps the other league pages locked behind Sjedni za stol. |
| Gost na računalu: izbornik otvara Ukupni poredak; Dnevni poredak, Rejting i Raspored zaključani → „Sjedni za stol.” → Prijava s `?next=` (Tresetino) | gost (računalo) | `tests/prijava/c6-prijava.racunalo.spec.ts` › a guest's menu on the computer opens Ukupni poredak and keeps the other league pages locked behind Sjedni za stol. |
| Računalo: prijava i Odjava iz izbornika | igrač (računalo) | `tests/prijava/c6-prijava.racunalo.spec.ts` › on the computer, logging in opens Početna with the player in the menu, and the menu's Odjava ends the session |
| Zaključavanje: 5 krivih lozinki na jednom mobitelu | igrač | `tests/prijava/c6-zakljucavanje.spec.ts` › five wrong passwords lock the account on that phone: the right password is refused there, while another phone logs in |
| Zaključavanje: 20 neuspjelih u 15 minuta s bilo kojeg mobitela | igrač | `tests/prijava/c6-zakljucavanje.spec.ts` › after 20 failed logins in 15 minutes the account is locked from any phone, until the 15 minutes are over; 19 don't lock it |
| Registracija: provjere na hrvatskom, zauzeto ime i email | gost | `tests/prijava/c6-registracija.spec.ts` › Registracija checks every field in Croatian before sending, and the server refuses a username and an email already taken |
| Registracija s dugim hrvatskim imenima, prijava bez pitanja | gost | `tests/prijava/c6-registracija.spec.ts` › a new account with long Croatian names: Registracija, then Prijava, Početna with nothing to ask, and the whole name on Moj profil |
| Onboarding: Datum rođenja pa Pušiš li? | igrač | `tests/prijava/c6-registracija.spec.ts` › novi.igrac logs in to Datum rođenja and then Pušiš li?; both answers are saved and not asked again |
| Onboarding: Kasnije i Preskoči (Belin DECISIONS #38) | igrač | `tests/prijava/c6-registracija.spec.ts` › Kasnije puts Datum rođenja off until the app opens again; Preskoči answers Pušiš li? with Ne, for good (Bela's DECISIONS #38) |
| Dodaj sliku → Odaberi iz galerije → Pomakni i zumiraj → Spremi; slika na profilu, u Mojim ekipama i na stranici ekipe | igrač | `tests/profil/c9-slika.spec.ts` › Dodaj sliku: the picked photo goes through the crop and Spremi, and shows on Moj profil, in Moje ekipe and on the team's page |
| Odustani u izrezu; igračev Makni sliku | igrač | `tests/profil/c9-slika.spec.ts` › Odustani in Pomakni i zumiraj keeps the photo; Makni sliku in the player's own sheet brings the initials back for everyone |
| Nova slika odmah u Mojim ekipama (`test.fail`, zajednički kod, i u Beli; Bela #80) | igrač | `tests/profil/c9-slika.spec.ts` › a new photo shows in Moje ekipe at once, as on the avatar above it |
| Tko vidi sliku · Svi (suigrač, druga ekipa, bez ekipe, gost; stranice, API, adresa slike) | igrač, gost | `tests/profil/c9-privatnost.spec.ts` › Tko vidi sliku · Svi: the teammate sees the photo, other players see it, a guest never does |
| Tko vidi sliku · Ja i suigrači | igrač, gost | `tests/profil/c9-privatnost.spec.ts` › Tko vidi sliku · Ja i suigrači: the teammate sees the photo, other players don't see it, a guest never does |
| Tko vidi sliku · Samo ja | igrač, gost | `tests/profil/c9-privatnost.spec.ts` › Tko vidi sliku · Samo ja: the teammate doesn't see the photo, other players don't see it, a guest never does |
| Mobitel s provjerama | igrač | `tests/profil/c9-podaci.spec.ts` › Mobitel: a number too short can't be saved, 091 234 5678 is saved as +385 91 234 5678, and an empty field removes it |
| Datum rođenja s provjerama | igrač | `tests/profil/c9-podaci.spec.ts` › Datum rođenja: a day in the future or before 1900 can't be saved, a real one is saved and shown as dd.mm.yyyy. |
| Pušač | igrač | `tests/profil/c9-podaci.spec.ts` › Pušač: the switch is saved as soon as it is flipped, as the answer to Pušiš li?, and back |
| Moje ekipe | igrač | `tests/profil/c9-podaci.spec.ts` › Moje ekipe: the player's teams with their players, each opening the team's page; a player in no team is told so |
| Korisnička imena u Mojim ekipama i na stranici ekipe (Belin `5defdb6`) | igrač | `tests/profil/c9-podaci.spec.ts` › Moje ekipe and the team's page name every player by @username, for a teammate too (DECISIONS #88) |
| Odjava (i sesija na poslužitelju) | igrač | `tests/profil/c9-podaci.spec.ts` › Odjava: the phone is logged out, the profile asks for Prijava, and the old login no longer works on the server |
| Adminov Makni sliku (s pitanjem) | admin | `tests/profil/c9-admin-slika.spec.ts` › Makni sliku: asked first, then the photo is gone for everyone, and the player may still add a new one |
| Zabrani novu sliku (igrač ne može postaviti sliku ni kroz API) | admin, igrač | `tests/profil/c9-admin-slika.spec.ts` › Zabrani novu sliku: the photo stays, but the player can't put up another until the admin switches it off |
| Makni sliku sa Zabrani i novu sliku | admin, igrač | `tests/profil/c9-admin-slika.spec.ts` › Makni sliku with Zabrani i novu sliku: the photo is gone and the player has no way to add one |
| Izađi iz ekipe na stranici svoje ekipe (pita prije, ekipa nestaje iz Mojih ekipa); suigrača igrač ne može maknuti (#119) | igrač | `tests/profil/c9-izadi-iz-ekipe.spec.ts` › Izađi iz ekipe: igrač sam izlazi iz svoje ekipe… |
| Ekipa i Igrač (admin, mobitel): Dodaj igrača, Dodaj u ligu i Dodaj u ekipu s otvorenom tipkovnicom pomaknu se gore, polje i prvi rezultat s Dodaj su iznad tipkovnice (#137) | admin | `tests/profil/c9-dodaj-tipkovnica.spec.ts` › Ekipa (admin, mobitel): s otvorenom tipkovnicom Dodaj igrača i Dodaj u ligu…; › Igrač (admin, mobitel): s otvorenom tipkovnicom Dodaj u ekipu… |
| Burza: Trebam zamjenu s provjerom broja, broj na profil | igrač | `tests/burza/c8-objava.spec.ts` › Trebam zamjenu: Objavi oglas waits for a whole number, then the ad goes up for the picked night and teammate and the number goes on the profile |
| Burza: večer maknuta iz rasporeda dok je obrazac otvoren | igrač | `tests/burza/c8-objava.spec.ts` › Trebam zamjenu: a night the league stopped playing while the form was open is refused with the server's words, and nothing goes up |
| Burza: Tražim partnera, broj s profila, Zamijeni i broj na profilu | igrač | `tests/burza/c8-objava.spec.ts` › Tražim partnera: the profile's number is filled in, a new one asks before replacing it, and the ad goes up for the league |
| Burza: Dostupan sam (barem jedno), broj s profila | igrač | `tests/burza/c8-objava.spec.ts` › Dostupan sam: Objavi oglas needs at least one of Zamjena and Novi partner, and the ad shows the profile's number, also once it changes |
| Burza: uredi Dostupan sam ponovnom objavom | igrač | `tests/burza/c8-uredi.spec.ts` › editing Dostupan sam: the form opens filled in from the open ad, and publishing it changes that ad instead of adding one |
| Burza: uredi Tražim partnera | igrač | `tests/burza/c8-uredi.spec.ts` › Tražim partnera for the same league again changes the open ad's text and number instead of adding one |
| Burza: uredi Trebam zamjenu, druga večer je novi oglas | igrač | `tests/burza/c8-uredi.spec.ts` › Trebam zamjenu for the same night and teammate again changes the open ad's number and note; another night is another ad |
| Burza: Zatvori oglas na stranici oglasa | igrač | `tests/burza/c8-uredi.spec.ts` › Zatvori oglas on the ad's page: it says it is closed, leaves Burza and is in Moji oglasi' Prošli |
| Burza: Objavi ponovno na mjestu | igrač | `tests/burza/c8-uredi.spec.ts` › Objavi ponovno puts a closed ad back up in place: it moves to Aktivni as Objavljeno ponovno and Burza lists it as new |
| Burza: Objavi ponovno kad je isti oglas gore (Već imaš ovakav oglas) | igrač | `tests/burza/c8-uredi.spec.ts` › Objavi ponovno when the same ad is already up brings up the open one with Već imaš ovakav oglas, and makes no copy |
| Burza: Objavi ponovno zamjene kojoj je večer prošla | igrač | `tests/burza/c8-uredi.spec.ts` › Objavi ponovno on a substitute ad whose night has passed opens Trebam zamjenu filled in from it, and the new night's ad leaves the old one in Prošli |
| Burza: Moji oglasi (Aktivan / Istekao / Zatvoren, rokovi) | igrač | `tests/burza/c8-moji.spec.ts` › Moji oglasi shows each of the player's ads under Aktivni or Prošli with its status, when it closes and what can be done with it |
| Burza: Zatvori oglas u Mojim oglasima | igrač | `tests/burza/c8-moji.spec.ts` › Zatvori oglas on Moji oglasi closes without asking: the card moves to Prošli as Zatvoren upravo |
| Burza: kartice (zamjene, partneri, dostupni), istekli ne | igrač | `tests/burza/c8-moji.spec.ts` › Burza's tabs list the open ads of their kind, never an expired or closed one, and Zamjene steps through the nights |
| Burza gosta: javni popis, bez Mojih oglasa, Objavi → Prijava | gost | `tests/burza/c8-gost.spec.ts` › a guest reads every open ad of the public Burza, has no Moji oglasi, and is sent to Prijava to publish |
| Burza gosta: prijava s obrasca vraća na obrazac (`test.fail`: router cache drži preusmjeravanje 30 s, zajednički kod; Bela #79) | gost | `tests/burza/c8-gost.spec.ts` › a guest sent to Prijava from Objavi comes back to the form once logged in |
| Burza gosta: bez brojeva, Prijavi se da vidiš broj otvara „Sjedni za stol.” i vraća na oglas s brojem (Bela #11, Belin `3eb80df`) | gost | `tests/burza/c8-gost.spec.ts` › a guest gets no phone number, and logging in from an ad brings its number back to the ad (Bela #11) |
| Odigrana večer (sva kola, svi stolovi zatvoreni): Trebam zamjenu i Nađi zamjenu nude sljedeću večer, večerašnji oglas u Prošli (Bela #75) | igrač | `tests/burza/c8-odigrana.spec.ts` › Trebam zamjenu i Nađi zamjenu nakon odigrane večeri nude tek sljedeću večer, a večerašnji oglas prelazi u Prošli |
| Sve API rute × gost, igrač, organizator, admin (Lokacije, konferencije i Podjela uključene) | gost, igrač, organizator, admin | `tests/dozvole/b-dozvole.spec.ts` › jedan test po retku tablice ("METHOD /route · guard · note") |
| Server kaže svakoj roli što smije | gost, igrač, organizator, admin | `tests/dozvole/b-dozvole.spec.ts` › /api/auth/me tells each role what the capability map lets it do |
| Ukupni poredak lige je javan: gost čita stranicu (i /league/current) s redovima ekipa (Belin DECISIONS 119.7) | gost | `tests/dozvole/b-poredak-javan.spec.ts` › gost čita Ukupni poredak lige s redovima ekipa, i preko /league/current |
| API Ukupnog poretka gostu bez slika ekipa, prijavljenom igraču one koje smije vidjeti | gost, igrač | `tests/dozvole/b-poredak-javan.spec.ts` › gost u Ukupnom poretku ne dobiva slike ekipa, prijavljeni igrač dobiva one koje smije vidjeti |
| Svaki API handler ima redak u tablici dozvola | — | `tests/dozvole/b-dozvole.spec.ts` › every handler of src/app/api has a row in the table, and every row a handler |
| Organizator: Tko igra na stolu svog turnira (`test.fail`: Bela #83, `f0a8b44` dolazi sa syncom) | organizator | `tests/dozvole/b-dozvole.spec.ts` › GET/PUT /api/rounds/[id]/lineup · logged in · a finished table of the organizer's own tournament · organizer |
| Organizator: Makni ekipu na svom turniru (#84) | organizator | `tests/dozvole/b-dozvole.spec.ts` › DELETE /api/admin/tournaments/[id]/teams/[teamId] · tournament.manage.own · the organizer's own tournament before its start · organizer |
| Organizator: Nova ekipa, preimenovanje, dodaj i makni igrača (Belin `28d19f2`) | organizator | `tests/dozvole/b-dozvole.spec.ts` › POST /api/teams · team.create · organizer; PATCH /api/teams/[id] · rename to its own name · organizer; POST /api/teams/[id]/players · team.edit · organizer; DELETE /api/teams/[id]/players/[playerId] · team.edit · organizer |
| Organizator: ispravak igre na tuđem stolu odbijen prije provjere tijela (popravljeno u `8c883c9b`) | organizator | `tests/dozvole/b-dozvole.spec.ts` › PUT /api/admin/hands/[kind]/[resultId] · tournament.manage.own · a league table · organizer; … · the admin's tournament · organizer |
| Organizatorovi Turniri (samo svoji) i traka Turniri · Ekipe · Igrači | organizator | `tests/turniri/c7-svoj-turnir.spec.ts` › the organizer's Turniri list only the tournaments they made, under a bar of Turniri, Ekipe and Igrači only |
| Početna organizatora otvara Turnire (Belin `52ef6b3`) | organizator | `tests/turniri/c7-svoj-turnir.spec.ts` › Početna opens the organizer's phone on their own Turniri, not on the players' Početna |
| Novi turnir organizatora | organizator | `tests/turniri/c7-svoj-turnir.spec.ts` › the organizer makes a tournament with Novi turnir, and it is theirs |
| Podaci: Lokacija, Kotizacija, Igra se do 51, Kraj partije „na prolaz” | organizator | `tests/turniri/c7-svoj-turnir.spec.ts` › the organizer changes their tournament in Podaci (Lokacija, Kotizacija, Igra se do, Kraj partije), and Spremi promjene saves it |
| Nova lokacija iz Podataka | organizator | `tests/turniri/c7-svoj-turnir.spec.ts` › the organizer adds a new place with Nova lokacija in Podaci, and their tournament is played there |
| Prijave otvorene / zatvorene, Dodaj ekipu | organizator | `tests/turniri/c7-svoj-turnir.spec.ts` › the organizer closes and reopens their sign-ups and adds a team with Dodaj ekipu |
| Obriši prijavu u Obrisane prijave i Vrati prijavu (svoj turnir, #84, Belin DECISIONS 148) | organizator | `tests/turniri/c7-svoj-turnir.spec.ts` › Obriši prijavu takes a team off the organizer's own tournament into Obrisane prijave … |
| Otkaži i Vrati turnir (Tresetino pravilo dok Belin `8db335f` ne stigne) | organizator | `tests/turniri/c7-svoj-turnir.spec.ts` › the organizer cancels their tournament with Otkaži turnir and brings it back with Vrati turnir |
| Obriši turnir: poslužitelj odbija; gumb skriven (`test.fail`: Belin `8db335f`) | organizator | `tests/turniri/c7-svoj-turnir.spec.ts` › the server refuses the organizer's Obriši turnir …; › Podaci doesn't give the organizer Obriši turnir, which only an admin may do |
| Dodaj kolo i Obriši kolo na završenom turniru | organizator | `tests/turniri/c7-svoj-turnir.spec.ts` › on their finished tournament the organizer adds a Kolo with Dodaj kolo and deletes it again |
| Skica kola · Pušački stolovi na mobitelu (prekidač i stolovi kao u ligi): ekipa s najviše pušača za pušačkim stolom, parovi ostaju, oznaka u Skici i Kolu 1 (Belin DECISIONS 127) | organizator | `tests/turniri/c7-dan-turnira.spec.ts` › on Skica kola the organizer switches Pušački stolovi on … |
| Podaci bez Pušačkih stolova; Spremi promjene ne dira stolove sa Skice kola (Belin DECISIONS 127) | organizator | `tests/turniri/c7-svoj-turnir.spec.ts` › Podaci has no Pušački stolovi any more … |
| Skica kola · Pušački stolovi na računalu (prekidač i stolovi kao u ligi; Novi turnir i Podaci ih više nemaju): Stol 1 isključen pa odmah Objavi kolo, Kolo 1 se objavi sa Stolom 2 kao pušačkim (Belin DECISIONS 127) | organizator (računalo) | `tests/turniri/c7-svoj-turnir.racunalo.spec.ts` › on the computer Skica kola has Pušački stolovi: switched on, Stol 1 off and Objavi kolo at once … |
| Potvrdi dolazak, Otišli i Vrati ekipu (bez prekidača Aktivna; Belin DECISIONS 148) | organizator | `tests/turniri/c7-dan-turnira.spec.ts` › on the day the organizer marks the teams that came with Potvrdi dolazak, and Otišli and Vrati ekipu put a mistake right |
| Prijave zatvorene → Složi Kolo 1 → Objavi kolo | organizator | `tests/turniri/c7-dan-turnira.spec.ts` › the organizer closes sign-ups, makes Kolo 1 with Složi Kolo 1 and publishes it |
| Otišli nakon Kola 1 i Vrati ekipu (Belin DECISIONS 148) | organizator | `tests/turniri/c7-dan-turnira.spec.ts` › once their tournament has started the organizer takes a team out of the next Kolos with Otišli … |
| Preskočen stol u 10. minuti (ne u 9.), Uredi ishod 5 : 0 | organizator | `tests/turniri/c7-dan-turnira.spec.ts` › a table skipped at 10 minutes gets the organizer's Uredi ishod: one team's win (5 : 0), the other out |
| Vrati stol | organizator | `tests/turniri/c7-dan-turnira.spec.ts` › Vrati stol puts the organizer's skipped table back in play, with both teams in and their bans lifted |
| Vrijeme kola | organizator | `tests/turniri/c7-dan-turnira.spec.ts` › the organizer's Kolo shows Vrijeme kola: running from its publishing, then how long it lasted once its last table closed |
| Tko igra i upis igre na svom stolu (`test.fail`: Bela #83, `f0a8b44` dolazi sa syncom) | organizator | `tests/turniri/c7-dan-turnira.spec.ts` › the organizer opens a table of their Kolo 1, confirms Tko igra and enters a hand on the scorepad |
| Upiši igru i Ispravi kroz rute semafora | organizator | `tests/turniri/c7-dan-turnira.spec.ts` › the scorepad's routes take the organizer's hands on a table of their own tournament: Upiši igru and Ispravi |
| Tuđi turnir: nije u Turnirima, „Ovo nije tvoj turnir.” | organizator | `tests/turniri/c7-tudi-turnir.spec.ts` › the admin's tournament (open, live) is not in the organizer's Turniri, and its Upravljanje turnirom says it isn't theirs |
| Tuđi stol: bez semafora, Tko igra odbija | organizator | `tests/turniri/c7-tudi-turnir.spec.ts` › a table of the admin's live tournament shows the organizer no scorepad, and Tko igra refuses them |
| Tuđi stol: „Provjeri vezu” umjesto „Ovo nije tvoj turnir.” (`test.fail`: Bela #86) | organizator | `tests/turniri/c7-tudi-turnir.spec.ts` › a table of the admin's live tournament tells the organizer it isn't theirs, not to check their connection |
| Tuđi turnir: 46 ruta odgovara 403 | organizator | `tests/turniri/c7-tudi-turnir.spec.ts` › on the admin's tournament (open, live) the organizer's … is refused with 403 and changes nothing |
| Svoj turnir: iste rute čitaju | organizator | `tests/turniri/c7-tudi-turnir.spec.ts` › the organizer's own tournaments answer the same reads: Upravljanje, Dodaj ekipu's search and a table's scorepad |
| Upravljanje ligom i Nova liga na mobitelu, Sponzori → Početna | organizator | `tests/turniri/c7-admin-stranice.spec.ts` › on the phone the league's management and Nova liga stay the admin's, and Sponzori sends the organizer to Početna |
| Stranica igrača bez adminovih kontrola i privatnih podataka | organizator | `tests/turniri/c7-admin-stranice.spec.ts` › a player's page shows the organizer none of the admin's controls and none of the player's private data; › a player's overview sends the organizer the phone number and nothing else private |
| Mobitel igrača (`test.fail`: Belin `8db335f`) | organizator | `tests/turniri/c7-admin-stranice.spec.ts` › a player's page shows the organizer the player's phone number |
| Liga, igrači, Konferencije, Podjela, Lokacije: 25 ruta odgovara 403 | organizator | `tests/turniri/c7-admin-stranice.spec.ts` › the organizer's … is refused with 403 and changes nothing |
| Izbornik na računalu, Sponzori → Početna | organizator | `tests/turniri/c7-admin-stranice.racunalo.spec.ts` › the organizer's menu on the computer holds Turniri, Ekipe and Igrači of the admin's items; › Sponzori by its address sends the organizer to Početna |
| Upravljanje ligom i Nova liga na računalu šalju na Početnu (#87) | organizator | `tests/turniri/c7-admin-stranice.racunalo.spec.ts` › Upravljanje ligom by its address sends the organizer to Početna on the computer; › Nova liga by its address sends the organizer to Početna on the computer |
| Prijelaz stranice koji preglednik preskoči (prozor promijeni veličinu dok Sponzori šalju na Početnu): stranica se promijeni, bez greške | organizator | `tests/turniri/c7-admin-stranice.racunalo.spec.ts` › when the window changes while Sponzori sends the organizer to Početna, the browser skips the transition … |
| Svaka stranica kao gost: javne se otvore (Početna gosta, turniri, Burza, Ukupni poredak), ostale vode na Prijavu s `?next=` | gost | `tests/smoke/a-stranice.spec.ts`, `a-stranice.racunalo.spec.ts` › guest · <stranica> … |
| Svaka stranica kao igrač: svoje stranice, svoja igra, Početna ili odbijanje za tuđe i adminove | igrač | `tests/smoke/a-stranice.spec.ts`, `a-stranice.racunalo.spec.ts` › player · <stranica> … |
| Svaka stranica kao organizator: svoj turnir, Ekipe i Igrači, „Ovo nije tvoj turnir.” na tuđem, ništa od lige ni Lokacija (`test.fail`: tuđi stol, Bela #86; tuđi semafor, Bela #88) | organizator | `tests/smoke/a-stranice.spec.ts`, `a-stranice.racunalo.spec.ts` › organizer · <stranica> … |
| Svaka stranica kao admin: adminovi ekrani na mobitelu i računalu, stol vodi na Tko igra, Lokacije, Ekipe/Podaci/Podjela/Kola, Kolo turnira s Vrijeme kola, Uredi ishod i Vrati stol | admin | `tests/smoke/a-stranice.spec.ts`, `a-stranice.racunalo.spec.ts` › admin · <stranica> … |
| Vrijeme do stranice, 10 najsporijih (samo podatak) | sve | `tests/smoke/a-stranice.spec.ts`, `a-stranice.racunalo.spec.ts` › afterAll (`results/a-slowest-<projekt>.txt`) |

## Navigacija (redizajn, Belin REDESIGN_PLAN.md)

| Tok | Uloga | Test |
| --- | --- | --- |
| Donja traka Početna · Natjecanja · Blok · Zajednica, otvorena kartica označena, zaglavlje kartica; Blok, Zajednica vodi na Burzu i Rejting; stranica ispod kartice: gornji red, Natrag na karticu, Objavi na dnu Burze | igrač | `tests/navigacija/nav-tabovi.spec.ts` › igrač prolazi kroz četiri kartice, a svaka otvara svoj… |
| Stranica otvorena poveznicom: Natrag, naslov i Početna; Natrag na nadređenu stranicu ili Početnu, Početna kući | igrač | `tests/navigacija/nav-tabovi.spec.ts` › stranica otvorena poveznicom ima Natrag, svoj naslov i Početnu; kad nema kamo natrag, Natrag… |
| Svaka stranica ispod kartica ima gornji red Natrag · naslov · Početna i nema donje trake | igrač | `tests/navigacija/nav-tabovi.spec.ts` › svaka stranica ispod kartica ima Natrag, svoj naslov i Početnu u jednom redu… |
| Početna stanje 1 (gost): Trešeta blok, kartica Natjecanja (vodi na Natjecanja), Sljedeća natjecanja (turnir s Prijavi otvara turnir, liga bez Prijavi otvara poredak) i Sva | gost | `tests/navigacija/nav-pocetna.spec.ts` › gostova Početna je stanje 1: Trešeta blok, Natjecanja… |
| Početna bez ijednog sljedećeg natjecanja: Sljedeća natjecanja ostaje s naslovom i Sva, ispod kartica s peharom „Nema nadolazećih natjecanja" (ni jednog na koje nisi prijavljen) | gost | `tests/navigacija/nav-pocetna.spec.ts` › kad nema nijednog sljedećeg natjecanja… |
| Početna stanje 2: kartica večeri na dan s Potvrdom dolaska za sat testa (čeka, Tu smo ili Niste potvrdili), bez Pozovi ekipu i bez datuma | igrač | `navigacija/nav-pocetna.spec.ts` › igrač prijavljen za večerašnju večer lige ima prije njenog prvog… |
| Početna stanje 2: ekipa koja je potvrdila dolazak lige vidi Krećemo uskoro s Odlazimo ispod (pita prije) | igrač | `tests/navigacija/nav-pocetna.spec.ts` › ekipa koja je potvrdila dolazak večeras prije prvog kola… |
| Potvrda dolaska lige na Početnoj: Tu smo ostaje stisnut pa Krećemo uskoro, Odlazimo prije početka vraća potvrdu, nakon početka Tu smo · Želimo uskočiti | igrač | `tests/navigacija/nav-pocetna-liga.spec.ts` › Potvrda dolaska lige na Početnoj: Tu smo → Krećemo uskoro… |
| Početna stanje 2: kartica turnira prije dana (datum, bez reda formata, ekipa s Prijavljeni, mjesto s Okupljanje od i Otvori u kartama, bez Potvrde dolaska), Pozovi ekipu kopira poveznicu i ostaje na Početnoj, kartica otvara turnir, a ime ekipe otvara stranicu ekipe | igrač | `navigacija/nav-pocetna-turnir.spec.ts` › turnir koji dolazi: datum, ekipa s Prijavljeni… |
| Početna stanje 2: turnir na listi čekanja (Lista čekanja, lokacija) | igrač | `tests/navigacija/nav-pocetna-turnir.spec.ts` › turnir na listi čekanja: kartica kaže Lista čekanja… |
| Početna stanje 2 na dan turnira: Turnir danas bez datuma, Potvrda dolaska od okupljanja s gumbom koji čeka, bez Pozovi ekipu | igrač | `navigacija/nav-pocetna-turnir.spec.ts` › na dan turnira kartica je Turnir danas… |
| Tu smo na turniru: gumb stisnut pa Krećemo uskoro, Odlazimo prije početka vraća potvrdu | igrač | `tests/navigacija/nav-pocetna-turnir.spec.ts` › Tu smo u prozoru potvrde: gumb se stisne… |
| Nakon početka turnira bez potvrde: Niste potvrdili dolazak, Tu smo · Želimo uskočiti vraća ekipu i karticu pretvara u Krećemo uskoro | igrač | `tests/navigacija/nav-pocetna-turnir.spec.ts` › nakon početka bez potvrde: Niste potvrdili dolazak… |
| Kraj turnira na Početnoj: ekipa je odigrala stol zadnjeg kola dok drugi još igraju; Pobjede, Neriješeno, Porazi i Razlika ekipe, promjena rejtinga igrača, Odigrano jedino kolo, Poredak turnira otvara poredak; bez Odlazimo | igrač | `navigacija/nav-pocetna-turnir.spec.ts` › kad ekipa odigra stol zadnjeg kola: Kraj turnira… |
| Dugo ime lokacije na kartici turnira (opcija B dugih imena): jedan redak, malo manja slova pa …, redak lokacije ostaje 64 px | igrač | `navigacija/nav-pocetna-turnir.spec.ts` › dugo ime lokacije na kartici turnira… |
| Ime na karticama Početne (opcija C dugih imena): mjesto za dva retka (57 px), kratko ime u sredini, predugo malo manjim slovima u dva retka pa …, naglasci velikih slova neodrezani, kartice jednako visoke | igrač | `navigacija/nav-pocetna-turnir.spec.ts` › ime na karticama… |
| Ime lige na kartici Sljedeća večer (opcija C): ime u jednom retku u sredini mjesta za dva retka, kartica lige visoka kao kartica turnira s imenom u dva retka | igrač | `navigacija/nav-pocetna-liga.spec.ts` › ime lige na kartici Sljedeća večer… |
| Početna stanje 3 za turnir: između kola Kolo n uskoro (STOL ?, Protivnik nakon ždrijeba) i Odlazimo, bez Poredak i rezultati; svakih 30 s stol novog kola (#85) s Kolo 2/2 i Odlazimo nakon ovog kola; Poredak i kola otvoreni na Kolu 2 s našim stolom prvim (označen, bez pila Vaš stol), Poredak s Vašim mjestom; na niskom ekranu Početna ostaje na vrhu (pilovi se pomiču samo vodoravno), Započni igru na našem stolu vodi na Tko igra | igrač | `tests/turniri/c3-kolo2.spec.ts` › Početna ponovno čita igračev stol svakih 30 s dok se njegov… |
| Odlazimo na Početnoj između kola turnira: pita prije, ekipa postaje Neaktivna, gumb nestaje, sljedeće kolo je ne smješta | igrač | `tests/turniri/c3-kolo2.spec.ts` › Odlazimo na Početnoj između kola turnira pita prije, ekipa postaje Neaktivna,… |
| Natjecanja · Sljedeće: turniri (Prijavi, Čekanje, Zatvoreno ili Igraš) i svaka sljedeća večer lige s vremenom i mjestom po mjesecima; Tvoje samo igračeva; red otvara turnir | igrač | `tests/navigacija/nav-natjecanja.spec.ts` › Natjecanja: Sljedeće ima turnire i svaku sljedeću večer lige… |
| Natjecanja · Uživo: liga igrača sa Stol N, turnir s Prati, crvena točka na kartici; liga otvara večerašnji Dnevni poredak | igrač | `tests/navigacija/nav-natjecanja.spec.ts` › Natjecanja · Uživo: večeras liga igrača sa Stol N… |
| Natjecanja · Završeno: Rezultati, Otkazano, večer lige s brojem okupljanja i svojim pregledom (DECISIONS 176); Natrag s turnira vraća na Završeno | igrač | `navigacija/nav-natjecanja.spec.ts` › Natjecanja · Završeno: najnovije prvo… |
| Natjecanja · Završeno: Rezultati, Otkazano, večer lige s brojem okupljanja i svojim Dnevnim poretkom; Natrag s turnira vraća na Završeno | igrač | `tests/navigacija/nav-natjecanja.spec.ts` › Natjecanja · Završeno: najnovije prvo… |
| Natjecanja · Završeno: mjesto ekipe na večeri lige koju je igrala (iz Dnevnog poretka), Rezultati na večeri koju nije | igrač | `tests/navigacija/nav-natjecanja.spec.ts` › Natjecanja · Završeno: večer lige koju je ekipa igrala… |
| Dnevni poredak lige: prva kartica je uvijek Ukupni poredak (i igraču koji nije u ligi, otvorenom iz Natjecanja · Završeno kroz pregled večeri i Okupljanja), ostaje u adresi | igrač bez ekipe | `navigacija/nav-dnevni-ukupni.spec.ts` › igrač koji nije u ligi otvori prošlu večer lige iz Natjecanja… |
| Dnevni poredak lige: prva kartica je uvijek Ukupni poredak (i igraču koji nije u ligi, otvorenom iz Natjecanja · Završeno), ostaje u adresi | igrač bez ekipe | `navigacija/nav-dnevni-ukupni.spec.ts` › igrač koji nije u ligi otvori prošlu večer lige iz Natjecanja… |
| Dnevni poredak lige · Ukupni poredak: strelice datuma ostaju na kartici i pokazuju ukupni poredak nakon te večeri (prethodna večer, pa opet sadašnji) | igrač bez ekipe | `navigacija/nav-dnevni-ukupni.spec.ts` › strelice datuma na kartici Ukupni poredak ostaju na njoj… |
| Dnevni poredak lige · Ukupni poredak: zadnja večer lige koja je završila ima promjenu mjesta (+/−), sadašnji Ukupni poredak te lige nema | igrač bez ekipe | `navigacija/nav-dnevni-ukupni.spec.ts` › zadnja večer lige koja je završila… |
| Natjecanja · Uživo: kolo lige objavljeno dok je kartica otvorena dođe na čitanju od 30 s | igrač | `tests/navigacija/nav-natjecanja-uzivo.spec.ts` › Natjecanja · Uživo: kolo lige objavljeno dok je kartica otvorena… |
| Natjecanja · Uživo: večer lige koja odigra svoj Broj kola prelazi u Završeno s mjestom ekipe, bez čekanja 08:00 | igrač | `tests/navigacija/nav-natjecanja-uzivo.spec.ts` › Natjecanja · Uživo: večer lige koja odigra svoj Broj kola… |
| Natjecanja · Završeno: konačno mjesto ekipe na turniru koji je odigrala | igrač | `tests/navigacija/nav-natjecanja-zavrseno.spec.ts` › Natjecanja · Završeno: turnir koji je ekipa odigrala do kraja… |
| Završena večer lige: Vaša večer s mjestom iz Dnevnog poretka, kartice (Okupljanja na tu večer, Statistika uskoro), Moje partije po okupljanjima; večer bez ekipe: Pobjednik večeri s drugim i trećim i tko vodi, Moje partije za ekipu lige koja još nije igrala (scenarij E2E · Moje partije), bez nje za igrača izvan lige (DECISIONS 176) | igrač | `navigacija/nav-zavrseno-liga.spec.ts` › Završena večer lige: Vaša večer…; › Završena večer lige koju ekipa nije igrala… |
| Natjecanja kao gost: bez Igraš, Tvoje traži prijavu | gost | `tests/navigacija/nav-natjecanja.spec.ts` › Natjecanja kao gost… |
| Natjecanja: dugo ime turnira u dva retka punom veličinom, redak ispod jedan redak (manje pa …), kratko ostaje puno, dan u tjednu na kartici datuma (DECISIONS 141, 166) | gost | `navigacija/nav-natjecanja-imena.spec.ts` › Natjecanja: dugo ime turnira ide u dva retka punom veličinom… |
| Zajednica: Igrači, Ekipe, Rejting i Karta za igrača, gost samo Kartu koju otvara bez prijave; gostu Tvoje na kartici mjesta daje Prijavi se koja se vraća na Kartu; sekcija Javi se adminu (naslov i redak): prvo Žalbe / prijedlozi samo s prijavom, pa Pitanja za sve, zatvorena dok se ne dodirnu, pa ime i broj admina s Nazovi i WhatsApp | igrač, gost | `navigacija/nav-zajednica.spec.ts` › Zajednica: igrač ima Igrače, Ekipe, Rejting i Kartu… |
| Zajednica: Igrači, Ekipe, Rejting i Karta za igrača, gost samo Kartu koju otvara bez prijave; gostu Tvoje na kartici mjesta daje Prijavi se koja se vraća na Kartu; sekcija Javi se adminu (naslov i redak): Pitanja za sve, zatvorena dok se ne dodirnu, pa ime i broj admina s Nazovi i WhatsApp, i Žalbe / prijedlozi samo s prijavom | igrač, gost | `navigacija/nav-zajednica.spec.ts` › Zajednica: igrač ima Igrače, Ekipe, Rejting i Kartu… |
| Zajednica: Igrači, Ekipe, Rejting i Karta za igrača, gost samo Kartu koju otvara bez prijave; gostu Tvoje na kartici mjesta daje Prijavi se koja se vraća na Kartu; Pitanja za sve: zatvorena dok se ne dodirnu, pa ime i broj admina s Nazovi i WhatsApp | igrač, gost | `navigacija/nav-zajednica.spec.ts` › Zajednica: igrač ima Igrače, Ekipe, Rejting i Kartu… |
| Natjecanja: dugo ime turnira manjim slovima pa u dva sitna retka (kao ime ekipe), redak ispod jedan redak (manje pa …), kratko ostaje puno (DECISIONS 141) | gost | `navigacija/nav-natjecanja-imena.spec.ts` › Natjecanja: dugo ime turnira ide manjim slovima… |
| Zajednica: Igrači, Ekipe, Rejting i Karta za igrača, gost samo Kartu koju otvara bez prijave; gostu Tvoje na kartici mjesta daje Prijavi se koja se vraća na Kartu | igrač, gost | `tests/navigacija/nav-zajednica.spec.ts` › Zajednica: igrač ima Igrače, Ekipe, Rejting i Kartu… |
| Igrači i Ekipe na igračevom mobitelu: popis za čitanje (bez Pozovi igrača, poretka, oznaka i Nova ekipa), traženje, red otvara igrača ili ekipu, Natrag na popis | igrač | `tests/navigacija/nav-zajednica.spec.ts` › Igrači i Ekipe na igračevom mobitelu… |
| Karta: otvara se na svim mjestima bez odabranog (karta stane sva mjesta), dodir na pin otvara karticu mjesta s karticama Natjecanja: Sljedeće po mjesecima sa svakom večeri lige na svoj datum, Završeno sa završenim i otkazanim turnirom i zadnjom večeri lige s mjestom ekipe ili Rezultati (nova kartica počinje na vrhu), Uživo s točkom i turnirom koji se igra, kartica ostaje odabrana na drugom mjestu, Tvoje na mjestu kaže Ovdje nisi prijavljen…; Otvori u Kartama stoji dolje dok se popis pomiče, ručica je povlači gore i dolje, a kartica smanjena kratkom karticom ostaje pola; povlačenje dolje, Escape, Zatvori karticu i dodir na kartu je zatvaraju; Lige i Turniri ostavljaju mjesta s tom vrstom, traženje zatvara karticu i radi bez č i po adresi, Natrag na Zajednicu | igrač | `tests/navigacija/nav-zajednica.spec.ts` › Karta: otvara se na svim mjestima bez odabrane lokacije… |
| Karta · Uživo: turnir koji na mjestu počne dok je kartica mjesta otvorena na Uživo dođe na sljedećem čitanju od 30 s, s točkom | igrač | `tests/navigacija/nav-zajednica.spec.ts` › Karta · Uživo: turnir koji na mjestu počne… |
| Lokacije: mjesto bez koordinata ili bez poveznice piše zašto nije na Karti, mjesto s njima ništa | admin | `tests/navigacija/nav-zajednica.spec.ts` › Lokacije: mjesto bez koordinata piše zašto nije na Karti… |
| Početna stanje 3 za ligu: kolo objavljeno dok je Početna otvorena donese stol (Započni igru) i Poredak i kola (Kolo 1, kolo večeri) na osvježavanju od 30 s, a Natjecanja u traci dobije crvenu točku | igrač | `tests/navigacija/nav-pocetna-liga.spec.ts` › kolo objavljeno dok je Početna otvorena… |
| Početna između kola lige: nakon odigranog stola Sljedeći stol sa stolom i Kolo 1/1, bez rezultata i bez Odlazimo kad večer nema početak | igrač | `navigacija/nav-pocetna-liga.spec.ts` › liga na Početnoj između kola… |
| Kraj večeri na Početnoj: nakon stola zadnjeg kola Pobjede, Neriješeno, Porazi i Razlika ekipe, promjena rejtinga igrača, Odigrano jedino kolo, bez datuma i mjesta; Dnevni poredak otvara večerašnji poredak | igrač | `navigacija/nav-pocetna-liga.spec.ts` › liga na Početnoj nakon zadnjeg kola: Kraj večeri… |
| Početna stanje 2 prije večeri lige: kartica Sljedeća večer s datumom (jedina kartica lige s datumom), datum otvara Raspored te lige, ime ekipe vodi na stranicu ekipe | igrač | `navigacija/nav-pocetna-liga.spec.ts` › liga na Početnoj prije svoje večeri: kartica Sljedeća večer… |
| Odlazimo lige nakon početka: između kola pita prije, ekipa je Otišli ste, Tu smo · Želimo uskočiti je vraća prije sljedećeg kola (opet Sljedeći stol s Odlazimo) | igrač | `tests/navigacija/nav-pocetna-liga.spec.ts` › liga na Početnoj nakon početka… |
| Odlazimo lige prije početka kad je kolo već izašlo: odlazak (Otišli ste), ne poništavanje potvrde | igrač | `tests/navigacija/nav-pocetna-liga.spec.ts` › liga na Početnoj prije početka, a kolo je već izašlo… |
| Početna stanje 3: stol na vrhu, bez kartica i Sljedećih natjecanja; Odlazimo nakon ovog kola pita prije; Poredak i kola otvoreni na kolu koje se igra (pil vidljiv u traci) s našim stolom prvim (označen, bez pila Vaš stol); Ukupni (pehari) i Dnevni poredak s Vašim mjestom; povlačenje prsta po ploči mijenja pil | igrač | `tests/navigacija/nav-pocetna.spec.ts` › igrač čiji se stol igra ima stanje 3: stol na vrhu, pa… |
| Natrag na meču vodi na Početnu, i nakon spremljenih igara i nakon "Je li ovo nova igra?" (DECISIONS 108) | igrač | `tests/liga/c1-stol.spec.ts` › Tko igra pokreće stol, a igre upisane…; `tests/liga/c2-dva-telefona.spec.ts` › ista igra s oba mobitela: drugi dobiva pitanje… |
| Ista traka za gosta, Prijava u zaglavlju, kartice bez prijave, bez čitanja rejtinga | gost | `tests/navigacija/nav-tabovi.spec.ts` › gost ima istu traku i Prijavu u zaglavlju,… |
| Adminova traka na mobitelu; Prikaz igrača ima traku igrača, Admin vraća s bilo koje kartice | admin | `tests/navigacija/nav-tabovi.spec.ts` › adminov mobitel zadržava svoju traku; Prikaz igrača ima traku… |
| Računalo nema traku igrača; adrese kartica vode na Turnire, Početnu i Burzu | igrač, gost | `tests/navigacija/nav-tabovi.racunalo.spec.ts` › računalo nema igračevu donju traku, a adrese kartica vode… |
| Računalo zadržava svoj vrh stranica turnira (traka i veliki naslov), bez gornjeg reda mobitela | igrač | `tests/navigacija/nav-tabovi.racunalo.spec.ts` › računalo zadržava svoj vrh stranica turnira: traku i veliki naslov, a ne… |

## Trešeta blok (redizajn, Belin paket 5)

| Tok | Uloga | Test |
| --- | --- | --- |
| Mi · Vi gosta do 31: igre (11 i zvanja, zadnja na vrhu popisa), Kraj partije, Završi partiju, pobjeda (Zvanja, Kaput; Gotovo, Podijeli, Nova serija i Nova partija na ekranu i na 390 × 664), Nova partija s ploče druge strane, Restart; red na Bloku bez igre u partiji otvara ekran pobjede, a Nova partija s njega nastavlja praznu partiju | gost | `tests/blok/blok-mi-vi.spec.ts` › gost igra Mi · Vi do 31 … |
| Mi · Vi bez zvanja (Upis igre bez tipki Zvanja); izjednačeno na cilju igra se do 41; „s ovim dosta” s ručnom igrom pita strane koje su došle do cilja i pobjeđuje s manje bodova | gost | `tests/blok/blok-mi-vi.spec.ts` › Mi · Vi do 31 bez zvanja: izjednačeno na cilju igra se do 41 … |
| Tko miješa: smjer miješanja u postavkama nove serije, nasumični prvi miješač, stol na bodovniku (miješa i zatim), igra predaje miješanje dalje, Tko miješa? (mjesto za stolom, polja Udesno · Ulijevo kao u postavkama, Spremi), nova partija počinje igračem pobjednika koji je sljedeći u krugu, Nova serija zadrži smjer | gost | `tests/blok/blok-mijesa.spec.ts` › gost bira smjer miješanja, stol na bodovniku pokazuje miješača i sljedećeg … |
| Tko miješa u Ekipama: smjer iz Postavki, mobitel druge ekipe vidi stol okrenut (njegova ekipa su Ja i Partner), Tko miješa? s njegova mobitela vidi se na prvom, igra ide dalje od novog miješača | igrač ekipe (oba mobitela) | `tests/blok/blok-mijesa.spec.ts` › ekipe: smjer iz postavki, mobitel druge ekipe vidi stol okrenut … |
| Gostov Mi · Vi prelazi na račun nakon prijave; na poslužitelju ispravak igre, Završi partiju, Nova partija, Restart, ekran pobjede iz reda na Bloku i novi Mi · Vi umjesto staroga | igrač | `tests/blok/blok-mi-vi.spec.ts` › gostov Mi · Vi prelazi na račun … |
| Upis igre (Belin canvas A6.1): kartica strane pokazuje bodove igre velike i zvanja (+3), a u traci Ukupno; Ručno bez zvanja | gost | `tests/blok/blok-mi-vi.spec.ts` › Upis igre: kartica strane pokazuje bodove igre i zvanja, a dolje ukupno |
| Upis igre stane bez listanja: kartice, zvanja, tipke, Nazad i Spremi na ekranu na 393×759, 393×659, kratkim ekranima iz Belinog #122 i 721–751 px visine (Belin DECISIONS 130, 140) | gost | `tests/blok/blok-mi-vi.spec.ts` › Upis igre stane na ekran bez listanja … |
| Upis igre ispod statusne trake (sigurne zone emulirane): kartice 16 px niže, manje kad nema mjesta; Spremi iznad donje sigurne zone ili 24 px (Belin DECISIONS 133, 134) | gost | `tests/blok/blok-mi-vi.spec.ts` › Upis igre ispod statusne trake … |
| Upis igre koristi cijeli ekran: kartice, razmaci i tipke rastu s mjestom, razmak iznad Nazad · Spremi jednak razmacima između dijelova (Belin DECISIONS 140) | gost | `tests/blok/blok-mi-vi.spec.ts` › Upis igre koristi cijeli ekran … |
| Upis igre (Tresetin canvas „zvanja u redu tipki”, opcija B): 3 · 4 · Obriši zvanja jedan red tipki kao tipke bodova, kutije oko 148 px s bodovima oko 60 px i Ukupno 26 px na 430×932; bez zvanja (Ručno) mjesto reda ostaje prazno, tipke i kutije na istom mjestu | gost | `tests/blok/blok-mi-vi.spec.ts` › Upis igre: 3, 4 i Obriši zvanja su red tipki kao tipke bodova … |
| Nova serija na Bloku (Tresetin canvas „Nova partija (Kraj partije)”): Kraj partije pod Zvanjima, S ovim dosta zadano; (i) uz Zvanja i Kraj partije otvara objašnjenje; sve postavke i Kreni stanu bez listanja na 390×844 i 375×667 | gost | `tests/blok/blok-kraj-partije.spec.ts` › Nova serija: Kraj partije pod Zvanjima … |
| Mi · Vi na prolaz: Kaput umjesto Ručno, izjednačeno na cilju još jedna igra, pobjeđuje ekipa s više bodova, Nova serija pamti kraj | gost | `tests/blok/blok-kraj-partije.spec.ts` › Mi · Vi na prolaz … |
| Prijavljeni igrač pokreće Mi · Vi na prolaz: serija na poslužitelju s match_end NA_PROLAZ, semafor „41 · sa zvanjima · na prolaz”, poslužitelj odbija ručnu igru | igrač | `tests/blok/blok-kraj-partije.spec.ts` › prijavljeni igrač: Mi · Vi na prolaz … |
| Ekipe iz aplikacije: Kraj partije Na prolaz ide u seriju, upis igre ima Kaput | igrač ekipe | `tests/blok/blok-kraj-partije.spec.ts` › ekipe iz aplikacije: Kraj partije Na prolaz … |
| Upis igre s dugim imenima ekipa: ime i bodovi igre stanu u karticu iznad trake, u ravnini na obje strane, ime cijelo na svakoj visini (Belin DECISIONS 131) | igrač ekipe | `tests/blok/blok-ekipe.spec.ts` › Upis igre s dugim imenima ekipa … |
| Ekipe iz aplikacije: Tko igra, igre s oba mobitela (ploča protivnika otvara upis na njihovoj strani), Je li ovo nova igra?, Završi partiju, pobjeda, nova partija serije, Povijest, javni rezultat | igrač, gost | `tests/blok/blok-ekipe.spec.ts` › ekipe iz aplikacije … |
| Kreiraj ekipu u Bloku: suigrač s računom, zauzeto ime se odbija, pa protivnik | igrač | `tests/blok/blok-ekipe.spec.ts` › igrač bez ekipe kreira ekipu u Bloku … |
| Igrač ekipe dodaje suigrača na stranici ekipe | igrač | `tests/blok/blok-ekipe.spec.ts` › igrač ekipe dodaje suigrača s računom na stranici ekipe |
| Ekran pobjede ponovo: red serije na Bloku otvara zadnju završenu partiju (partija u tijeku semafor), Povijest partiju sa serijom nakon nje; Nova partija (Tko igra) i Nova serija (postavke istih ekipa) | igrač | `tests/blok/blok-rezultat.spec.ts` › red serije otvara ekran pobjede zadnje partije, Povijest ekran svoje partije sa serijom nakon nje, a odatle Nova partija ili Nova serija |
| Podijeli rezultat: bez boja i bez Spremi sliku; Pošalji daje dijeljenju mobitela samo sliku, preglednik bez dijeljenja datoteka je preuzme; Poveznica | igrač | `tests/blok/blok-rezultat.spec.ts` › Podijeli rezultat nema boja ni Spremi sliku … |
| Ekran pobjede s dugim imenom ekipe: ime koje ne stane uz veliki broj ide manjim slovima (korak manje uz 42; Bela 13 px uz 524), ne u dva retka od 18 px; uz manji broj (Ukupno) opet 18 px; kratko ime 18 px | igrač | `blok/blok-rezultat.spec.ts` › ekran pobjede: dugo ime ekipe ide manjim slovima … |
| Izreka: igrač šalje, admin jednu odobrava, a drugu odbija na računalu, Blok pokazuje odobrenu kao izreku dana | igrač, admin, gost | `tests/blok/blok-izreka.spec.ts` › igrač šalje izreke, admin jednu odobrava … |
| Izreka dana: jednako visoka kartica za kratku i punu izreku (80 znakova), slova po broju znakova, @anonimni igrač na Bloku i u pregledu Nove izreke | gost, igrač | `blok/blok-izreka.spec.ts` › Izreka dana je jednako visoka za kratku i punu izreku … |

| Tok | Zašto |
| --- | --- |
| Istek zaključavanja nakon 5 pokušaja (5 min) | rok živi u memoriji servera, nema sata za pomaknuti; pokriva ga `loginLimiting.test.ts` |
| Profilna slika na računalu (PhotoDialog, ispusti datoteku) i Koristi Google sliku | C9 je samo mobitel; Google traži pravi račun |
| Završi meč na organizatorovu stolu | završen meč mijenja rejting, a čišćenje fixturea ga ne vraća; 403 na tuđem stolu je pokriven |
| Moj profil s iOS tipkovnicom (smanji se samo visual viewport; Odjava na dnu se skloni) | headless Chromium ne smanjuje samo visual viewport; Android način pokriva `profil/c9-podaci.spec.ts` (#36) |
| /api/auth/[...nextauth] (GET/POST) | pod `next start` bez AUTH_TRUST_HOST odgovara 500 UntrustedHost |
## Nema testa

| Tok | Uloga | Test |
| --- | --- | --- |
| Dodaj sliku, izrez (zum) i Spremi; slika na Moj profil, u Moje ekipe i na stranici ekipe | igrač | `profil/c9-slika.spec.ts` › Dodaj sliku: odabrana slika prolazi kroz rezanje i Spremi, a vidi se na… |
| Odustani u izrezu; igrač sam miče sliku (i iz Mojih ekipa odmah, #80) | igrač | `profil/c9-slika.spec.ts` › Odustani u Pomakni i zumiraj čuva sliku; Makni sliku u… |
| Nova slika u Moje ekipe odmah (#80) | igrač | `profil/c9-slika.spec.ts` › nova slika se odmah vidi u Mojim ekipama, kao na avataru… |
| Tko vidi sliku · Svi / Ja i suigrači / Samo ja | igrač, suigrač, drugi igrač, gost | `profil/c9-privatnost.spec.ts` › Tko vidi sliku · Svi…; › · Ja i suigrači…; › · Samo ja… |
| Moj profil: Mobitel | igrač | `profil/c9-podaci.spec.ts` › Mobitel: prekratak broj se ne može spremiti, 091 234 5678… |
| Moj profil: Datum rođenja | igrač | `profil/c9-podaci.spec.ts` › Datum rođenja: dan u budućnosti ili prije 1900. se ne može spremiti, pravi se sprema… |
| Moj profil: uređivanje s otvorenom tipkovnicom (polje i Spremi na ekranu) | igrač | `profil/c9-podaci.spec.ts` › Mobitel, Korisničko ime, Datum rođenja: s otvorenom tipkovnicom polje i Spremi… (#36) |
| Ekipa i Igrač (admin, mobitel): Dodaj igrača, Dodaj u ligu i Dodaj u ekipu s otvorenom tipkovnicom pomaknu se gore, polje i prvi rezultat s Dodaj su iznad tipkovnice (#137) | admin | `profil/c9-dodaj-tipkovnica.spec.ts` › Ekipa (admin, mobitel): s otvorenom tipkovnicom Dodaj igrača i Dodaj u ligu…; › Igrač (admin, mobitel): s otvorenom tipkovnicom Dodaj u ekipu… |
| Moj profil: Pušač | igrač | `profil/c9-podaci.spec.ts` › Pušač: prekidač se sprema čim se prebaci, kao odgovor na Pušiš li?, i… |
| Moj profil: Moje ekipe | igrač | `profil/c9-podaci.spec.ts` › Moje ekipe: igračeve ekipe s igračima, svaka otvara stranicu ekipe;… |
| Izađi iz ekipe na stranici svoje ekipe (pita prije, ekipa nestaje iz Mojih ekipa); suigrača igrač ne može maknuti (#119) | igrač | `profil/c9-izadi-iz-ekipe.spec.ts` › Izađi iz ekipe: igrač sam izlazi iz svoje ekipe… |
| Odjava s profila | igrač | `profil/c9-podaci.spec.ts` › Odjava: mobitel je odjavljen, profil traži Prijavu, a… |
| Admin: Makni sliku igrača | admin | `profil/c9-admin-slika.spec.ts` › Makni sliku: prvo pita, onda slike… |
| Admin: Zabrani novu sliku | admin, igrač | `profil/c9-admin-slika.spec.ts` › Zabrani novu sliku: slika ostaje, ali igrač ne… |
| Admin (mobitel): Igrači i Ekipe, nova pretraga i novi poredak od vrha popisa (#67); Back s igrača vraća popis gdje je bio | admin | `profil/c9-imenik.spec.ts` › Igrači: nova pretraga, obrisana pretraga i novi redoslijed počinju s vrha popisa (#67); › Ekipe: nova pretraga počinje s vrha…; › Igrači: Natrag sa stranice igrača vraća popis gdje… |
| Admin: Makni sliku sa Zabrani i novu sliku | admin, igrač | `profil/c9-admin-slika.spec.ts` › Makni sliku sa Zabrani i novu sliku: slike nema… |

## Profil

| Tok | Uloga | Test |
| --- | --- | --- |
| Objava oglasa Trebam zamjenu (provjere, broj na profil) | igrač | `burza/c8-objava.spec.ts` › Trebam zamjenu: Objavi oglas čeka cijeli broj, onda se oglas objavljuje… |
| Odbijanje sa servera na obrascu (večer maknuta iz rasporeda) | igrač | `burza/c8-objava.spec.ts` › Trebam zamjenu: večer koju liga prestane igrati dok je obrazac otvoren odbija se riječima poslužitelja… |
| Objava oglasa Tražim partnera (broj s profila, Zamijeni i broj na profilu) | igrač | `burza/c8-objava.spec.ts` › Tražim partnera: broj s profila je upisan, novi broj pita… |
| Objava oglasa Dostupan sam (Odaberi barem jedno, broj profila) | igrač | `burza/c8-objava.spec.ts` › Dostupan sam: Objavi oglas traži barem jedno od Zamjena i Novi partner, a oglas pokazuje… |
| Uređivanje oglasa ponovnom objavom (sve tri vrste, DECISIONS #29) | igrač | `burza/c8-uredi.spec.ts` › uređivanje Dostupan sam: obrazac se otvara…; › Tražim partnera ponovno za istu ligu mijenja tekst i…; › Trebam zamjenu ponovno za istu večer i suigrača mijenja broj i… |
| Zatvori oglas na stranici oglasa | igrač | `burza/c8-uredi.spec.ts` › Zatvori oglas na stranici oglasa: piše da je… |
| Objavi ponovno (na mjestu; kad je isti oglas već gore; zamjena kojoj je večer prošla) | igrač | `burza/c8-uredi.spec.ts` › Objavi ponovno vraća zatvoreni oglas na mjesto: prelazi u Aktivni kao Objavljeno…; › Objavi ponovno kad je isti oglas već objavljen otvara…; › Objavi ponovno na oglasu za zamjenu čija je večer prošla… |
| Moji oglasi: Aktivni i Prošli, stanja i rokovi | igrač | `burza/c8-moji.spec.ts` › Moji oglasi pokazuju svaki igračev oglas pod Aktivni ili Prošli sa stanjem, kad se… |
| Zatvori oglas u Mojim oglasima | igrač | `burza/c8-moji.spec.ts` › Zatvori oglas na Mojim oglasima zatvara bez pitanja: kartica prelazi… |
| Odigrana večer (sva kola, svi stolovi zatvoreni): Trebam zamjenu i Nađi zamjenu nude sljedeću večer, večerašnji oglas u Prošli (#75) | igrač | `burza/c8-odigrana.spec.ts` › Trebam zamjenu i Nađi zamjenu nakon odigrane večeri nude tek sljedeću večer, a večerašnji oglas prelazi u Prošli |
| Kartice Burze i datumi Zamjena, istekli oglasi | igrač | `burza/c8-moji.spec.ts` › kartice Burze nabrajaju otvorene oglase svoje vrste, nikad istekli ni zatvoreni,… |
| Javna Burza za gosta, objava traži prijavu | gost | `burza/c8-gost.spec.ts` › gost čita svaki otvoreni oglas javne Burze, nema Moje oglase, a za… |
| Gost s Objavi na Prijavu i natrag na obrazac (#79) | gost | `burza/c8-gost.spec.ts` › gost poslan na Prijavu s Objavi nakon prijave se vraća na obrazac (#79) |
| Gost bez broja, prijava s oglasa vraća broj (#11) | gost | `burza/c8-gost.spec.ts` › gost ne dobiva broj mobitela, a prijava s oglasa vraća ga na oglas s brojem (#11) |
| Back zatvara Sjedni za stol. na oglasu, ne ostaje preko Burze (#142) | gost | `burza/c8-gost.spec.ts` › Back zatvara Sjedni za stol. otvoren s oglasa i ostaje na oglasu,… (#142) |

## Liga: večer, stol i upis igre

## Turniri: organizator
| Tok | Uloga | Test |
| --- | --- | --- |
| Prijava i odjava ekipe na turnir | igrač | `turniri/c3-prijave.spec.ts` › igrač prijavljuje svoju ekipu na otvoreni turnir i ponovno je odjavljuje |
| Lista čekanja i ulazak prve ekipe nakon odjave | igrač | `turniri/c3-prijave.spec.ts` › pun turnir stavlja prijavu na listu čekanja redom, a ekipa koja se odjavi pušta prvu… |
| Prijave zatvorene i otkazan turnir odbijaju ekipu | igrač | `turniri/c3-prijave.spec.ts` › zatvorene prijave i otkazan turnir odbijaju ekipu, svaki svojim tekstom |
| Sakrij broj prijava (gost, igrač, organizator, admin; DECISIONS #93) | sve | `turniri/c3-prijave.spec.ts` › Sakrij broj prijava: tko vodi turnir vidi koliko se ekipa…; › Sakrij broj prijava na organizatorovu turniru: on… |
| Tu smo, adminov dolazak, zatvaranje dolaska | igrač, admin | `turniri/c3-dolazak.spec.ts` › Tu smo, adminov zaslon dolazaka i vrijeme početka: nepotvrđena ekipa je neaktivna,… |
| Prijave turnira na računalu kao jedna tablica: filteri i pretraga, kanta u Obrisane prijave (prva s liste čekanja ulazi), + s liste čekanja, Vrati prijavu, Otišli i Vrati ekipu prije Kola 1 (DECISIONS 148) | admin | `turniri/c3-prijave-tablica.racunalo.spec.ts` › Prijave kao jedna tablica: filteri, kanta u Obrisane prijave,… |
| Prijave turnira na mobitelu u jednom tabu: Lista čekanja ispod prijavljenih, ?view=cekanje otvara Prijave na njoj, Ubaci uvrštava ekipu, kanta na listi čekanja nikoga ne pušta unutra (DECISIONS 150) | admin | `turniri/c3-prijave.spec.ts` › na mobitelu je Lista čekanja u Prijavama ispod prijavljenih, ?view=cekanje otvara Prijave na njoj, Ubaci uvrštava ekipu… |
| Novi turnir traži Okupljanje i Početak (okupljanje prije početka), poslužitelj odbija turnir bez njih | admin | `turniri/c3-dolazak.spec.ts` › Novi turnir traži Okupljanje i Početak, okupljanje prije početka,… |
| Novi turnir s formatom Švicarac + playoff: Ekipa u playoffu, Repasaž i cijena, partije po rundi, Cijeli turnir i Automatski sivi, Švicarac i natrag čuva playoff, premali Najveći broj ekipa odbijen, Trajanje turnira, Kako će teći sa šansom za playoff po kolu (DECISIONS 161); spremljen i promijenjen u Podacima (DECISIONS 158) | admin | `turniri/c3-format.racunalo.spec.ts` › Novi turnir sa Švicarac + playoff: playoff 8 s repasažom,… |
| Nakon Kola 1 format turnira je zaključan, ostali Podaci se spremaju (DECISIONS 158) | admin | `turniri/c3-format.racunalo.spec.ts` › nakon Kola 1 format ostaje: kartice formata su zaključane,… |
| Švicarac + playoff koji je počeo: veličina playoffa, repasaž i cijena zaključani, partije po rundi se spremaju (DECISIONS 158) | admin | `turniri/c3-format.racunalo.spec.ts` › Švicarac + playoff koji je počeo: veličina playoffa, repasaž i cijena… |
| Stranica turnira Švicarac + playoff: red formata i Repasaž s cijenom u O turniru, prijava ekipe; Švicarac kao dosad (DECISIONS 159) | igrač | `turniri/c3-format.spec.ts` › igrač na turniru Švicarac + playoff vidi format i cijenu repasaža te prijavljuje… |
| Švicarac + playoff nakon Kola 2 u Prijavama: ispale 4 zadnje po poretku, Kolo 2 je gotovo, plaćeni repasaž stavlja ekipu u skicu Kola 3, krivo uključen se isključuje (DECISIONS 168, 169) | admin | `turniri/c3-repasaz.racunalo.spec.ts` › Prijave nakon Kola 2: ispale su 4 zadnje po poretku,… |
| Objavi Kolo 3 s repasažem: prekidač platiše zaključan, kasna uplata igra od Kola 4 (DECISIONS 168, 169) | admin | `turniri/c3-repasaz.racunalo.spec.ts` › Objavi Kolo 3: platiše igraju u Repasažu i prekidač im se zaključa,… |
| Poredak Švicarac + playoff: Glavna s crvenom crtom Ispali nakon Kola 2, Repasaž, pravilo playoffa (DECISIONS 169) | admin | `turniri/c3-repasaz.racunalo.spec.ts` › Poredak nakon Kola 2: Glavna s crvenom crtom iznad 4 ispale,… |
| Kola Švicarac + playoff na mobitelu: ispada / ispalo po kolu, u Glavnoj ostaje 1, runde playoffa (DECISIONS 169) | admin | `turniri/c3-repasaz.spec.ts` › Mobitel · Kola: nakon Kola 2 ispalo 4,… |
| Repasaž na mobitelu: prekidač, filtar Ispali bez repasaža, samotna ekipa Repasaža dobiva slobodnu rundu u skici (DECISIONS 168, 169) | admin | `turniri/c3-repasaz.spec.ts` › Mobitel · Prijave: ekipa plati repasaž,… |
| Igrač u Glavnoj na Početnoj: Glavna, Repasaž i kola, crvena crta, platiša ispod nje, ispali bez repasaža nigdje; isto u Poretku i rezultatima (DECISIONS 170) | igrač | `turniri/c3-playoff.spec.ts` › Igrač u Glavnoj vidi crtu ispadanja,… |
| Ispala ekipa: Ispali iz Glavne s mjestom i cijenom, bez Odlazimo, Repasaž otvoren; organizator naplati, kartica kaže Kolo 3/4 · Repasaž (DECISIONS 170) | igrač | `turniri/c3-playoff.spec.ts` › Ispala ekipa vidi Ispali iz Glavne… |
| Stol 1/2 finala na Početnoj: 1/2 finala · do 2 pobjede, Nastavi igru, bez Odlazimo, Stol 1 · 2. partija, partije bez razlike (DECISIONS 170) | igrač | `turniri/c3-playoff.spec.ts` › Igrač za stolom 1: 1/2 finala do 2 pobjede,… |
| Nakon 1/2 finala: pobjednik Finale uskoro, poraženi Za 3. mjesto uskoro, ekipa izvan playoffa Kraj turnira · Niste u playoffu (DECISIONS 170) | igrač | `turniri/c3-playoff.spec.ts` › Pobjednik stola 2 čeka Finale,… |
| Poredak i rezultati turnira s playoffom: kola po imenu, crta U playoff idu prvih 4 (DECISIONS 170) | gost | `turniri/c3-playoff.spec.ts` › Poredak i rezultati: kola po imenu,… |
| Kolo preko cijelog ekrana s repasažem: stolovi u stupcima Glavna i Repasaž, poredak se sam izmjenjuje svakih 10 s, pilula (DECISIONS 171) | admin | `turniri/c3-ekran-playoff.racunalo.spec.ts` › stolovi u dva stupca, Glavna i Repasaž,… |
| Playoff preko cijelog ekrana: stablo s 1/2 finala uživo, Finale i za 3. mjesto s ekipom koja je prošla; Kolo 2 s crtom playoffa (DECISIONS 171) | admin | `turniri/c3-ekran-playoff.racunalo.spec.ts` › Playoff preko cijelog ekrana je stablo,… |
| Složi i objavi Kolo 1 | admin | `turniri/c3-nedolazak.spec.ts` › admin sa Složi Kolo 1 slaže Kolo 1 spremnog turnira, objavljuje ga i svaka ekipa… |
| Nedolazak za stol 4 / 6 (1001 : 700, zabrana) | igrač | `turniri/c3-nedolazak.spec.ts` › Nedolazak za stol: bez pitanja prije 4 minute, pitanje u… |
| Nedolazak za stol 10 (preskok) | sustav, igrač | `turniri/c3-nedolazak.spec.ts` › stol bez igre i bez odgovora preskače se u 10. minuti, ne prije: obje ekipe ispadaju… |
| Stranica turnira nakon Ne, nisu došli (#85) | igrač | `turniri/c3-nedolazak.spec.ts` › nakon Ne, nisu došli na stranici turnira stranica pokazuje Pobjeda… |
| Javi organizatoru nakon Ne, nisu došli (#60) | igrač | `turniri/c3-nedolazak.spec.ts` › Nedolazak za stol: bez pitanja prije 4 minute, pitanje u… |
| Bez Javi organizatoru: turnir bez telefona organizatora (#60) | igrač | `turniri/c3-nedolazak.spec.ts` › turnir bez organizatorova mobitela ne pokazuje Javi organizatoru… |
| Bez Javi organizatoru: ekipa koju su prvi prijavili da nije došla (#60) | igrač | `turniri/c3-nedolazak.spec.ts` › ekipa koja je prva proglašena odsutnom pa… |
| Vrati stol | admin | `turniri/c3-popravci.spec.ts` › Vrati stol vraća stol s nedolaskom u igru: 1001 : 700… |
| Uredi ishod | admin | `turniri/c3-popravci.spec.ts` › Uredi ishod daje preskočeni stol jednoj ekipi: 1001 : 700, ta… |
| Kolo 2 (švicarski), poredak i kraj turnira: Vaš turnir s mjestom, kartice (Statistika uskoro), Moje partije (DECISIONS 176) | admin, igrač | `turniri/c3-kolo2.spec.ts` › Kolo 2 spaja susjede na poretku, slobodna runda ide najnižoj… |
| Otvorena stranica turnira dobije stol novog kola bez ponovnog učitavanja (#85) | igrač | `turniri/c3-kolo2.spec.ts` › dok je stranica turnira otvorena, igračev stol upravo objavljenog kola dođe na sljedećem osvježavanju, bez… |
| Povratak u aplikaciju odmah pokaže stol novog kola (#85) | igrač | `turniri/c3-kolo2.spec.ts` › igrač koji se vrati u aplikaciju odmah vidi stol kola objavljenog u međuvremenu |
| Turniri: stol novog kola na osvježavanju od 30 s (#85) | igrač | `turniri/c3-kolo2.spec.ts` › Turniri ponovno čitaju igračev stol s turnirima svakih 30 s, pa kolo objavljeno u… |
| Poredak i rezultati: Započni igru na stolu novog kola (#85) | igrač | `turniri/c3-kolo2.spec.ts` › Poredak i rezultati ponovno čitaju igračev stol s rezultatima svakih 30 s, pa vlastiti stol novog… |
| Gost na Turnirima ne traži stol (#85) | gost | `turniri/c3-kolo2.spec.ts` › gost na Turnirima nikad ne traži stol za igru, ni na osvježavanju od… |
| Završen turnir kao gost: Pobjednik, bez Moje partije | gost | `turniri/c3-kolo2.spec.ts` › završeni turnir (tournaments.finished) kako ga vidi gost: Pobjednik, Konačni poredak svih… |

## Turniri

| Tok | Uloga | Test |
| --- | --- | --- |
| Obriši igru vraća večerašnji zadnji meč u igru s preostalim vremenom; poredak i rejting ga ne broje do zatvaranja | admin, igrač | `liga/c5-vraca-u-igru.spec.ts` › Obriši igru na odlučujućoj igri večerašnjeg zadnjeg meča vraća ga u igru s vremenom koje je imao,… |
| Ispravi korak po korak na Meču 1 nakon Završi meč, prazni Meč 2 nestaje | admin, igrač | `liga/c5-vraca-u-igru.spec.ts` › Ispravi korak po korak na Meču 1 odmah nakon Završi meč vraća Meč… |
| Meč se ne može vratiti: upozorenje kaže zašto (5 razloga), Odustani ne mijenja ništa | admin | `liga/c5-upozorenje.spec.ts` › …: upozorenje kaže "<razlog>"… |
| Obriši svejedno: meč bez pobjednika, ligaški stol bez Otključaj partiju (DECISIONS #84) | admin | `liga/c5-upozorenje.spec.ts` › Obriši svejedno ostavlja Meč 1 bez pobjednika: stol broji samo… |
| Dopiši odigranu igru meču bez pobjednika (računalo) | admin | `liga/c5-dopisi-igru.racunalo.spec.ts` › admin dopisuje odigranu igru Meču 1 ostalom bez pobjednika: Meč… |
| Otključaj partiju na turnirskom stolu kad se meč ne može vratiti | admin | `liga/c5-otkljucaj.spec.ts` › stol Kola 1 kad je Kolo 2 objavljeno: upozorenje kaže… |

## Liga: adminov ispravak odigranog stola

| Tok | Uloga | Test |
| --- | --- | --- |
| Sat partije na semaforu (Do kraja partije, Još m:ss jednom po meču) | igrač | `liga/c4-sat.spec.ts` › sat na semaforu pokazuje preostalo vrijeme iz baze, a Još m:ss do kraja partije pojavi… |
| Vrijeme isteklo s otvorenom pločom: meč zatvoren s upisanim rezultatom, Meč 2, Kraj kola | igrač | `liga/c4-istek.spec.ts` › vrijeme istekne dok je ploča otvorena: meč se zatvara s… |
| Igra spremljena nakon isteka se ne broji (Meč je već završen, Na meč, e721909) | igrač | `liga/c4-istek.spec.ts` › igra spremljena nakon isteka vremena se ne broji: Spremi kaže Meč je… (e721909) |
| Ispravak igre spremljen nakon isteka se ne broji (Meč je već završen, Na meč, #45) | igrač | `liga/c4-istek.spec.ts` › ni ispravak spremljen nakon isteka vremena se ne broji: Spremi kaže Meč je… (#45) |
| /api/cron/tick zatvara istekli meč bez otvorene ploče | sustav | `liga/c4-istek.spec.ts` › kad nitko nije na semaforu, /api/cron/tick zatvara meč kojem je isteklo vrijeme i ostavlja… |
| Izjednačen rezultat nakon isteka: još jedna igra završava meč | igrač | `liga/c4-istek.spec.ts` › neriješen rezultat kad istekne vrijeme igra još jednu igru, i ta igra završava meč |

## Liga: Vrijeme partije

| Tok | Uloga | Test |
| --- | --- | --- |
| Novo kolo → Sve ekipe (Potvrdi dolazak, Otišli, Vrati ekipu; Ne igra s Dolaskom i gumbom, Vrati ekipu odmah ondje; slobodna runda kod neparnog broja) → Kreiraj → Skica kola → Odobri sva → Objavi → Dnevni poredak (DECISIONS 146, 149, 152) | admin | `liga/c1-novo-kolo.spec.ts` › admin s Novo kolo slaže večerašnje kolo, odobrava ga i… |
| Skica kola na večeri s Potvrdom dolaska: ekipa iz odobrene Skice stisne Odlazimo → Objavi odbijen, crveno upozorenje s imenom ekipe, Objavi ugašen → ekipa opet tu (Tu smo · Želimo uskočiti) → Objavi (DECISIONS 121) | admin | `liga/c1-skica-nije-tu.spec.ts` › ekipa iz odobrene Skice koja stisne Odlazimo: Objavi je odbijen… |
| Datumi · Makni večer: večer za koju su ekipe rekle Tu smo prvo pita Maknuti večer? s brojem ekipa, Odustani je čuva, potvrda je miče; prazna večer odlazi odmah (#113) | admin | `liga/c1-makni-vecer.spec.ts` › Makni večer na večeri za koju su ekipe rekle Tu smo prvo pita…; `liga/c1-makni-vecer.racunalo.spec.ts` › Ukloni večer na računalu pita za večer s potvrđenim dolascima… (#113) |
| Ekipa s jednim aktivnim igračem: oznaka u Ekipe i Novo kolo, upozorenje na Tko igra (#41) | admin | `liga/c1-jedan-igrac.spec.ts` › ekipa s jednim aktivnim igračem označena je u Ekipama i Novom kolu, a Tko igra…; › Tko igra nema upozorenja kad obje ekipe imaju po dva igrača; `liga/c1-jedan-igrac.racunalo.spec.ts` › Ekipe na računalu označavaju ekipu s jednim aktivnim igračem |
| Zabrana ili Neaktivna uz ime ekipe na adminovim popisima ekipa (Ekipe lige, Novo kolo uz dolazak, Prijave turnira i njen filtar Lista čekanja); kad vrijedi oboje, Zabrana (DECISIONS 145) | admin | `liga/c1-oznake-ekipa.racunalo.spec.ts` › Zabrana i Neaktivna stoje uz ime ekipe u Ekipama lige, Novom kolu i prijavama turnira; `liga/c1-oznake-ekipa.spec.ts` › na mobitelu zabranjena ekipa u Novom kolu ne igra: crvena je u Ne igra, a Potvrdi dolazak se ne može stisnuti (DECISIONS 149, 152) |
| Novo kolo na računalu: Potvrdi dolazak → Otišli → Vrati ekipu, filtri i brojke, kolo samo od ekipa koje su tu; server odbija ekipu koja nije tu; (i) uz Dolazak i Akciju na hover (DECISIONS 146, 155) | admin | `liga/c1-dolazak-novo-kolo.racunalo.spec.ts` › Potvrdi dolazak, Otišli i Vrati ekipu odlučuju koje ekipe igraju novo kolo, a (i) uz Dolazak i Akciju na hover kaže što znače |
| Večer samo za odabrane ekipe na mobitelu: Datumi → Tko igra ovu večer → Samo odabrane; igrač ekipe izvan popisa večer vidi zatvorenu u Natjecanjima; Novo kolo: bilješka 2 od 3, "Nisu na popisu večeri: 1 ekipa", Tko igra večeras → Dodaj na popis, Potvrdi dolazak, Makni (dolazak ostaje), Dodaj (DECISIONS 147, 149) | admin, igrač | `liga/c1-ekipe-veceri.spec.ts` › Samo odabrane: ekipa izvan popisa večer vidi zatvorenu, a kad je admin doda u Novom kolu igra je |
| Večer samo za odabrane ekipe na računalu: Datumi → Samo odabrane, Novo kolo → stupac Popis večeri s (i) na hover, filtar Izvan popisa, Dodaj i Makni (dolazak maknute ekipe ne broji se) (DECISIONS 147, 155) | admin | `liga/c1-ekipe-veceri.racunalo.spec.ts` › Popis večeri: Samo odabrane u Datumima, pa Dodaj i Makni u Novom kolu |
| Novo kolo prije okupljanja: na dan kad liga ne igra pokazuje sljedeću večer s njezinim popisom i napomenom "Okupljanje … u 18:30", Potvrdi dolazak je onemogućen, Dodaj na popis radi, Kreiraj kolo otvara prozor s Odustani i Otvori Datume, server odbija Potvrdi dolazak i Kreiraj kolo; otvorena stranica pusti dolazak kad večer počne; na mobitelu isto, a kartica Novo kolo kaže kad je okupljanje (DECISIONS 153, 154) | admin | `liga/c1-novo-kolo-okupljanje.racunalo.spec.ts` › Novo kolo prije okupljanja: dolazak onemogućen, popis se uređuje, Kreiraj kolo otvara prozor; › Novo kolo koje čeka okupljanje samo pusti dolazak kad večer počne, bez osvježavanja; `liga/c1-novo-kolo-okupljanje.spec.ts` › Novo kolo na mobitelu prije okupljanja: dolazak čeka, popis se uređuje, Kreiraj kaže kad |
| Dugo ime ekipe na mobitelu: manja slova, pa dva sitna retka (riječ duža od retka se lomi), kratko ime ostaje 16 px; stolovi kola, Tablica okupljanja, Pregled stola, Ukupni poredak (DECISIONS 135) | igrač | `liga/imena-ekipa.spec.ts` › dugo ime ekipe na mobitelu: manja slova, pa dva sitna retka… |
| Tko igra i upis igre (zvao → zvanja → igra → Spremi), pad i Štiglja | igrač | `liga/c1-stol.spec.ts` › Tko igra pokreće stol, a igre upisane na semaforu nabrojane su sa zbrojevima |
| Ispravak spremljene igre na mobitelu (1bb39ea) | igrač | `liga/c1-stol.spec.ts` › spremljena igra ispravljena na mobitelu ostaje jedna igra, s novim bodovima u popisu,… (1bb39ea) |
| Završi meč (drugi dodir, #74), Meč 2, Kraj kola (na mobitelu završava s Gotovo), Dnevni/Ukupni poredak, rejting | igrač | `liga/c1-stol.spec.ts` › Završi meč dodirnut dvaput otvara Meč 2 bez nove igre (#74); Meč 2… |
| Ispravak igre na tables.correction | igrač | `liga/c1-ispravak.spec.ts` › igrač ispravlja igru 2 kroz njena tri koraka: popis, rezultat i… |
| Ispravi korak po korak na adminovom scorepadu | admin | `liga/c1-ispravak.spec.ts` › admin ispravlja igru 2 na semaforu na mobitelu s Ispravi korak… |
| Korak scorepada (samo upit, &korak=) bez zastoja prijelaza (#82) | admin | `liga/c1-ispravak.spec.ts` › admin: korak Ispravi korak po korak dolazi odmah, ne čeka 1,5 s prijelaza (#82) |
| Adminov scorepad na mobitelu pokazuje zadnju igru (na vrhu popisa) pri otvaranju i nakon Ručno / Upiši igru, a ispravljenu nakon ispravka (#102) | admin | `liga/c1-semafor-zadnja-igra.spec.ts` › admin na semaforu vidi najnoviju igru na vrhu popisa kad otvori stol i kad upiše igru, a… (#102) |
| Dvostruki dodir na Dalje i Nema zvanja na sporoj vezi broji jedan korak: Spremi vraća na ploču istog stola (#131) | admin | `liga/c1-semafor-dvostruki-dodir.spec.ts` › admin dvaput dodirne Dalje i Nema zvanja na sporoj vezi, a Spremi ga vrati na… (#131) |
| Ručni unos: prazno polje vrijedi 0 (kao njegov placeholder "0"), pa 1100 jednoj ekipi odmah sprema 1100 : 0 (#132) | admin | `liga/c1-rucno-prazno-polje.spec.ts` › admin u Ručnom unosu upiše 1100 jednoj ekipi, a prazno polje druge ekipe vrijedi 0… (#132) |
| Semafor igrača nakon Spremi pokazuje upravo upisanu igru na vrhu popisa i kad ih je više nego stane u popis (#107) | igrač | `liga/c1-igrac-zadnja-igra.spec.ts` › igrač nakon Spremi vidi upravo upisanu igru na vrhu popisa i kad meč ima više igara… (#107) |
| Dva telefona upišu istu igru: "Je li ovo nova igra?", Odustani je ostavi jednom (#57) | igrač | `liga/c2-dva-telefona.spec.ts` › ista igra s oba mobitela: drugi dobiva pitanje… (#57) |
| Oba telefona stisnu Spremi u istom trenutku: jedna igra, jedno pitanje | igrač | `liga/c2-dva-telefona.spec.ts` › oba mobitela dodirnu Spremi u istom trenutku: igra se sprema… (#57) |
| Zatvori (✕) na pitanju odbaci kopiju kao Odustani | igrač | `liga/c2-dva-telefona.spec.ts` › zatvaranje pitanja s ✕ odbacuje kopiju kao Odustani (#57) |
| Upiši i ovu: ista igra namjerno dvaput (DECISIONS #91) | igrač | `liga/c2-dva-telefona.spec.ts` › Upiši i ovu namjerno ponovno sprema istu igru: dvije iste igre zaredom… (#57) |
| Ispravak na jednom telefonu dok drugi upisuje novu igru (oba redoslijeda) | igrač | `liga/c2-dva-telefona.spec.ts` › ispravak spremljen na jednom mobitelu dok drugi upisuje novu…; › nova igra spremljena na jednom mobitelu dok drugi ispravlja igru:… |

## Liga: Vrijeme partije

## Turniri: organizator
| Tok | Uloga | Test |
| --- | --- | --- |
| Prijava i odjava ekipe na turnir | igrač | `turniri/c3-prijave.spec.ts` › igrač prijavljuje svoju ekipu na otvoreni turnir i ponovno je odjavljuje |
| Lista čekanja i ulazak prve ekipe nakon odjave | igrač | `turniri/c3-prijave.spec.ts` › pun turnir stavlja prijavu na listu čekanja redom, a ekipa koja se odjavi pušta prvu… |
| Prijave zatvorene i otkazan turnir odbijaju ekipu | igrač | `turniri/c3-prijave.spec.ts` › zatvorene prijave i otkazan turnir odbijaju ekipu, svaki svojim tekstom |
| Sakrij broj prijava (gost, igrač, organizator, admin; DECISIONS #93) | sve | `turniri/c3-prijave.spec.ts` › Sakrij broj prijava: tko vodi turnir vidi koliko se ekipa…; › Sakrij broj prijava na organizatorovu turniru: on… |
| Tu smo, adminov dolazak, zatvaranje dolaska | igrač, admin | `turniri/c3-dolazak.spec.ts` › Tu smo, adminov zaslon dolazaka i vrijeme početka: nepotvrđena ekipa je neaktivna,… |
| Prijave turnira na računalu kao jedna tablica: filteri i pretraga, kanta u Obrisane prijave (prva s liste čekanja ulazi), + s liste čekanja, Vrati prijavu, Otišli i Vrati ekipu prije Kola 1 (DECISIONS 148) | admin | `turniri/c3-prijave-tablica.racunalo.spec.ts` › Prijave kao jedna tablica: filteri, kanta u Obrisane prijave,… |
| Prijave turnira na mobitelu u jednom tabu: Lista čekanja ispod prijavljenih, ?view=cekanje otvara Prijave na njoj, Ubaci uvrštava ekipu, kanta na listi čekanja nikoga ne pušta unutra (DECISIONS 150) | admin | `turniri/c3-prijave.spec.ts` › na mobitelu je Lista čekanja u Prijavama ispod prijavljenih, ?view=cekanje otvara Prijave na njoj, Ubaci uvrštava ekipu… |
| Novi turnir traži Okupljanje i Početak (okupljanje prije početka), poslužitelj odbija turnir bez njih | admin | `turniri/c3-dolazak.spec.ts` › Novi turnir traži Okupljanje i Početak, okupljanje prije početka,… |
| Novi turnir s formatom Švicarac + playoff: Ekipa u playoffu, Repasaž i cijena, partije po rundi, Cijeli turnir i Automatski sivi, Švicarac i natrag čuva playoff, premali Najveći broj ekipa odbijen, Trajanje turnira, Kako će teći sa šansom za playoff po kolu (DECISIONS 161); spremljen i promijenjen u Podacima (DECISIONS 158) | admin | `turniri/c3-format.racunalo.spec.ts` › Novi turnir sa Švicarac + playoff: playoff 8 s repasažom,… |
| Nakon Kola 1 format turnira je zaključan, ostali Podaci se spremaju (DECISIONS 158) | admin | `turniri/c3-format.racunalo.spec.ts` › nakon Kola 1 format ostaje: kartice formata su zaključane,… |
| Švicarac + playoff koji je počeo: veličina playoffa, repasaž i cijena zaključani, partije po rundi se spremaju (DECISIONS 158) | admin | `turniri/c3-format.racunalo.spec.ts` › Švicarac + playoff koji je počeo: veličina playoffa, repasaž i cijena… |
| Stranica turnira Švicarac + playoff: red formata i Repasaž s cijenom u O turniru, prijava ekipe; Švicarac kao dosad (DECISIONS 159) | igrač | `turniri/c3-format.spec.ts` › igrač na turniru Švicarac + playoff vidi format i cijenu repasaža te prijavljuje… |
| Švicarac + playoff nakon Kola 2 u Prijavama: ispale 4 zadnje po poretku, Kolo 2 je gotovo, plaćeni repasaž stavlja ekipu u skicu Kola 3, krivo uključen se isključuje (DECISIONS 168, 169) | admin | `turniri/c3-repasaz.racunalo.spec.ts` › Prijave nakon Kola 2: ispale su 4 zadnje po poretku,… |
| Objavi Kolo 3 s repasažem: prekidač platiše zaključan, kasna uplata igra od Kola 4 (DECISIONS 168, 169) | admin | `turniri/c3-repasaz.racunalo.spec.ts` › Objavi Kolo 3: platiše igraju u Repasažu i prekidač im se zaključa,… |
| Poredak Švicarac + playoff: Glavna s crvenom crtom Ispali nakon Kola 2, Repasaž, pravilo playoffa (DECISIONS 169) | admin | `turniri/c3-repasaz.racunalo.spec.ts` › Poredak nakon Kola 2: Glavna s crvenom crtom iznad 4 ispale,… |
| Kola Švicarac + playoff na mobitelu: ispada / ispalo po kolu, u Glavnoj ostaje 1, runde playoffa (DECISIONS 169) | admin | `turniri/c3-repasaz.spec.ts` › Mobitel · Kola: nakon Kola 2 ispalo 4,… |
| Repasaž na mobitelu: prekidač, filtar Ispali bez repasaža, samotna ekipa Repasaža dobiva slobodnu rundu u skici (DECISIONS 168, 169) | admin | `turniri/c3-repasaz.spec.ts` › Mobitel · Prijave: ekipa plati repasaž,… |
| Igrač u Glavnoj na Početnoj: Glavna, Repasaž i kola, crvena crta, platiša ispod nje, ispali bez repasaža nigdje; isto u Poretku i rezultatima (DECISIONS 170) | igrač | `turniri/c3-playoff.spec.ts` › Igrač u Glavnoj vidi crtu ispadanja,… |
| Ispala ekipa: Ispali iz Glavne s mjestom i cijenom, bez Odlazimo, Repasaž otvoren; organizator naplati, kartica kaže Kolo 3/4 · Repasaž (DECISIONS 170) | igrač | `turniri/c3-playoff.spec.ts` › Ispala ekipa vidi Ispali iz Glavne… |
| Stol 1/2 finala na Početnoj: 1/2 finala · do 2 pobjede, Nastavi igru, bez Odlazimo, Stol 1 · 2. partija, partije bez razlike (DECISIONS 170) | igrač | `turniri/c3-playoff.spec.ts` › Igrač za stolom 1: 1/2 finala do 2 pobjede,… |
| Nakon 1/2 finala: pobjednik Finale uskoro, poraženi Za 3. mjesto uskoro, ekipa izvan playoffa Kraj turnira · Niste u playoffu (DECISIONS 170) | igrač | `turniri/c3-playoff.spec.ts` › Pobjednik stola 2 čeka Finale,… |
| Poredak i rezultati turnira s playoffom: kola po imenu, crta U playoff idu prvih 4 (DECISIONS 170) | gost | `turniri/c3-playoff.spec.ts` › Poredak i rezultati: kola po imenu,… |
| Kolo preko cijelog ekrana s repasažem: stolovi u stupcima Glavna i Repasaž, poredak se sam izmjenjuje svakih 10 s, pilula (DECISIONS 171) | admin | `turniri/c3-ekran-playoff.racunalo.spec.ts` › stolovi u dva stupca, Glavna i Repasaž,… |
| Playoff preko cijelog ekrana: stablo s 1/2 finala uživo, Finale i za 3. mjesto s ekipom koja je prošla; Kolo 2 s crtom playoffa (DECISIONS 171) | admin | `turniri/c3-ekran-playoff.racunalo.spec.ts` › Playoff preko cijelog ekrana je stablo,… |
| Isto na računalu: Kola kažu da je Kolo 1 do dana turnira skica, Složi daje skicu od prijavljenih ekipa s napomenom o danu, Objavi kolo zaključan, stolovi ostaju skica (DECISIONS 175) | admin | `turniri/c3-turnir-sljedece-nedjelje.racunalo.spec.ts` › na računalu Kolo 1 turnira sljedeće nedjelje… |
| Složi i objavi Kolo 1 | admin | `turniri/c3-nedolazak.spec.ts` › admin sa Složi Kolo 1 slaže Kolo 1 spremnog turnira, objavljuje ga i svaka ekipa… |
| Nedolazak za stol 4 / 6 (1001 : 700, zabrana) | igrač | `turniri/c3-nedolazak.spec.ts` › Nedolazak za stol: bez pitanja prije 4 minute, pitanje u… |
| Nedolazak za stol 10 (preskok) | sustav, igrač | `turniri/c3-nedolazak.spec.ts` › stol bez igre i bez odgovora preskače se u 10. minuti, ne prije: obje ekipe ispadaju… |
| Stranica turnira nakon Ne, nisu došli (#85) | igrač | `turniri/c3-nedolazak.spec.ts` › nakon Ne, nisu došli na stranici turnira stranica pokazuje Pobjeda… |
| Javi organizatoru nakon Ne, nisu došli (#60) | igrač | `turniri/c3-nedolazak.spec.ts` › Nedolazak za stol: bez pitanja prije 4 minute, pitanje u… |
| Bez Javi organizatoru: turnir bez telefona organizatora (#60) | igrač | `turniri/c3-nedolazak.spec.ts` › turnir bez organizatorova mobitela ne pokazuje Javi organizatoru… |
| Bez Javi organizatoru: ekipa koju su prvi prijavili da nije došla (#60) | igrač | `turniri/c3-nedolazak.spec.ts` › ekipa koja je prva proglašena odsutnom pa… |
| Vrati stol | admin | `turniri/c3-popravci.spec.ts` › Vrati stol vraća stol s nedolaskom u igru: 1001 : 700… |
| Uredi ishod | admin | `turniri/c3-popravci.spec.ts` › Uredi ishod daje preskočeni stol jednoj ekipi: 1001 : 700, ta… |
| Kolo 2 (švicarski), poredak i kraj turnira: Vaš turnir s mjestom, kartice (Statistika uskoro), Moje partije (DECISIONS 176) | admin, igrač | `turniri/c3-kolo2.spec.ts` › Kolo 2 spaja susjede na poretku, slobodna runda ide najnižoj… |
| Otvorena stranica turnira dobije stol novog kola bez ponovnog učitavanja (#85) | igrač | `turniri/c3-kolo2.spec.ts` › dok je stranica turnira otvorena, igračev stol upravo objavljenog kola dođe na sljedećem osvježavanju, bez… |
| Povratak u aplikaciju odmah pokaže stol novog kola (#85) | igrač | `turniri/c3-kolo2.spec.ts` › igrač koji se vrati u aplikaciju odmah vidi stol kola objavljenog u međuvremenu |
| Turniri: stol novog kola na osvježavanju od 30 s (#85) | igrač | `turniri/c3-kolo2.spec.ts` › Turniri ponovno čitaju igračev stol s turnirima svakih 30 s, pa kolo objavljeno u… |
| Poredak i rezultati: Započni igru na stolu novog kola (#85) | igrač | `turniri/c3-kolo2.spec.ts` › Poredak i rezultati ponovno čitaju igračev stol s rezultatima svakih 30 s, pa vlastiti stol novog… |
| Gost na Turnirima ne traži stol (#85) | gost | `turniri/c3-kolo2.spec.ts` › gost na Turnirima nikad ne traži stol za igru, ni na osvježavanju od… |
| Završen turnir kao gost: Pobjednik, bez Moje partije | gost | `turniri/c3-kolo2.spec.ts` › završeni turnir (tournaments.finished) kako ga vidi gost: Pobjednik, Konačni poredak svih… |

## Turniri

| Tok | Uloga | Test |
| --- | --- | --- |
| Obriši igru vraća večerašnji zadnji meč u igru s preostalim vremenom; poredak i rejting ga ne broje do zatvaranja | admin, igrač | `liga/c5-vraca-u-igru.spec.ts` › Obriši igru na odlučujućoj igri večerašnjeg zadnjeg meča vraća ga u igru s vremenom koje je imao,… |
| Ispravi korak po korak na Meču 1 nakon Završi meč, prazni Meč 2 nestaje | admin, igrač | `liga/c5-vraca-u-igru.spec.ts` › Ispravi korak po korak na Meču 1 odmah nakon Završi meč vraća Meč… |
| Meč se ne može vratiti: upozorenje kaže zašto (5 razloga), Odustani ne mijenja ništa | admin | `liga/c5-upozorenje.spec.ts` › …: upozorenje kaže "<razlog>"… |
| Obriši svejedno: meč bez pobjednika, ligaški stol bez Otključaj partiju (DECISIONS #84) | admin | `liga/c5-upozorenje.spec.ts` › Obriši svejedno ostavlja Meč 1 bez pobjednika: stol broji samo… |
| Dopiši odigranu igru meču bez pobjednika (računalo) | admin | `liga/c5-dopisi-igru.racunalo.spec.ts` › admin dopisuje odigranu igru Meču 1 ostalom bez pobjednika: Meč… |
| Otključaj partiju na turnirskom stolu kad se meč ne može vratiti | admin | `liga/c5-otkljucaj.spec.ts` › stol Kola 1 kad je Kolo 2 objavljeno: upozorenje kaže… |

## Liga: adminov ispravak odigranog stola

| Tok | Uloga | Test |
| --- | --- | --- |
| Sat partije na semaforu (Do kraja partije, Još m:ss jednom po meču) | igrač | `liga/c4-sat.spec.ts` › sat na semaforu pokazuje preostalo vrijeme iz baze, a Još m:ss do kraja partije pojavi… |
| Vrijeme isteklo s otvorenom pločom: meč zatvoren s upisanim rezultatom, Meč 2, Kraj kola | igrač | `liga/c4-istek.spec.ts` › vrijeme istekne dok je ploča otvorena: meč se zatvara s… |
| Igra spremljena nakon isteka se ne broji (Meč je već završen, Na meč, e721909) | igrač | `liga/c4-istek.spec.ts` › igra spremljena nakon isteka vremena se ne broji: Spremi kaže Meč je… (e721909) |
| Ispravak igre spremljen nakon isteka se ne broji (Meč je već završen, Na meč, #45) | igrač | `liga/c4-istek.spec.ts` › ni ispravak spremljen nakon isteka vremena se ne broji: Spremi kaže Meč je… (#45) |
| /api/cron/tick zatvara istekli meč bez otvorene ploče | sustav | `liga/c4-istek.spec.ts` › kad nitko nije na semaforu, /api/cron/tick zatvara meč kojem je isteklo vrijeme i ostavlja… |
| Izjednačen rezultat nakon isteka: još jedna igra završava meč | igrač | `liga/c4-istek.spec.ts` › neriješen rezultat kad istekne vrijeme igra još jednu igru, i ta igra završava meč |

## Burza

| Tok | Uloga | Test |
| --- | --- | --- |
| Početna i traka organizatora na mobitelu (52ef6b3) | organizator | `turniri/c7-svoj-turnir.spec.ts` › Početna otvara organizatorov mobitel na njegovim Turnirima, ispod trake samo s… |
| Novi turnir | organizator | `turniri/c7-svoj-turnir.spec.ts` › organizator s Novi turnir radi turnir, i turnir je njegov |
| Nagrade: jedno polje po mjestu, svaka nagrada u svoj red (Enter), kartica Nagrade jedna ispod druge (DECISIONS 163, 164) | organizator | `turniri/c7-svoj-turnir.spec.ts` › organizator upisuje nagrade u jedno polje, svaku u svoj red, i kartica Nagrade… |
| Podaci · Spremi promjene (svoj turnir) | organizator | `turniri/c7-svoj-turnir.spec.ts` › organizator mijenja svoj turnir u Podacima, a Spremi promjene… |
| Podaci bez Pušačkih stolova; Spremi promjene ne dira stolove sa Skice kola (DECISIONS 127) | organizator | `turniri/c7-svoj-turnir.spec.ts` › Podaci više nemaju Pušačke stolove, a Spremi promjene ne dira… |
| Prijave otvorene / zatvorene, Dodaj ekipu | organizator | `turniri/c7-svoj-turnir.spec.ts` › organizator zatvara i ponovno otvara prijave i dodaje ekipu s Dodaj ekipu |
| Obriši prijavu (svoj turnir), ekipa u Obrisanim prijavama (#84, DECISIONS 148) | organizator | `turniri/c7-svoj-turnir.spec.ts` › Obriši prijavu skida ekipu s organizatorova turnira u Obrisane prijave |
| Otkaži i Vrati turnir samo admin (organizator ih nema, poslužitelj ih odbija) | organizator | `turniri/c7-svoj-turnir.spec.ts` › organizator ne može ni otkazati svoj turnir ni vratiti ga: poslužitelj odbija oboje,…; `turniri/c7-tudi-turnir.spec.ts` › na adminovu turniru (prijave otvorene / igra se) organizatorov Otkaži turnir / Vrati turnir odbija se… |
| Admin otkaže turnir (Otkaži turnir) i vrati ga (Vrati turnir), prijave opet otvorene, ekipe iste | admin | `turniri/c7-svoj-turnir.spec.ts` › admin otkazuje organizatorov turnir s Otkaži turnir i vraća ga s… |
| Na računalu organizator nema Otkaži, Obriši ni Vrati turnir, admin ih ima | organizator, admin | `turniri/c7-svoj-turnir.racunalo.spec.ts` › Podaci na računalu organizatoru ne daju ni Otkaži ni Obriši…; › turnir koji je admin otkazao organizatoru na računalu ne pokazuje… |
| Obriši turnir samo admin | organizator | `turniri/c7-svoj-turnir.spec.ts` › poslužitelj odbija organizatorov Obriši turnir na njegovu turniru: turnir…; › Podaci organizatoru ne daju ni Otkaži turnir ni Obriši turnir, što smije… |
| Dodaj kolo / Obriši kolo na završenom turniru | organizator | `turniri/c7-svoj-turnir.spec.ts` › na svom završenom turniru organizator s Dodaj kolo dodaje kolo i… |
| Potvrda dolaska: Potvrdi dolazak, Otišli (Otišla, ne Nije potvrdila) i Vrati ekipu, bez prekidača Aktivna | organizator | `turniri/c7-dan-turnira.spec.ts` › na dan turnira organizator s Potvrdi dolazak označava ekipe koje su došle, a Otišli… |
| Složi Kolo 1 prije Početka s otvorenim prijavama: samo potvrđene ekipe, kasna potvrda čini Skicu zastarjelom → Objavi (ekipa koja je otišla ne igra, Otišla · Vrati ekipu) | organizator | `turniri/c7-dan-turnira.spec.ts` › prije Početka, dok su prijave još otvorene, Složi Kolo 1 izvlači samo ekipe koje su potvrdile dolazak, kasna… |
| Skica kola · Pušački stolovi (prekidač i stolovi kao u ligi): ekipa s najviše pušača za pušačkim stolom, parovi ostaju, oznaka u Skici i Kolu 1 (DECISIONS 127) | organizator | `turniri/c7-dan-turnira.spec.ts` › na Skici kola organizator uključi Pušačke stolove i ostavi samo Stol 2… |
| Skica kola · Pušački stolovi na računalu: Stol 1 isključen pa odmah Objavi kolo, Kolo 1 se objavi sa Stolom 2 kao pušačkim (DECISIONS 127) | organizator | `turniri/c7-svoj-turnir.racunalo.spec.ts` › na računalu Skica kola ima Pušačke stolove… |
| Otišli nakon Kola 1 (Otišla, isključena) / Vrati ekipu | organizator | `turniri/c7-dan-turnira.spec.ts` › kad je njegov turnir počeo, organizator s Otišli vadi ekipu iz ostalih kola,… |
| Uredi ishod preskočenog stola | organizator | `turniri/c7-dan-turnira.spec.ts` › stol preskočen u 10. minuti dobiva organizatorov Uredi ishod: pobjeda jedne ekipe, druga… |
| Vrati stol | organizator | `turniri/c7-dan-turnira.spec.ts` › Vrati stol vraća organizatorov preskočeni stol u igru, s obje ekipe unutra… |
| Kolo preko cijelog ekrana (ekran u klubu, i TV od 960 px) | organizator | `turniri/c7-kolo-ekran.racunalo.spec.ts` › Kolo preko cijelog ekrana ostaje otvoreno i puni zaslon kad se stranica suzi na 960 px televizora, kao preko cijelog zaslona… |
| Kolo preko cijelog ekrana prati turnir: sljedeće kolo čim je objavljeno | organizator | `turniri/c7-kolo-ekran.racunalo.spec.ts` › Kolo preko cijelog ekrana samo prelazi na Kolo 2 kad je objavljeno, a zatvoreno ostavlja karticu Kola… |
| Objava novog kola prebacuje odabrani tab Kola na to kolo, i s Poretka (skica ne) | organizator | `turniri/c7-kolo-ekran.racunalo.spec.ts` › objavljeno kolo prebacuje karticu Kola otvorenu na drugom kolu na sebe, i s Poretka, a njegova skica ne |
| Strelice u Kolu preko cijelog ekrana (kroz objavljena kola; nova objava i dalje preuzima ekran) | organizator | `turniri/c7-kolo-ekran.racunalo.spec.ts` › strelice Kola preko cijelog ekrana idu kroz objavljena kola, a sljedeće objavljeno kolo i… |
| Semafor svog stola (Tko igra, Upiši igru) | organizator | `turniri/c7-dan-turnira.spec.ts` › organizator otvara stol svog Kola 1, potvrđuje Tko igra i upisuje…; › rute semafora primaju organizatorove igre za stolom njegova turnira:… |
| Tuđi turnir skriven na ekranu | organizator | `turniri/c7-tudi-turnir.spec.ts` › adminov turnir (prijave otvorene / igra se) nije u organizatorovim Turnirima…; › stol adminova turnira koji se igra ne pokazuje organizatoru semafor, a Tko igra ga…; › stol adminova turnira koji se igra kaže organizatoru… (bug #86) |
| Tuđi turnir: 403 na svakoj ruti | organizator | `turniri/c7-tudi-turnir.spec.ts` › na adminovu turniru (prijave otvorene / igra se) organizatorov … odbija se s 403 i ništa ne mijenja |
| Adminove stranice na mobitelu (liga, Sponzori, igrač) | organizator | `turniri/c7-admin-stranice.spec.ts` › na mobitelu upravljanje ligom i Nova liga ostaju…; › stranica igrača organizatoru ne pokazuje ni jednu adminovu kontrolu ni igračeve privatne podatke; › stranica igrača pokazuje organizatoru igračev broj… |
| Liga i igrači: 403 | organizator | `turniri/c7-admin-stranice.spec.ts` › organizatorov … odbija se s 403 i ništa ne mijenja |
| Izbornik i adminove stranice na računalu | organizator | `turniri/c7-admin-stranice.racunalo.spec.ts` › organizatorov izbornik na računalu od adminovih stavki ima…; › Upravljanje ligom / Nova liga otvoreni adresom šalju organizatora na Početnu… |
| Prijelaz stranice koji preglednik preskoči (prozor promijeni veličinu dok Sponzori šalju na Početnu): stranica se promijeni, bez greške | organizator | `turniri/c7-admin-stranice.racunalo.spec.ts` › kad se prozor promijeni dok Sponzori šalju organizatora na Početnu… |

## Turniri: organizator

| Tok | Uloga | Test |
| --- | --- | --- |
| Prijava i odjava ekipe na turnir | igrač | `turniri/c3-prijave.spec.ts` › igrač prijavljuje svoju ekipu na otvoreni turnir i ponovno je odjavljuje |
| Lista čekanja i ulazak prve ekipe nakon odjave | igrač | `turniri/c3-prijave.spec.ts` › pun turnir stavlja prijavu na listu čekanja redom, a ekipa koja se odjavi pušta prvu… |
| Prijave zatvorene i otkazan turnir odbijaju ekipu | igrač | `turniri/c3-prijave.spec.ts` › zatvorene prijave i otkazan turnir odbijaju ekipu, svaki svojim tekstom |
| Sakrij broj prijava (gost, igrač, organizator, admin; DECISIONS #93) | sve | `turniri/c3-prijave.spec.ts` › Sakrij broj prijava: tko vodi turnir vidi koliko se ekipa…; › Sakrij broj prijava na organizatorovu turniru: on… |
| Tu smo, adminov dolazak, zatvaranje dolaska | igrač, admin | `turniri/c3-dolazak.spec.ts` › Tu smo, adminov zaslon dolazaka i vrijeme početka: nepotvrđena ekipa je neaktivna,… |
| Prijave turnira na računalu kao jedna tablica: filteri i pretraga, kanta u Obrisane prijave (prva s liste čekanja ulazi), + s liste čekanja, Vrati prijavu, Otišli i Vrati ekipu prije Kola 1 (DECISIONS 148) | admin | `turniri/c3-prijave-tablica.racunalo.spec.ts` › Prijave kao jedna tablica: filteri, kanta u Obrisane prijave,… |
| Prijave turnira na mobitelu u jednom tabu: Lista čekanja ispod prijavljenih, ?view=cekanje otvara Prijave na njoj, Ubaci uvrštava ekipu, kanta na listi čekanja nikoga ne pušta unutra (DECISIONS 150) | admin | `turniri/c3-prijave.spec.ts` › na mobitelu je Lista čekanja u Prijavama ispod prijavljenih, ?view=cekanje otvara Prijave na njoj, Ubaci uvrštava ekipu… |
| Novi turnir traži Okupljanje i Početak (okupljanje prije početka), poslužitelj odbija turnir bez njih | admin | `turniri/c3-dolazak.spec.ts` › Novi turnir traži Okupljanje i Početak, okupljanje prije početka,… |
| Novi turnir s formatom Švicarac + playoff: Ekipa u playoffu, Repasaž i cijena, partije po rundi, Cijeli turnir i Automatski sivi, Švicarac i natrag čuva playoff, premali Najveći broj ekipa odbijen, Trajanje turnira, Kako će teći sa šansom za playoff po kolu (DECISIONS 161); spremljen i promijenjen u Podacima (DECISIONS 158) | admin | `turniri/c3-format.racunalo.spec.ts` › Novi turnir sa Švicarac + playoff: playoff 8 s repasažom,… |
| Nakon Kola 1 format turnira je zaključan, ostali Podaci se spremaju (DECISIONS 158) | admin | `turniri/c3-format.racunalo.spec.ts` › nakon Kola 1 format ostaje: kartice formata su zaključane,… |
| Švicarac + playoff koji je počeo: veličina playoffa, repasaž i cijena zaključani, partije po rundi se spremaju (DECISIONS 158) | admin | `turniri/c3-format.racunalo.spec.ts` › Švicarac + playoff koji je počeo: veličina playoffa, repasaž i cijena… |
| Stranica turnira Švicarac + playoff: red formata i Repasaž s cijenom u O turniru, prijava ekipe; Švicarac kao dosad (DECISIONS 159) | igrač | `turniri/c3-format.spec.ts` › igrač na turniru Švicarac + playoff vidi format i cijenu repasaža te prijavljuje… |
| Složi i objavi Kolo 1 | admin | `turniri/c3-nedolazak.spec.ts` › admin sa Složi Kolo 1 slaže Kolo 1 spremnog turnira, objavljuje ga i svaka ekipa… |
| Nedolazak za stol 4 / 6 (1001 : 700, zabrana) | igrač | `turniri/c3-nedolazak.spec.ts` › Nedolazak za stol: bez pitanja prije 4 minute, pitanje u… |
| Nedolazak za stol 10 (preskok) | sustav, igrač | `turniri/c3-nedolazak.spec.ts` › stol bez igre i bez odgovora preskače se u 10. minuti, ne prije: obje ekipe ispadaju… |
| Stranica turnira nakon Ne, nisu došli (#85) | igrač | `turniri/c3-nedolazak.spec.ts` › nakon Ne, nisu došli na stranici turnira stranica pokazuje Pobjeda… |
| Javi organizatoru nakon Ne, nisu došli (#60) | igrač | `turniri/c3-nedolazak.spec.ts` › Nedolazak za stol: bez pitanja prije 4 minute, pitanje u… |
| Bez Javi organizatoru: turnir bez telefona organizatora (#60) | igrač | `turniri/c3-nedolazak.spec.ts` › turnir bez organizatorova mobitela ne pokazuje Javi organizatoru… |
| Bez Javi organizatoru: ekipa koju su prvi prijavili da nije došla (#60) | igrač | `turniri/c3-nedolazak.spec.ts` › ekipa koja je prva proglašena odsutnom pa… |
| Vrati stol | admin | `turniri/c3-popravci.spec.ts` › Vrati stol vraća stol s nedolaskom u igru: 1001 : 700… |
| Uredi ishod | admin | `turniri/c3-popravci.spec.ts` › Uredi ishod daje preskočeni stol jednoj ekipi: 1001 : 700, ta… |
| Kolo 2 (švicarski), poredak i kraj turnira | admin, igrač | `turniri/c3-kolo2.spec.ts` › Kolo 2 spaja susjede na poretku, slobodna runda ide najnižoj… |
| Otvorena stranica turnira dobije stol novog kola bez ponovnog učitavanja (#85) | igrač | `turniri/c3-kolo2.spec.ts` › dok je stranica turnira otvorena, igračev stol upravo objavljenog kola dođe na sljedećem osvježavanju, bez… |
| Povratak u aplikaciju odmah pokaže stol novog kola (#85) | igrač | `turniri/c3-kolo2.spec.ts` › igrač koji se vrati u aplikaciju odmah vidi stol kola objavljenog u međuvremenu |
| Turniri: stol novog kola na osvježavanju od 30 s (#85) | igrač | `turniri/c3-kolo2.spec.ts` › Turniri ponovno čitaju igračev stol s turnirima svakih 30 s, pa kolo objavljeno u… |
| Poredak i rezultati: Započni igru na stolu novog kola (#85) | igrač | `turniri/c3-kolo2.spec.ts` › Poredak i rezultati ponovno čitaju igračev stol s rezultatima svakih 30 s, pa vlastiti stol novog… |
| Gost na Turnirima ne traži stol (#85) | gost | `turniri/c3-kolo2.spec.ts` › gost na Turnirima nikad ne traži stol za igru, ni na osvježavanju od… |
| Završen turnir kao gost | gost | `turniri/c3-kolo2.spec.ts` › završeni turnir (tournaments.finished) kako ga vidi gost: Pobjednici, Konačni poredak svih… |

## Turniri

| Tok | Uloga | Test |
| --- | --- | --- |
| Dodaj sliku, izrez (zum) i Spremi; slika na Moj profil, u Moje ekipe i na stranici ekipe | igrač | `profil/c9-slika.spec.ts` › Dodaj sliku: odabrana slika prolazi kroz rezanje i Spremi, a vidi se na… |
| Odustani u izrezu; igrač sam miče sliku (i iz Mojih ekipa odmah, #80) | igrač | `profil/c9-slika.spec.ts` › Odustani u Pomakni i zumiraj čuva sliku; Makni sliku u… |
| Nova slika u Moje ekipe odmah (#80) | igrač | `profil/c9-slika.spec.ts` › nova slika se odmah vidi u Mojim ekipama, kao na avataru… |
| Tko vidi sliku · Svi / Ja i suigrači / Samo ja | igrač, suigrač, drugi igrač, gost | `profil/c9-privatnost.spec.ts` › Tko vidi sliku · Svi…; › · Ja i suigrači…; › · Samo ja… |
| Moj profil: Mobitel | igrač | `profil/c9-podaci.spec.ts` › Mobitel: prekratak broj se ne može spremiti, 091 234 5678… |
| Moj profil: Datum rođenja | igrač | `profil/c9-podaci.spec.ts` › Datum rođenja: dan u budućnosti ili prije 1900. se ne može spremiti, pravi se sprema… |
| Moj profil: uređivanje s otvorenom tipkovnicom (polje i Spremi na ekranu) | igrač | `profil/c9-podaci.spec.ts` › Mobitel, Korisničko ime, Datum rođenja: s otvorenom tipkovnicom polje i Spremi… (#36) |
| Ekipa i Igrač (admin, mobitel): Dodaj igrača, Dodaj u ligu i Dodaj u ekipu s otvorenom tipkovnicom pomaknu se gore, polje i prvi rezultat s Dodaj su iznad tipkovnice (#137) | admin | `profil/c9-dodaj-tipkovnica.spec.ts` › Ekipa (admin, mobitel): s otvorenom tipkovnicom Dodaj igrača i Dodaj u ligu…; › Igrač (admin, mobitel): s otvorenom tipkovnicom Dodaj u ekipu… |
| Moj profil: Pušač | igrač | `profil/c9-podaci.spec.ts` › Pušač: prekidač se sprema čim se prebaci, kao odgovor na Pušiš li?, i… |
| Moj profil: Moja natjecanja, zadnjih 5 (najnovije prvo, s mjestom), Prikaži sve (N) otvara ostala na istom mjestu | igrač | `profil/c9-moja-natjecanja.spec.ts` › Moja natjecanja: zadnjih 5 po redu od najnovijeg, a Prikaži sve… |
| Moj profil: Moje ekipe | igrač | `profil/c9-podaci.spec.ts` › Moje ekipe: igračeve ekipe s igračima, svaka otvara stranicu ekipe;… |
| Izađi iz ekipe na stranici svoje ekipe (pita prije, ekipa nestaje iz Mojih ekipa); suigrača igrač ne može maknuti (#119) | igrač | `profil/c9-izadi-iz-ekipe.spec.ts` › Izađi iz ekipe: igrač sam izlazi iz svoje ekipe… |
| Odjava s profila | igrač | `profil/c9-podaci.spec.ts` › Odjava: mobitel je odjavljen, profil traži Prijavu, a… |
| Admin: Makni sliku igrača | admin | `profil/c9-admin-slika.spec.ts` › Makni sliku: prvo pita, onda slike… |
| Admin: Zabrani novu sliku | admin, igrač | `profil/c9-admin-slika.spec.ts` › Zabrani novu sliku: slika ostaje, ali igrač ne… |
| Admin (mobitel): Igrači i Ekipe, nova pretraga i novi poredak od vrha popisa (#67); Back s igrača vraća popis gdje je bio | admin | `profil/c9-imenik.spec.ts` › Igrači: nova pretraga, obrisana pretraga i novi redoslijed počinju s vrha popisa (#67); › Ekipe: nova pretraga počinje s vrha…; › Igrači: Natrag sa stranice igrača vraća popis gdje… |
| Admin: Makni sliku sa Zabrani i novu sliku | admin, igrač | `profil/c9-admin-slika.spec.ts` › Makni sliku sa Zabrani i novu sliku: slike nema… |
| Obriši igru vraća večerašnji zadnji meč u igru s preostalim vremenom; poredak i rejting ga ne broje do zatvaranja | admin, igrač | `liga/c5-vraca-u-igru.spec.ts` › Obriši igru na odlučujućoj igri večerašnjeg zadnjeg meča vraća ga u igru s vremenom koje je imao,… |
| Ispravi korak po korak na Meču 1 nakon Završi meč, prazni Meč 2 nestaje | admin, igrač | `liga/c5-vraca-u-igru.spec.ts` › Ispravi korak po korak na Meču 1 odmah nakon Završi meč vraća Meč… |
| Meč se ne može vratiti: upozorenje kaže zašto (5 razloga), Odustani ne mijenja ništa | admin | `liga/c5-upozorenje.spec.ts` › …: upozorenje kaže "<razlog>"… |
| Obriši svejedno: meč bez pobjednika, ligaški stol bez Otključaj partiju (DECISIONS #84) | admin | `liga/c5-upozorenje.spec.ts` › Obriši svejedno ostavlja Meč 1 bez pobjednika: stol broji samo… |
| Dopiši odigranu igru meču bez pobjednika (računalo) | admin | `liga/c5-dopisi-igru.racunalo.spec.ts` › admin dopisuje odigranu igru Meču 1 ostalom bez pobjednika: Meč… |
| Otključaj partiju na turnirskom stolu kad se meč ne može vratiti | admin | `liga/c5-otkljucaj.spec.ts` › stol Kola 1 kad je Kolo 2 objavljeno: upozorenje kaže… |

## Žalbe / prijedlozi (DECISIONS 167, 177)

| Tok | Uloga | Test |
|---|---|---|
| Igrač iz Zajednice (sekcija Javi se adminu) šalje žalbu (bez naslova ne ide), admin je nađe pod Čekaju (red Žalbe na Večeri broji), odgovori; igrač vidi točku na Zajednici i broj na redu, pročita i piše natrag; admin je označi riješenom, igrač je čita bez polja za pisanje | igrač, admin | `zalbe/knjiga-zalbi.spec.ts` › Žalbe / prijedlozi: igrač šalje žalbu, admin odgovara… |
| Admin na računalu: Žalbe u izborniku s brojem, žalba pokraj popisa, odgovor je seli iz Čekaju, zatvaranje; igrač ima svoju stavku Žalbe / prijedlozi u izborniku s brojem novih odgovora | admin, igrač | `zalbe/knjiga-zalbi.racunalo.spec.ts` › Žalbe na računalu: izbornik broji… |
## Knjiga žalbi (DECISIONS 167)
## Liga: adminov ispravak odigranog stola

## Nema testa
| Tok | Uloga | Test |
| --- | --- | --- |
| Igrač iz Zajednice šalje žalbu (bez naslova ne ide), admin je nađe pod Čekaju (red Žalbe na Večeri broji), odgovori; igrač vidi točku na Zajednici i broj na redu, pročita i piše natrag; admin je označi riješenom, igrač je čita bez polja za pisanje | igrač, admin | `zalbe/knjiga-zalbi.spec.ts` › Knjiga žalbi: igrač šalje žalbu, admin odgovara… |
| Admin na računalu: Žalbe u izborniku s brojem, žalba pokraj popisa, odgovor je seli iz Čekaju, zatvaranje; igrač ima Knjigu žalbi u izborniku s brojem novih odgovora | admin, igrač | `zalbe/knjiga-zalbi.racunalo.spec.ts` › Žalbe na računalu: izbornik broji… |
| Sat partije na semaforu (Do kraja partije, Još m:ss jednom po meču) | igrač | `liga/c4-sat.spec.ts` › sat na semaforu pokazuje preostalo vrijeme iz baze, a Još m:ss do kraja partije pojavi… |
| Vrijeme isteklo s otvorenom pločom: meč zatvoren s upisanim rezultatom, Meč 2, Kraj kola | igrač | `liga/c4-istek.spec.ts` › vrijeme istekne dok je ploča otvorena: meč se zatvara s… |
| Igra spremljena nakon isteka se ne broji (Meč je već završen, Na meč, e721909) | igrač | `liga/c4-istek.spec.ts` › igra spremljena nakon isteka vremena se ne broji: Spremi kaže Meč je… (e721909) |
| Ispravak igre spremljen nakon isteka se ne broji (Meč je već završen, Na meč, #45) | igrač | `liga/c4-istek.spec.ts` › ni ispravak spremljen nakon isteka vremena se ne broji: Spremi kaže Meč je… (#45) |
| /api/cron/tick zatvara istekli meč bez otvorene ploče | sustav | `liga/c4-istek.spec.ts` › kad nitko nije na semaforu, /api/cron/tick zatvara meč kojem je isteklo vrijeme i ostavlja… |
| Izjednačen rezultat nakon isteka: još jedna igra završava meč | igrač | `liga/c4-istek.spec.ts` › neriješen rezultat kad istekne vrijeme igra još jednu igru, i ta igra završava meč |

## Liga: Vrijeme partije

| Tok | Uloga | Test |
| --- | --- | --- |
| Novo kolo → Sve ekipe (Potvrdi dolazak, Otišli, Vrati ekipu; Ne igra s Dolaskom i gumbom, Vrati ekipu odmah ondje; slobodna runda kod neparnog broja) → Kreiraj → Skica kola → Odobri sva → Objavi → Dnevni poredak (DECISIONS 146, 149, 152) | admin | `liga/c1-novo-kolo.spec.ts` › admin s Novo kolo slaže večerašnje kolo, odobrava ga i… |
| Skica kola na večeri s Potvrdom dolaska: ekipa iz odobrene Skice stisne Odlazimo → Objavi odbijen, crveno upozorenje s imenom ekipe, Objavi ugašen → ekipa opet tu (Tu smo · Želimo uskočiti) → Objavi (DECISIONS 121) | admin | `liga/c1-skica-nije-tu.spec.ts` › ekipa iz odobrene Skice koja stisne Odlazimo: Objavi je odbijen… |
| Datumi · Makni večer: večer za koju su ekipe rekle Tu smo prvo pita Maknuti večer? s brojem ekipa, Odustani je čuva, potvrda je miče; prazna večer odlazi odmah (#113) | admin | `liga/c1-makni-vecer.spec.ts` › Makni večer na večeri za koju su ekipe rekle Tu smo prvo pita…; `liga/c1-makni-vecer.racunalo.spec.ts` › Ukloni večer na računalu pita za večer s potvrđenim dolascima… (#113) |
| Ekipa s jednim aktivnim igračem: oznaka u Ekipe i Novo kolo, upozorenje na Tko igra (#41) | admin | `liga/c1-jedan-igrac.spec.ts` › ekipa s jednim aktivnim igračem označena je u Ekipama i Novom kolu, a Tko igra…; › Tko igra nema upozorenja kad obje ekipe imaju po dva igrača; `liga/c1-jedan-igrac.racunalo.spec.ts` › Ekipe na računalu označavaju ekipu s jednim aktivnim igračem |
| Zabrana ili Neaktivna uz ime ekipe na adminovim popisima ekipa (Ekipe lige, Novo kolo uz dolazak, Prijave turnira i njen filtar Lista čekanja); kad vrijedi oboje, Zabrana (DECISIONS 145) | admin | `liga/c1-oznake-ekipa.racunalo.spec.ts` › Zabrana i Neaktivna stoje uz ime ekipe u Ekipama lige, Novom kolu i prijavama turnira; `liga/c1-oznake-ekipa.spec.ts` › na mobitelu zabranjena ekipa u Novom kolu ne igra: crvena je u Ne igra, a Potvrdi dolazak se ne može stisnuti (DECISIONS 149, 152) |
| Novo kolo na računalu: Potvrdi dolazak → Otišli → Vrati ekipu, filtri i brojke, kolo samo od ekipa koje su tu; server odbija ekipu koja nije tu; (i) uz Dolazak i Akciju na hover (DECISIONS 146, 155) | admin | `liga/c1-dolazak-novo-kolo.racunalo.spec.ts` › Potvrdi dolazak, Otišli i Vrati ekipu odlučuju koje ekipe igraju novo kolo, a (i) uz Dolazak i Akciju na hover kaže što znače |
| Večer samo za odabrane ekipe na mobitelu: Datumi → Tko igra ovu večer → Samo odabrane; igrač ekipe izvan popisa večer vidi zatvorenu u Natjecanjima; Novo kolo: bilješka 2 od 3, "Nisu na popisu večeri: 1 ekipa", Tko igra večeras → Dodaj na popis, Potvrdi dolazak, Makni (dolazak ostaje), Dodaj (DECISIONS 147, 149) | admin, igrač | `liga/c1-ekipe-veceri.spec.ts` › Samo odabrane: ekipa izvan popisa večer vidi zatvorenu, a kad je admin doda u Novom kolu igra je |
| Večer samo za odabrane ekipe na računalu: Datumi → Samo odabrane, Novo kolo → stupac Popis večeri s (i) na hover, filtar Izvan popisa, Dodaj i Makni (dolazak maknute ekipe ne broji se) (DECISIONS 147, 155) | admin | `liga/c1-ekipe-veceri.racunalo.spec.ts` › Popis večeri: Samo odabrane u Datumima, pa Dodaj i Makni u Novom kolu |
| Novo kolo prije okupljanja: na dan kad liga ne igra pokazuje sljedeću večer s njezinim popisom i napomenom "Okupljanje … u 18:30", Potvrdi dolazak je onemogućen, Dodaj na popis radi, Kreiraj kolo otvara prozor s Odustani i Otvori Datume, server odbija Potvrdi dolazak i Kreiraj kolo; otvorena stranica pusti dolazak kad večer počne; na mobitelu isto, a kartica Novo kolo kaže kad je okupljanje (DECISIONS 153, 154) | admin | `liga/c1-novo-kolo-okupljanje.racunalo.spec.ts` › Novo kolo prije okupljanja: dolazak onemogućen, popis se uređuje, Kreiraj kolo otvara prozor; › Novo kolo koje čeka okupljanje samo pusti dolazak kad večer počne, bez osvježavanja; `liga/c1-novo-kolo-okupljanje.spec.ts` › Novo kolo na mobitelu prije okupljanja: dolazak čeka, popis se uređuje, Kreiraj kaže kad |
| Dugo ime ekipe na mobitelu: manja slova, pa dva sitna retka (riječ duža od retka se lomi), kratko ime ostaje 16 px; stolovi kola, Tablica okupljanja, Pregled stola, Ukupni poredak (DECISIONS 135) | igrač | `liga/imena-ekipa.spec.ts` › dugo ime ekipe na mobitelu: manja slova, pa dva sitna retka… |
| Tko igra i upis igre (zvao → zvanja → igra → Spremi), pad i Štiglja | igrač | `liga/c1-stol.spec.ts` › Tko igra pokreće stol, a igre upisane na semaforu nabrojane su sa zbrojevima |
| Ispravak spremljene igre na mobitelu (1bb39ea) | igrač | `liga/c1-stol.spec.ts` › spremljena igra ispravljena na mobitelu ostaje jedna igra, s novim bodovima u popisu,… (1bb39ea) |
| Završi meč (drugi dodir, #74), Meč 2, Kraj kola (na mobitelu završava s Gotovo), Dnevni/Ukupni poredak, rejting | igrač | `liga/c1-stol.spec.ts` › Završi meč dodirnut dvaput otvara Meč 2 bez nove igre (#74); Meč 2… |
| Ispravak igre na tables.correction | igrač | `liga/c1-ispravak.spec.ts` › igrač ispravlja igru 2 kroz njena tri koraka: popis, rezultat i… |
| Ispravi korak po korak na adminovom scorepadu | admin | `liga/c1-ispravak.spec.ts` › admin ispravlja igru 2 na semaforu na mobitelu s Ispravi korak… |
| Korak scorepada (samo upit, &korak=) bez zastoja prijelaza (#82) | admin | `liga/c1-ispravak.spec.ts` › admin: korak Ispravi korak po korak dolazi odmah, ne čeka 1,5 s prijelaza (#82) |
| Adminov scorepad na mobitelu pokazuje zadnju igru (na vrhu popisa) pri otvaranju i nakon Ručno / Upiši igru, a ispravljenu nakon ispravka (#102) | admin | `liga/c1-semafor-zadnja-igra.spec.ts` › admin na semaforu vidi najnoviju igru na vrhu popisa kad otvori stol i kad upiše igru, a… (#102) |
| Dvostruki dodir na Dalje i Nema zvanja na sporoj vezi broji jedan korak: Spremi vraća na ploču istog stola (#131) | admin | `liga/c1-semafor-dvostruki-dodir.spec.ts` › admin dvaput dodirne Dalje i Nema zvanja na sporoj vezi, a Spremi ga vrati na… (#131) |
| Ručni unos: prazno polje vrijedi 0 (kao njegov placeholder "0"), pa 1100 jednoj ekipi odmah sprema 1100 : 0 (#132) | admin | `liga/c1-rucno-prazno-polje.spec.ts` › admin u Ručnom unosu upiše 1100 jednoj ekipi, a prazno polje druge ekipe vrijedi 0… (#132) |
| Semafor igrača nakon Spremi pokazuje upravo upisanu igru na vrhu popisa i kad ih je više nego stane u popis (#107) | igrač | `liga/c1-igrac-zadnja-igra.spec.ts` › igrač nakon Spremi vidi upravo upisanu igru na vrhu popisa i kad meč ima više igara… (#107) |
| Dva telefona upišu istu igru: "Je li ovo nova igra?", Odustani je ostavi jednom (#57) | igrač | `liga/c2-dva-telefona.spec.ts` › ista igra s oba mobitela: drugi dobiva pitanje… (#57) |
| Oba telefona stisnu Spremi u istom trenutku: jedna igra, jedno pitanje | igrač | `liga/c2-dva-telefona.spec.ts` › oba mobitela dodirnu Spremi u istom trenutku: igra se sprema… (#57) |
| Zatvori (✕) na pitanju odbaci kopiju kao Odustani | igrač | `liga/c2-dva-telefona.spec.ts` › zatvaranje pitanja s ✕ odbacuje kopiju kao Odustani (#57) |
| Upiši i ovu: ista igra namjerno dvaput (DECISIONS #91) | igrač | `liga/c2-dva-telefona.spec.ts` › Upiši i ovu namjerno ponovno sprema istu igru: dvije iste igre zaredom… (#57) |
| Ispravak na jednom telefonu dok drugi upisuje novu igru (oba redoslijeda) | igrač | `liga/c2-dva-telefona.spec.ts` › ispravak spremljen na jednom mobitelu dok drugi upisuje novu…; › nova igra spremljena na jednom mobitelu dok drugi ispravlja igru:… |

## Liga: večer, stol i upis igre

| Tok | Uloga | Test |
| --- | --- | --- |
| Prijava korisničkim imenom, i u bilo kojim slovima | igrač | `prijava/c6-prijava.spec.ts` › prijava korisničkim imenom otvara Početnu…; › …s velikim slovima i razmacima… |
| Prijava emailom u bilo kojim slovima | igrač | `prijava/c6-prijava.spec.ts` › prijava e-poštom u bilo kojim slovima… |
| Kriva lozinka / nepostojeće ime | gost | `prijava/c6-prijava.spec.ts` › kriva lozinka i nepoznato korisničko ime odbijaju se istim riječima, a točna lozinka zatim prijavljuje |
| Google gumb (samo vidljiv) | gost | `prijava/c6-prijava.spec.ts` › Prijava i Registracija nude Google prvi, iznad obrasca… |
| Deaktiviran račun (DECISIONS #40) | igrač | `prijava/c6-prijava.spec.ts` › deaktiviran račun se ne može prijaviti: točna lozinka… |
| Prijava s turnira kao gost: natrag na turnir, Natrag i dalje vodi istim putem (#79) | gost | `prijava/c6-prijava.spec.ts` › gost koji se prijavi s Prijavi se na turniru vraća se na njega s otvorenom prijavom,… (#79) |
| Odjava na mobitelu | igrač | `prijava/c6-prijava.spec.ts` › Odjava na Mojem profilu završava sesiju: stari kolačić se… |
| Prijava i odjava na računalu | igrač | `prijava/c6-prijava.racunalo.spec.ts` › na računalu prijava otvara Početnu s igračem u izborniku,… |
| Zaključavanje nakon 5 pokušaja (po adresi) | igrač | `prijava/c6-zakljucavanje.spec.ts` › pet krivih lozinki zaključava račun na tom mobitelu: tamo se odbija… |
| Zaključavanje računa (20 u 15 min) | igrač | `prijava/c6-zakljucavanje.spec.ts` › nakon 20 neuspjelih prijava u 15 minuta račun je… |
| Registracija: provjere polja, zauzeto ime i email | gost | `prijava/c6-registracija.spec.ts` › Registracija provjerava svako polje na hrvatskom prije slanja,… |
| Registracija: odbijen Registriraj se pokaže i fokusira prvo krivo polje (#62) | gost | `prijava/c6-registracija.spec.ts` › odbijeni Registriraj se dovodi prvo krivo polje na zaslon s porukom i fokusira… (#62) |
| Registracija: novi račun s dugim hrvatskim imenima | gost | `prijava/c6-registracija.spec.ts` › nov račun s dugim hrvatskim imenima: Registracija, pa Prijava,… |
| Onboarding: Datum rođenja i Pušiš li? | igrač | `prijava/c6-registracija.spec.ts` › novi.igrac se prijavi na Datum rođenja pa Pušiš li?; oba odgovora se… |
| Onboarding: Kasnije i Preskoči (DECISIONS #38) | igrač | `prijava/c6-registracija.spec.ts` › Kasnije odgađa Datum rođenja do sljedećeg otvaranja… |

## Prijava i registracija

| Tok | Uloga | Test |
| --- | --- | --- |
| Sve API rute × gost, igrač, organizator, admin | sve | `dozvole/b-dozvole.spec.ts` › jedan test po retku ("METODA /ruta · tko smije · napomena") |
| Server kaže svakoj roli što smije, kao mapa rola | sve | `dozvole/b-dozvole.spec.ts` › /api/auth/me kaže svakoj roli što joj mapa ovlasti dopušta |
| Svaki API handler ima redak u tablici dozvola | — | `dozvole/b-dozvole.spec.ts` › svaki handler u src/app/api ima redak u tablici, a svaki redak handler |
| Organizator: Tko igra na stolu svog turnira | organizator | `dozvole/b-dozvole.spec.ts` › GET/PUT /api/rounds/[id]/lineup · … · organizator |
| Organizator: Makni ekipu na svom turniru | organizator | `dozvole/b-dozvole.spec.ts` › DELETE /api/admin/tournaments/[id]/teams/[teamId] · … · organizatorov turnir prije početka (#84) |

## Dozvole (API)

