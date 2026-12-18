#!/usr/bin/env python3
"""Erzeugt rezepte.json (die eingebaute Rezeptsammlung der Familien-App).

Mengen gelten pro Person. Zutaten: "Name:MengeEinheit:Kategorie", getrennt durch ";".
Kategorie: O=Obst & Gemüse, B=Backwaren, K=Kühlregal, F=Fleisch & Fisch, T=Tiefkühl, V=Vorrat.
Ein * vor dem Namen heißt: hat man meist im Haus (beim Übernehmen nicht vorausgewählt).
Mahlzeiten: f=Frühstück, m=Mittagessen, a=Abendessen. kid=True: kinderfreundlich.
Kalorien: ungefähre Werte pro Portion.
Aufruf: python3 tools/rezepte_build.py  (schreibt rezepte.json in den App-Ordner)
"""
import json, os, re

CAT = {'O': 'Obst & Gemüse', 'B': 'Backwaren', 'K': 'Kühlregal', 'F': 'Fleisch & Fisch', 'T': 'Tiefkühl', 'V': 'Vorrat'}
R = []

def r(name, diet, meals, time, kcal, kid, ing, steps):
    R.append((name, diet, meals, time, kcal, kid, ing, steps))

# ---------------- Frühstück ----------------
r('Overnight Oats mit Beeren', 'vegan', 'f', 10, 380, True,
  'Haferflocken:60g:V; Haferdrink:150ml:K; Chiasamen:1EL:V; Beeren (TK):80g:T; *Ahornsirup:1TL:V',
  ['Haferflocken, Chiasamen und Haferdrink in einem Glas verrühren.', 'Über Nacht im Kühlschrank quellen lassen.', 'Morgens Beeren und Ahornsirup darübergeben.'])
r('Rührei mit Schnittlauch', 'vegetarisch', 'f', 10, 340, True,
  'Eier:2Stk.:K; Milch:2EL:K; Schnittlauch:0.25Bund:O; Vollkornbrot:1Scheibe:B; *Butter:5g:K; *Salz:1Prise:V',
  ['Eier mit Milch und Salz verquirlen.', 'In Butter bei mittlerer Hitze langsam stocken lassen.', 'Mit Schnittlauch bestreuen und mit Brot servieren.'])
r('Joghurt-Bowl mit Müsli', 'vegetarisch', 'f', 5, 360, True,
  'Naturjoghurt:200g:K; Müsli:40g:V; Banane:0.5Stk.:O; Honig:1TL:V; Walnüsse:10g:V',
  ['Joghurt in eine Schale geben.', 'Banane in Scheiben schneiden.', 'Müsli, Banane, Nüsse und Honig darauf verteilen.'])
r('Avocado-Toast', 'vegan', 'f', 10, 390, False,
  'Vollkornbrot:2Scheiben:B; Avocado:0.5Stk.:O; Cherrytomaten:60g:O; Zitrone:0.25Stk.:O; *Chiliflocken:1Prise:V; *Salz:1Prise:V',
  ['Brot toasten.', 'Avocado mit Zitronensaft und Salz zerdrücken.', 'Auf das Brot streichen, Tomaten halbieren und darauflegen, mit Chili würzen.'])
r('Pancakes mit Apfelmus', 'vegetarisch', 'f', 25, 450, True,
  'Mehl:60g:V; Milch:90ml:K; Eier:0.5Stk.:K; Backpulver:0.5TL:V; Apfelmus:80g:V; *Zucker:1TL:V; *Öl:1TL:V',
  ['Mehl, Backpulver, Zucker, Milch und Ei zu einem glatten Teig rühren.', 'Kleine Pancakes in wenig Öl von beiden Seiten goldbraun backen.', 'Mit Apfelmus servieren.'])
r('Herzhafter Porridge mit Spinat', 'vegetarisch', 'f', 15, 360, False,
  'Haferflocken:50g:V; Milch:200ml:K; Babyspinat:40g:O; Feta:30g:K; Eier:1Stk.:K; *Salz:1Prise:V',
  ['Haferflocken mit Milch und Salz 5 Minuten köcheln.', 'Spinat unterrühren, bis er zusammenfällt.', 'Ei pochieren oder spiegeln, mit zerbröseltem Feta auf den Porridge geben.'])
r('Smoothie-Bowl Mango', 'vegan', 'f', 10, 330, True,
  'Mango (TK):120g:T; Banane:1Stk.:O; Sojajoghurt:100g:K; Kokosraspeln:1EL:V; Haferflocken:20g:V',
  ['Mango, Banane und Sojajoghurt cremig pürieren.', 'In eine Schale füllen.', 'Mit Haferflocken und Kokosraspeln bestreuen.'])
r('Lachs-Bagel', 'pescetarisch', 'f', 10, 420, False,
  'Bagel:1Stk.:B; Räucherlachs:50g:F; Frischkäse:30g:K; Gurke:0.25Stk.:O; Rote Zwiebel:0.25Stk.:O; Dill:0.25Bund:O',
  ['Bagel halbieren und toasten.', 'Mit Frischkäse bestreichen.', 'Mit Lachs, Gurkenscheiben, Zwiebelringen und Dill belegen.'])
r('Shakshuka', 'vegetarisch', 'f,m,a', 25, 380, False,
  'Eier:2Stk.:K; Stückige Tomaten:200g:V; Paprika:0.5Stk.:O; Zwiebel:0.5Stk.:O; Knoblauch:1Zehe:O; Petersilie:0.25Bund:O; Fladenbrot:0.25Stk.:B; *Kreuzkümmel:0.5TL:V; *Olivenöl:1EL:V',
  ['Zwiebel, Knoblauch und Paprika in Öl andünsten, Kreuzkümmel dazu.', 'Tomaten zugeben und 10 Minuten köcheln.', 'Mulden formen, Eier hineinschlagen und zugedeckt stocken lassen.', 'Mit Petersilie bestreuen, mit Brot servieren.'])
r('Tofu-Rührei', 'vegan', 'f', 15, 320, False,
  'Naturtofu:125g:K; Kurkuma:0.25TL:V; Frühlingszwiebeln:1Stk.:O; Cherrytomaten:60g:O; Vollkornbrot:1Scheibe:B; *Öl:1TL:V; *Salz:1Prise:V',
  ['Tofu mit der Gabel zerbröseln.', 'In Öl mit Kurkuma und Salz 5 Minuten braten.', 'Frühlingszwiebeln und Tomaten kurz mitbraten, mit Brot servieren.'])
r('Quark mit Obst und Leinöl', 'vegetarisch', 'f', 5, 300, True,
  'Magerquark:150g:K; Apfel:0.5Stk.:O; Beeren:60g:O; Leinöl:1TL:V; Honig:1TL:V',
  ['Quark mit etwas Wasser cremig rühren.', 'Apfel würfeln, mit Beeren auf den Quark geben.', 'Leinöl und Honig darüberträufeln.'])
r('Käse-Schinken-Toast', 'omnivor', 'f,a', 10, 430, True,
  'Toastbrot:2Scheiben:B; Kochschinken:40g:F; Gouda:30g:K; Tomate:0.5Stk.:O; *Butter:5g:K',
  ['Toast dünn mit Butter bestreichen.', 'Mit Schinken, Tomate und Käse belegen.', 'Im Ofen oder Sandwichmaker goldbraun backen.'])

# ---------------- Vegan ----------------
r('Linsen-Kokos-Curry', 'vegan', 'm,a', 30, 520, False,
  'Rote Linsen:75g:V; Kokosmilch:200ml:V; Basmatireis:75g:V; Babyspinat:50g:O; Passierte Tomaten:100g:V; Zwiebel:0.5Stk.:O; Knoblauch:1Zehe:O; Ingwer:10g:O; Limette:0.5Stk.:O; *Currypaste:1EL:V; *Gemüsebrühe:100ml:V',
  ['Reis nach Packung garen.', 'Zwiebel, Knoblauch und Ingwer andünsten, Currypaste kurz mitrösten.', 'Linsen, Kokosmilch, Tomaten und Brühe zugeben, 15 Minuten köcheln.', 'Spinat unterheben, mit Limettensaft abschmecken.'])
r('Chili sin Carne', 'vegan', 'm,a', 35, 480, True,
  'Kidneybohnen:120g:V; Mais:70g:V; Stückige Tomaten:200g:V; Paprika:0.5Stk.:O; Zwiebel:0.5Stk.:O; Knoblauch:1Zehe:O; Sojagranulat:25g:V; Reis:60g:V; *Paprikapulver:1TL:V; *Kreuzkümmel:0.5TL:V; *Öl:1EL:V',
  ['Sojagranulat in heißer Brühe 10 Minuten einweichen.', 'Zwiebel, Knoblauch und Paprika anbraten, Granulat und Gewürze dazu.', 'Tomaten, Bohnen und Mais zugeben, 15 Minuten köcheln.', 'Mit Reis servieren.'])
r('Gemüse-Kichererbsen-Curry', 'vegan', 'm,a', 30, 510, False,
  'Kichererbsen:120g:V; Blumenkohl:150g:O; Kokosmilch:150ml:V; Zwiebel:0.5Stk.:O; Ingwer:10g:O; Basmatireis:70g:V; Koriander:0.25Bund:O; *Currypulver:1TL:V; *Öl:1EL:V',
  ['Reis garen.', 'Zwiebel und Ingwer anbraten, Curry kurz mitrösten.', 'Blumenkohlröschen, Kichererbsen und Kokosmilch dazugeben, 15 Minuten köcheln.', 'Mit Koriander bestreuen.'])
r('Kichererbsen-Wraps', 'vegan', 'm,a', 15, 510, True,
  'Weizentortillas:2Stk.:B; Kichererbsen:100g:V; Hummus:40g:K; Gurke:0.25Stk.:O; Tomate:1Stk.:O; Eisbergsalat:40g:O; *Paprikapulver:0.5TL:V; *Öl:1TL:V',
  ['Kichererbsen mit Paprikapulver in Öl knusprig braten.', 'Tortillas kurz erwärmen und mit Hummus bestreichen.', 'Mit Salat, Gurke, Tomate und Kichererbsen füllen und einrollen.'])
r('Tofu-Gemüse-Pfanne mit Reis', 'vegan', 'm,a', 20, 470, False,
  'Naturtofu:120g:K; Brokkoli:120g:O; Möhre:1Stk.:O; Paprika:0.5Stk.:O; Basmatireis:70g:V; Sojasauce:2EL:V; Ingwer:5g:O; *Sesamöl:1TL:V; *Öl:1EL:V',
  ['Reis garen.', 'Tofu würfeln und in Öl knusprig braten.', 'Gemüse dazugeben und 5 Minuten bissfest braten.', 'Mit Sojasauce, Ingwer und Sesamöl abschmecken.'])
r('Süßkartoffel-Bowl', 'vegan', 'm,a', 30, 540, False,
  'Süßkartoffel:200g:O; Quinoa:50g:V; Kichererbsen:80g:V; Avocado:0.5Stk.:O; Rotkohl:60g:O; Tahini:1EL:V; Zitrone:0.25Stk.:O; *Olivenöl:1EL:V',
  ['Süßkartoffel würfeln und mit Öl 25 Minuten bei 200 °C rösten.', 'Quinoa garen.', 'Rotkohl fein hobeln, Avocado in Scheiben schneiden.', 'Alles anrichten, mit Tahini-Zitronen-Soße beträufeln.'])
r('Pasta mit Tomaten-Linsen-Bolognese', 'vegan', 'm,a', 30, 560, True,
  'Spaghetti:100g:V; Rote Linsen:40g:V; Passierte Tomaten:200g:V; Möhre:0.5Stk.:O; Zwiebel:0.5Stk.:O; Knoblauch:1Zehe:O; *Tomatenmark:1EL:V; *Oregano:0.5TL:V; *Olivenöl:1EL:V',
  ['Zwiebel, Möhre und Knoblauch fein würfeln und anbraten.', 'Tomatenmark kurz mitrösten, Linsen und Tomaten zugeben.', '15 Minuten köcheln, mit Oregano würzen.', 'Mit Spaghetti servieren.'])
r('Gemüsesuppe mit Graupen', 'vegan', 'm,a', 40, 330, True,
  'Perlgraupen:40g:V; Möhre:1Stk.:O; Lauch:0.25Stk.:O; Sellerie:50g:O; Kartoffel:1Stk.:O; Petersilie:0.25Bund:O; *Gemüsebrühe:400ml:V',
  ['Gemüse klein schneiden.', 'Mit Graupen in der Brühe 30 Minuten köcheln.', 'Mit Salz, Pfeffer und Petersilie abschmecken.'])
r('Ofengemüse mit Hummus', 'vegan', 'm,a', 35, 460, False,
  'Zucchini:0.5Stk.:O; Paprika:1Stk.:O; Rote Zwiebel:0.5Stk.:O; Kartoffeln:150g:O; Hummus:60g:K; Fladenbrot:0.25Stk.:B; *Olivenöl:1EL:V; *Rosmarin:0.5TL:V',
  ['Gemüse und Kartoffeln in Stücke schneiden.', 'Mit Öl und Rosmarin mischen, 30 Minuten bei 200 °C backen.', 'Mit Hummus und Fladenbrot servieren.'])
r('Asiatische Nudelsuppe mit Tofu', 'vegan', 'm,a', 20, 420, False,
  'Reisnudeln:60g:V; Räuchertofu:80g:K; Pak Choi:1Stk.:O; Champignons:60g:O; Frühlingszwiebeln:1Stk.:O; Sojasauce:1EL:V; Ingwer:5g:O; *Gemüsebrühe:400ml:V',
  ['Brühe mit Ingwer und Sojasauce aufkochen.', 'Pilze und Pak Choi 4 Minuten darin garen.', 'Nudeln nach Packung einweichen, Tofu würfeln.', 'Alles in Schalen anrichten, mit Frühlingszwiebeln bestreuen.'])
r('Kartoffel-Spinat-Curry', 'vegan', 'm,a', 30, 430, True,
  'Kartoffeln:250g:O; Babyspinat:80g:O; Kokosmilch:100ml:V; Stückige Tomaten:100g:V; Zwiebel:0.5Stk.:O; Knoblauch:1Zehe:O; *Currypulver:1TL:V; *Öl:1EL:V',
  ['Kartoffeln würfeln.', 'Zwiebel und Knoblauch anbraten, Curry dazu.', 'Kartoffeln, Tomaten und Kokosmilch zugeben, 20 Minuten köcheln.', 'Spinat unterheben.'])
r('Bulgur-Salat mit Gurke und Minze', 'vegan', 'm,a', 20, 400, False,
  'Bulgur:70g:V; Gurke:0.5Stk.:O; Tomaten:1Stk.:O; Minze:0.25Bund:O; Petersilie:0.25Bund:O; Zitrone:0.5Stk.:O; Kichererbsen:60g:V; *Olivenöl:1EL:V',
  ['Bulgur mit kochendem Wasser übergießen und 10 Minuten quellen lassen.', 'Gemüse und Kräuter fein schneiden.', 'Alles mit Zitronensaft und Öl mischen.'])
r('Erbsen-Minz-Suppe', 'vegan', 'm,a', 20, 300, True,
  'Erbsen (TK):200g:T; Kartoffel:1Stk.:O; Zwiebel:0.5Stk.:O; Minze:0.25Bund:O; Haferdrink:50ml:K; Baguette:0.25Stk.:B; *Gemüsebrühe:300ml:V',
  ['Zwiebel und Kartoffel würfeln und andünsten.', 'Mit Brühe 10 Minuten kochen, Erbsen 3 Minuten mitgaren.', 'Mit Minze und Haferdrink pürieren, mit Baguette servieren.'])
r('Couscous mit Ofengemüse und Tahini', 'vegan', 'm,a', 30, 490, False,
  'Couscous:70g:V; Aubergine:0.5Stk.:O; Zucchini:0.5Stk.:O; Cherrytomaten:80g:O; Tahini:1EL:V; Zitrone:0.25Stk.:O; *Olivenöl:1EL:V; *Kreuzkümmel:0.5TL:V',
  ['Gemüse würfeln, mit Öl und Kreuzkümmel 25 Minuten bei 200 °C rösten.', 'Couscous mit heißem Wasser übergießen und quellen lassen.', 'Tahini mit Zitronensaft und Wasser verrühren, über Couscous und Gemüse geben.'])
r('Bohnen-Gemüse-Eintopf', 'vegan', 'm,a', 35, 410, True,
  'Weiße Bohnen:120g:V; Möhre:1Stk.:O; Sellerie:50g:O; Zwiebel:0.5Stk.:O; Stückige Tomaten:150g:V; Grünkohl:40g:O; *Gemüsebrühe:250ml:V; *Thymian:0.5TL:V',
  ['Gemüse würfeln und andünsten.', 'Bohnen, Tomaten, Brühe und Thymian zugeben, 20 Minuten köcheln.', 'Grünkohl in Streifen kurz mitgaren.'])
r('Teriyaki-Tofu mit Brokkoli', 'vegan', 'a', 25, 480, False,
  'Naturtofu:130g:K; Brokkoli:150g:O; Basmatireis:70g:V; Sojasauce:2EL:V; Ahornsirup:1EL:V; Sesam:1TL:V; Knoblauch:1Zehe:O; *Speisestärke:1TL:V; *Öl:1EL:V',
  ['Reis garen, Brokkoli dämpfen.', 'Tofu würfeln, mit Stärke bestäuben und knusprig braten.', 'Sojasauce, Sirup und Knoblauch dazugeben und einkochen.', 'Mit Sesam bestreuen.'])

# ---------------- Vegetarisch ----------------
r('Ofengemüse mit Feta', 'vegetarisch', 'm,a', 25, 480, False,
  'Paprika:1Stk.:O; Zucchini:0.5Stk.:O; Rote Zwiebel:0.5Stk.:O; Kartoffeln:150g:O; Feta:60g:K; *Olivenöl:1EL:V; *Thymian:0.5TL:V',
  ['Gemüse und Kartoffeln in Stücke schneiden, mit Öl und Thymian mischen.', '20 Minuten bei 200 °C backen.', 'Feta darüberbröseln und 5 Minuten weiterbacken.'])
r('Spinat-Ricotta-Pasta', 'vegetarisch', 'm,a', 20, 590, True,
  'Penne:100g:V; Babyspinat:80g:O; Ricotta:60g:K; Parmesan:15g:K; Knoblauch:1Zehe:O; Zitrone:0.25Stk.:O; *Olivenöl:1EL:V',
  ['Penne kochen, etwas Nudelwasser aufheben.', 'Knoblauch in Öl andünsten, Spinat zusammenfallen lassen.', 'Ricotta, Zitronenabrieb und etwas Nudelwasser unterrühren.', 'Mit Nudeln mischen, Parmesan darüber.'])
r('Gemüse-Risotto', 'vegetarisch', 'm,a', 30, 560, False,
  'Risottoreis:80g:V; Zucchini:0.5Stk.:O; Erbsen (TK):50g:T; Zwiebel:0.5Stk.:O; Parmesan:20g:K; *Gemüsebrühe:350ml:V; *Butter:10g:K',
  ['Zwiebel in Butter andünsten, Reis glasig werden lassen.', 'Nach und nach heiße Brühe angießen und rühren, etwa 18 Minuten.', 'Zucchini und Erbsen in den letzten 5 Minuten mitgaren.', 'Parmesan unterrühren.'])
r('Tomaten-Mozzarella-Gnocchi', 'vegetarisch', 'm,a', 20, 580, True,
  'Gnocchi:200g:K; Passierte Tomaten:150g:V; Mozzarella:60g:K; Basilikum:0.25Bund:O; Knoblauch:1Zehe:O; *Olivenöl:1EL:V',
  ['Gnocchi in Öl goldbraun braten.', 'Knoblauch und Tomaten zugeben, 5 Minuten köcheln.', 'Mozzarella darauf verteilen und schmelzen lassen, mit Basilikum servieren.'])
r('Kartoffel-Lauch-Suppe', 'vegetarisch', 'm,a', 30, 390, True,
  'Kartoffeln:250g:O; Lauch:0.5Stk.:O; Sahne:40ml:K; Bauernbrot:1Scheibe:B; *Gemüsebrühe:400ml:V; *Muskat:1Prise:V',
  ['Kartoffeln und Lauch klein schneiden und andünsten.', 'Mit Brühe 20 Minuten kochen.', 'Sahne zugeben, pürieren und mit Muskat würzen.'])
r('Käsespätzle mit Röstzwiebeln', 'vegetarisch', 'm,a', 30, 720, True,
  'Spätzle:150g:K; Bergkäse:60g:K; Zwiebel:1Stk.:O; Feldsalat:40g:O; *Butter:15g:K',
  ['Zwiebeln in Ringen in Butter goldbraun rösten.', 'Spätzle erhitzen und schichtweise mit geriebenem Käse in eine Form geben.', '10 Minuten bei 180 °C überbacken, Zwiebeln darauf, mit Salat servieren.'])
r('Gemüse-Lasagne', 'vegetarisch', 'm,a', 60, 610, True,
  'Lasagneplatten:70g:V; Zucchini:0.5Stk.:O; Möhre:1Stk.:O; Passierte Tomaten:150g:V; Milch:150ml:K; Mozzarella:50g:K; *Mehl:1EL:V; *Butter:10g:K',
  ['Gemüse würfeln, in Tomatensoße 10 Minuten köcheln.', 'Aus Butter, Mehl und Milch eine Béchamel kochen.', 'Platten, Gemüsesoße und Béchamel schichten, mit Mozzarella abschließen.', '35 Minuten bei 180 °C backen.'])
r('Pilz-Rahm-Tagliatelle', 'vegetarisch', 'm,a', 20, 620, False,
  'Tagliatelle:100g:V; Champignons:150g:O; Zwiebel:0.5Stk.:O; Sahne:60ml:K; Petersilie:0.25Bund:O; Parmesan:15g:K; *Butter:10g:K',
  ['Nudeln kochen.', 'Pilze in Butter scharf anbraten, Zwiebel dazu.', 'Sahne angießen, kurz einkochen, mit Petersilie würzen.', 'Mit den Nudeln und Parmesan mischen.'])
r('Spinat-Feta-Quiche', 'vegetarisch', 'm,a', 50, 560, False,
  'Blätterteig:0.25Rolle:K; Babyspinat:80g:O; Feta:50g:K; Eier:1Stk.:K; Schmand:50g:K; Knoblauch:0.5Zehe:O; *Muskat:1Prise:V',
  ['Spinat mit Knoblauch zusammenfallen lassen, gut abtropfen.', 'Eier mit Schmand verquirlen, Feta und Spinat unterheben.', 'Auf den Teig in der Form geben und 30 Minuten bei 190 °C backen.'])
r('Gefüllte Paprika mit Reis und Käse', 'vegetarisch', 'm,a', 45, 520, True,
  'Paprika:1.5Stk.:O; Reis:50g:V; Mais:40g:V; Passierte Tomaten:150g:V; Gouda:40g:K; Zwiebel:0.5Stk.:O; *Paprikapulver:0.5TL:V',
  ['Reis vorkochen.', 'Paprika aushöhlen, Reis mit Mais, Zwiebel und Gewürz mischen und einfüllen.', 'In eine Form mit Tomatensoße setzen, Käse darüber, 30 Minuten bei 190 °C backen.'])
r('Zucchini-Puffer mit Kräuterquark', 'vegetarisch', 'm,a', 30, 420, True,
  'Zucchini:1Stk.:O; Eier:1Stk.:K; Mehl:30g:V; Magerquark:100g:K; Schnittlauch:0.25Bund:O; Kartoffel:1Stk.:O; *Öl:1EL:V; *Salz:1Prise:V',
  ['Zucchini und Kartoffel reiben, salzen und gut ausdrücken.', 'Mit Ei und Mehl verrühren, kleine Puffer in Öl braten.', 'Quark mit Schnittlauch verrühren und dazu servieren.'])
r('Halloumi-Burger', 'vegetarisch', 'a', 20, 650, True,
  'Burgerbrötchen:1Stk.:B; Halloumi:80g:K; Tomate:0.5Stk.:O; Eisbergsalat:20g:O; Gurke:0.25Stk.:O; Joghurt:30g:K; *Öl:1TL:V',
  ['Halloumi in Scheiben von beiden Seiten goldbraun braten.', 'Brötchen aufbacken.', 'Mit Joghurt, Salat, Tomate, Gurke und Halloumi belegen.'])
r('Linsensalat mit Ziegenkäse', 'vegetarisch', 'm,a', 25, 480, False,
  'Berglinsen:70g:V; Rucola:30g:O; Ziegenkäse:40g:K; Rote Zwiebel:0.25Stk.:O; Walnüsse:15g:V; Honig:1TL:V; *Balsamico:1EL:V; *Olivenöl:1EL:V',
  ['Linsen 20 Minuten bissfest kochen.', 'Mit Zwiebel, Balsamico, Öl und Honig marinieren.', 'Mit Rucola, Walnüssen und Ziegenkäse anrichten.'])
r('Eierpfannkuchen mit Gemüse', 'vegetarisch', 'm,a', 25, 460, True,
  'Mehl:60g:V; Milch:120ml:K; Eier:1Stk.:K; Paprika:0.5Stk.:O; Champignons:60g:O; Gouda:25g:K; *Öl:1EL:V',
  ['Mehl, Milch und Ei zu Teig verrühren, 10 Minuten ruhen lassen.', 'Gemüse klein schneiden und anbraten.', 'Pfannkuchen backen, mit Gemüse und Käse füllen.'])
r('Kürbissuppe mit Ingwer', 'vegetarisch', 'm,a', 35, 330, True,
  'Hokkaido-Kürbis:250g:O; Kartoffel:1Stk.:O; Zwiebel:0.5Stk.:O; Ingwer:10g:O; Kokosmilch:60ml:V; Kürbiskerne:1EL:V; *Gemüsebrühe:350ml:V',
  ['Kürbis, Kartoffel und Zwiebel würfeln, mit Ingwer andünsten.', 'Mit Brühe 20 Minuten kochen.', 'Kokosmilch zugeben, pürieren, mit Kürbiskernen bestreuen.'])
r('Gnocchi-Pfanne mit Spinat und Gorgonzola', 'vegetarisch', 'a', 20, 640, False,
  'Gnocchi:200g:K; Babyspinat:80g:O; Gorgonzola:40g:K; Sahne:40ml:K; Walnüsse:10g:V; *Butter:10g:K',
  ['Gnocchi in Butter braten.', 'Spinat zugeben und zusammenfallen lassen.', 'Gorgonzola in Sahne schmelzen, unterrühren, mit Walnüssen bestreuen.'])
r('Ofenkartoffeln mit Kräuterquark', 'vegetarisch', 'm,a', 50, 450, True,
  'Kartoffeln:350g:O; Magerquark:150g:K; Schnittlauch:0.25Bund:O; Petersilie:0.25Bund:O; Gurke:0.25Stk.:O; *Öl:1EL:V; *Salz:1Prise:V',
  ['Kartoffeln halbieren, mit Öl und Salz auf ein Blech legen und 40 Minuten bei 200 °C backen.', 'Quark mit Kräutern und geriebener Gurke verrühren.', 'Zusammen servieren.'])
r('Caprese-Salat mit Ciabatta', 'vegetarisch', 'm,a', 10, 470, False,
  'Tomaten:2Stk.:O; Mozzarella:80g:K; Basilikum:0.25Bund:O; Ciabatta:0.25Stk.:B; *Olivenöl:1EL:V; *Balsamico:1TL:V',
  ['Tomaten und Mozzarella in Scheiben schneiden.', 'Abwechselnd anrichten, mit Basilikum belegen.', 'Mit Öl, Balsamico, Salz und Pfeffer beträufeln, Ciabatta dazu.'])
r('Flammkuchen mit Zwiebeln', 'vegetarisch', 'a', 25, 580, True,
  'Flammkuchenteig:0.5Rolle:K; Schmand:70g:K; Rote Zwiebel:0.5Stk.:O; Gouda:30g:K; Rucola:20g:O',
  ['Teig ausrollen, mit Schmand bestreichen.', 'Zwiebelringe und Käse darauf verteilen.', '12 Minuten bei 220 °C backen, mit Rucola belegen.'])
r('Couscous-Salat mit Halloumi', 'vegetarisch', 'm,a', 20, 560, False,
  'Couscous:60g:V; Halloumi:60g:K; Paprika:0.5Stk.:O; Gurke:0.25Stk.:O; Minze:0.25Bund:O; Zitrone:0.5Stk.:O; *Olivenöl:1EL:V',
  ['Couscous mit heißem Wasser quellen lassen.', 'Gemüse würfeln, Halloumi braten.', 'Alles mit Zitronensaft, Öl und Minze mischen.'])
r('Tortellini-Auflauf', 'vegetarisch', 'a', 30, 620, True,
  'Tortellini (Käse):150g:K; Passierte Tomaten:150g:V; Zucchini:0.5Stk.:O; Mozzarella:50g:K; *Oregano:0.5TL:V',
  ['Tortellini 2 Minuten kochen.', 'Mit Tomatensoße und Zucchiniwürfeln in eine Form geben.', 'Mit Mozzarella belegen und 20 Minuten bei 200 °C backen.'])
r('Gemüse-Frittata', 'vegetarisch', 'm,a', 25, 410, True,
  'Eier:3Stk.:K; Kartoffel:1Stk.:O; Paprika:0.5Stk.:O; Frühlingszwiebeln:1Stk.:O; Parmesan:15g:K; *Öl:1EL:V',
  ['Kartoffel in Scheiben vorgaren.', 'Gemüse in einer ofenfesten Pfanne anbraten.', 'Verquirlte Eier mit Parmesan darübergießen, im Ofen bei 180 °C 12 Minuten stocken lassen.'])
r('Spaghetti aglio e olio mit Rucola', 'vegetarisch', 'a', 15, 560, False,
  'Spaghetti:110g:V; Knoblauch:2Zehen:O; Rucola:30g:O; Parmesan:15g:K; *Chiliflocken:1Prise:V; *Olivenöl:2EL:V',
  ['Spaghetti kochen.', 'Knoblauch in Scheiben mit Chili in Öl sanft goldgelb werden lassen.', 'Nudeln darin schwenken, mit Rucola und Parmesan servieren.'])
r('Milchreis mit Zimt und Kirschen', 'vegetarisch', 'm', 35, 480, True,
  'Milchreis:60g:V; Milch:300ml:K; Sauerkirschen (Glas):100g:V; *Zucker:1EL:V; *Zimt:0.5TL:V',
  ['Milch aufkochen, Reis einrühren.', 'Bei kleiner Hitze 30 Minuten quellen lassen, öfter umrühren.', 'Mit Zimt-Zucker und Kirschen servieren.'])

# ---------------- Pescetarisch ----------------
r('Lachs mit Ofengemüse', 'pescetarisch', 'm,a', 30, 560, False,
  'Lachsfilet:130g:F; Kartoffeln:200g:O; Brokkoli:100g:O; Zitrone:0.25Stk.:O; Dill:0.25Bund:O; *Olivenöl:1EL:V',
  ['Kartoffeln würfeln, mit Öl 15 Minuten bei 200 °C backen.', 'Brokkoli und Lachs dazulegen, weitere 12 Minuten backen.', 'Mit Zitrone und Dill servieren.'])
r('Thunfisch-Pasta', 'pescetarisch', 'm,a', 20, 590, True,
  'Spaghetti:100g:V; Thunfisch (Dose):60g:V; Passierte Tomaten:150g:V; Zwiebel:0.5Stk.:O; Kapern:1TL:V; Petersilie:0.25Bund:O; *Olivenöl:1EL:V',
  ['Spaghetti kochen.', 'Zwiebel anbraten, Tomaten zugeben und 8 Minuten köcheln.', 'Thunfisch und Kapern unterheben, mit Petersilie servieren.'])
r('Fischstäbchen mit Kartoffelpüree', 'pescetarisch', 'm,a', 30, 580, True,
  'Fischstäbchen (TK):5Stk.:T; Kartoffeln:250g:O; Milch:60ml:K; Erbsen (TK):80g:T; *Butter:10g:K; *Muskat:1Prise:V',
  ['Kartoffeln kochen und mit Milch und Butter zu Püree stampfen.', 'Fischstäbchen nach Packung braten oder backen.', 'Erbsen kurz garen und alles servieren.'])
r('Garnelen-Reis-Pfanne', 'pescetarisch', 'a', 25, 520, False,
  'Garnelen (TK):120g:T; Basmatireis:70g:V; Paprika:0.5Stk.:O; Erbsen (TK):50g:T; Knoblauch:1Zehe:O; Sojasauce:1EL:V; Frühlingszwiebeln:1Stk.:O; *Öl:1EL:V',
  ['Reis garen und abkühlen lassen.', 'Garnelen mit Knoblauch braten, herausnehmen.', 'Gemüse und Reis anbraten, Garnelen und Sojasauce zugeben.'])
r('Ofen-Kabeljau mit Tomaten', 'pescetarisch', 'a', 30, 420, False,
  'Kabeljaufilet:150g:F; Cherrytomaten:120g:O; Oliven:20g:V; Kartoffeln:200g:O; Knoblauch:1Zehe:O; *Olivenöl:1EL:V; *Oregano:0.5TL:V',
  ['Kartoffeln vorkochen.', 'Fisch in eine Form legen, Tomaten, Oliven und Knoblauch darum verteilen.', 'Mit Öl und Oregano 20 Minuten bei 200 °C backen.'])
r('Lachs-Spinat-Pasta', 'pescetarisch', 'a', 20, 640, False,
  'Tagliatelle:100g:V; Lachsfilet:100g:F; Babyspinat:60g:O; Sahne:50ml:K; Zitrone:0.25Stk.:O; *Butter:10g:K',
  ['Nudeln kochen.', 'Lachs würfeln und in Butter anbraten.', 'Spinat und Sahne zugeben, mit Zitrone abschmecken, mit Nudeln mischen.'])
r('Fisch-Tacos mit Krautsalat', 'pescetarisch', 'a', 25, 540, False,
  'Seelachsfilet:130g:F; Weizentortillas:2Stk.:B; Weißkohl:80g:O; Limette:0.5Stk.:O; Joghurt:40g:K; Koriander:0.25Bund:O; *Paprikapulver:0.5TL:V; *Öl:1EL:V',
  ['Kohl fein hobeln, mit Limettensaft und Salz mischen.', 'Fisch mit Paprika würzen und braten, in Stücke zupfen.', 'Tortillas mit Fisch, Krautsalat, Joghurt und Koriander füllen.'])
r('Thunfischsalat Nizza-Art', 'pescetarisch', 'm,a', 20, 430, False,
  'Thunfisch (Dose):70g:V; Eier:1Stk.:K; Grüne Bohnen:80g:O; Kartoffeln:120g:O; Cherrytomaten:60g:O; Oliven:15g:V; *Olivenöl:1EL:V; *Senf:0.5TL:V',
  ['Kartoffeln, Bohnen und Ei kochen.', 'Aus Öl, Senf und Essig ein Dressing rühren.', 'Alles mit Tomaten, Oliven und Thunfisch anrichten.'])
r('Lachs-Bowl mit Edamame', 'pescetarisch', 'm,a', 25, 590, False,
  'Sushireis:70g:V; Lachsfilet:100g:F; Edamame (TK):60g:T; Gurke:0.25Stk.:O; Avocado:0.5Stk.:O; Sojasauce:1EL:V; Sesam:1TL:V',
  ['Reis garen.', 'Lachs braten oder backen, Edamame kochen.', 'Gurke und Avocado schneiden, alles anrichten und mit Sojasauce und Sesam servieren.'])
r('Matjes mit Pellkartoffeln', 'pescetarisch', 'm,a', 30, 520, False,
  'Matjesfilets:2Stk.:F; Kartoffeln:250g:O; Schmand:50g:K; Apfel:0.5Stk.:O; Rote Zwiebel:0.25Stk.:O; Dill:0.25Bund:O',
  ['Kartoffeln in der Schale kochen.', 'Apfel und Zwiebel fein würfeln, mit Schmand und Dill verrühren.', 'Matjes mit Soße und Kartoffeln servieren.'])

# ---------------- Omnivor ----------------
r('Spaghetti Bolognese', 'omnivor', 'm,a', 40, 650, True,
  'Spaghetti:100g:V; Rinderhack:100g:F; Passierte Tomaten:150g:V; Möhre:0.5Stk.:O; Zwiebel:0.5Stk.:O; Knoblauch:1Zehe:O; Parmesan:10g:K; *Tomatenmark:1EL:V; *Olivenöl:1EL:V',
  ['Zwiebel, Möhre und Knoblauch fein würfeln und anbraten.', 'Hack krümelig braten, Tomatenmark mitrösten.', 'Tomaten zugeben und 20 Minuten köcheln.', 'Mit Spaghetti und Parmesan servieren.'])
r('Hähnchen-Curry mit Reis', 'omnivor', 'm,a', 30, 590, True,
  'Hähnchenbrust:130g:F; Kokosmilch:120ml:V; Paprika:0.5Stk.:O; Zuckerschoten:50g:O; Basmatireis:70g:V; Zwiebel:0.5Stk.:O; *Currypaste:1EL:V; *Öl:1EL:V',
  ['Reis garen.', 'Hähnchen in Stücken anbraten, Zwiebel und Currypaste dazu.', 'Gemüse und Kokosmilch zugeben, 10 Minuten köcheln.'])
r('Chili con Carne', 'omnivor', 'm,a', 45, 620, True,
  'Rinderhack:100g:F; Kidneybohnen:100g:V; Mais:50g:V; Stückige Tomaten:200g:V; Paprika:0.5Stk.:O; Zwiebel:0.5Stk.:O; Baguette:0.25Stk.:B; *Paprikapulver:1TL:V; *Kreuzkümmel:0.5TL:V',
  ['Zwiebel und Hack scharf anbraten.', 'Paprika, Gewürze und Tomaten zugeben.', 'Bohnen und Mais dazu, 25 Minuten köcheln, mit Brot servieren.'])
r('Hähnchen mit Ofenkartoffeln und Salat', 'omnivor', 'm,a', 45, 560, True,
  'Hähnchenschenkel:1Stk.:F; Kartoffeln:250g:O; Blattsalat:50g:O; Gurke:0.25Stk.:O; *Paprikapulver:1TL:V; *Olivenöl:1EL:V',
  ['Hähnchen mit Öl und Paprika einreiben.', 'Mit Kartoffelspalten 40 Minuten bei 200 °C backen.', 'Salat mit Gurke anmachen und dazu servieren.'])
r('Gyros-Pfanne mit Tzatziki', 'omnivor', 'a', 25, 640, False,
  'Schweinegeschnetzeltes:130g:F; Zwiebel:0.5Stk.:O; Paprika:0.5Stk.:O; Fladenbrot:0.25Stk.:B; Joghurt:80g:K; Gurke:0.25Stk.:O; Knoblauch:1Zehe:O; *Gyrosgewürz:1TL:V; *Öl:1EL:V',
  ['Fleisch mit Gyrosgewürz scharf anbraten, Zwiebel und Paprika dazu.', 'Gurke reiben, mit Joghurt und Knoblauch verrühren.', 'Mit Fladenbrot servieren.'])
r('Frikadellen mit Kartoffelsalat', 'omnivor', 'm,a', 45, 690, True,
  'Gemischtes Hack:120g:F; Brötchen (alt):0.5Stk.:B; Eier:0.5Stk.:K; Kartoffeln:250g:O; Gurke:0.25Stk.:O; Zwiebel:0.5Stk.:O; *Senf:1TL:V; *Öl:1EL:V; *Essig:1EL:V',
  ['Kartoffeln kochen, in Scheiben schneiden, mit Gurke, Zwiebel, Essig und Öl anmachen.', 'Hack mit eingeweichtem Brötchen, Ei und Senf verkneten.', 'Frikadellen formen und von beiden Seiten braten.'])
r('Putengeschnetzeltes mit Reis', 'omnivor', 'm,a', 25, 560, True,
  'Putenbrust:130g:F; Champignons:80g:O; Sahne:50ml:K; Zwiebel:0.5Stk.:O; Reis:70g:V; *Paprikapulver:0.5TL:V; *Öl:1EL:V',
  ['Reis garen.', 'Pute in Streifen anbraten, herausnehmen.', 'Zwiebel und Pilze braten, Sahne zugeben, Fleisch zurück in die Pfanne geben.'])
r('Pasta mit Hähnchen und Brokkoli', 'omnivor', 'm,a', 25, 610, True,
  'Penne:100g:V; Hähnchenbrust:100g:F; Brokkoli:120g:O; Frischkäse:40g:K; Parmesan:10g:K; Knoblauch:1Zehe:O; *Olivenöl:1EL:V',
  ['Nudeln kochen, Brokkoli die letzten 4 Minuten mitkochen.', 'Hähnchen in Würfeln mit Knoblauch braten.', 'Frischkäse mit etwas Nudelwasser einrühren, alles mischen, Parmesan darüber.'])
r('Gulasch mit Nudeln', 'omnivor', 'm,a', 90, 680, True,
  'Rindergulasch:150g:F; Zwiebel:1Stk.:O; Paprika:0.5Stk.:O; Bandnudeln:90g:V; *Paprikapulver:1EL:V; *Tomatenmark:1EL:V; *Rinderbrühe:250ml:V; *Öl:1EL:V',
  ['Fleisch portionsweise scharf anbraten.', 'Zwiebeln, Tomatenmark und Paprikapulver mitrösten.', 'Mit Brühe aufgießen und 75 Minuten schmoren, Paprika die letzten 15 Minuten mitgaren.', 'Mit Nudeln servieren.'])
r('Hähnchen-Wraps', 'omnivor', 'a', 20, 560, True,
  'Weizentortillas:2Stk.:B; Hähnchenbrust:100g:F; Eisbergsalat:40g:O; Tomate:1Stk.:O; Mais:40g:V; Joghurt:40g:K; *Paprikapulver:0.5TL:V; *Öl:1TL:V',
  ['Hähnchen in Streifen mit Paprika braten.', 'Tortillas erwärmen.', 'Mit Joghurt, Salat, Tomate, Mais und Hähnchen füllen und einrollen.'])
r('Kartoffel-Gratin mit Schinken', 'omnivor', 'a', 60, 650, True,
  'Kartoffeln:300g:O; Kochschinken:50g:F; Sahne:80ml:K; Milch:60ml:K; Gouda:40g:K; *Muskat:1Prise:V; *Knoblauch:0.5Zehe:O',
  ['Kartoffeln in dünne Scheiben hobeln, mit Schinkenstreifen in eine Form schichten.', 'Sahne und Milch mit Knoblauch und Muskat würzen, darübergießen.', 'Mit Käse bestreuen und 45 Minuten bei 180 °C backen.'])
r('Hackbällchen in Tomatensoße', 'omnivor', 'm,a', 35, 620, True,
  'Rinderhack:110g:F; Eier:0.5Stk.:K; Semmelbrösel:15g:V; Passierte Tomaten:200g:V; Spaghetti:90g:V; Basilikum:0.25Bund:O; *Olivenöl:1EL:V',
  ['Hack mit Ei und Bröseln verkneten, kleine Bällchen formen und anbraten.', 'Tomaten zugeben und 15 Minuten köcheln.', 'Mit Spaghetti und Basilikum servieren.'])
r('Asia-Nudeln mit Rindfleisch', 'omnivor', 'a', 25, 600, False,
  'Mie-Nudeln:80g:V; Rinderhüfte:110g:F; Paprika:0.5Stk.:O; Möhre:1Stk.:O; Frühlingszwiebeln:1Stk.:O; Sojasauce:2EL:V; Ingwer:5g:O; *Öl:1EL:V',
  ['Nudeln nach Packung garen.', 'Fleisch in feinen Streifen scharf anbraten.', 'Gemüse und Ingwer kurz mitbraten, Nudeln und Sojasauce zugeben.'])
r('Linseneintopf mit Würstchen', 'omnivor', 'm,a', 45, 580, True,
  'Tellerlinsen:80g:V; Wiener Würstchen:1Stk.:F; Kartoffel:1Stk.:O; Möhre:1Stk.:O; Lauch:0.25Stk.:O; *Gemüsebrühe:350ml:V; *Essig:1TL:V',
  ['Gemüse würfeln und andünsten.', 'Linsen und Brühe zugeben, 30 Minuten köcheln.', 'Würstchen in Scheiben erwärmen, mit Essig abschmecken.'])
r('Schnitzel mit Bratkartoffeln', 'omnivor', 'm,a', 35, 720, True,
  'Schweineschnitzel:1Stk.:F; Kartoffeln:250g:O; Eier:0.5Stk.:K; Semmelbrösel:25g:V; Zitrone:0.25Stk.:O; *Mehl:1EL:V; *Öl:2EL:V',
  ['Gekochte Kartoffeln in Scheiben knusprig braten.', 'Schnitzel plattieren, in Mehl, Ei und Bröseln wenden.', 'In reichlich Öl goldbraun ausbacken, mit Zitrone servieren.'])
r('Hähnchen-Gemüse-Blech', 'omnivor', 'a', 40, 520, True,
  'Hähnchenbrust:130g:F; Süßkartoffel:150g:O; Paprika:0.5Stk.:O; Zucchini:0.5Stk.:O; Rote Zwiebel:0.5Stk.:O; *Olivenöl:1EL:V; *Paprikapulver:1TL:V',
  ['Gemüse in Stücke schneiden, mit Öl und Gewürz auf ein Blech geben.', '15 Minuten bei 200 °C backen.', 'Hähnchenstücke dazulegen und 20 Minuten weiterbacken.'])
r('Burger mit Ofenpommes', 'omnivor', 'a', 40, 820, True,
  'Burgerbrötchen:1Stk.:B; Rinderhack:120g:F; Cheddar:1Scheibe:K; Tomate:0.5Stk.:O; Eisbergsalat:20g:O; Kartoffeln:200g:O; *Ketchup:1EL:V; *Öl:1EL:V',
  ['Kartoffeln in Stifte schneiden und mit Öl 30 Minuten bei 220 °C backen.', 'Hack zu einem Patty formen und braten, Käse darauf schmelzen.', 'Brötchen mit Salat, Tomate, Patty und Ketchup belegen.'])
r('Chicken Caesar Salad', 'omnivor', 'm,a', 20, 520, False,
  'Hähnchenbrust:110g:F; Römersalat:0.5Stk.:O; Parmesan:15g:K; Ciabatta:0.25Stk.:B; Joghurt:40g:K; Zitrone:0.25Stk.:O; *Senf:0.5TL:V; *Olivenöl:1EL:V',
  ['Hähnchen braten und in Streifen schneiden.', 'Brot würfeln und in Öl rösten.', 'Joghurt, Zitrone, Senf und Parmesan zu Dressing verrühren, alles mit Salat mischen.'])
r('Nudelauflauf mit Schinken und Erbsen', 'omnivor', 'a', 35, 640, True,
  'Penne:90g:V; Kochschinken:50g:F; Erbsen (TK):60g:T; Sahne:50ml:K; Eier:0.5Stk.:K; Gouda:40g:K',
  ['Nudeln kochen.', 'Mit Schinken und Erbsen in eine Form geben.', 'Sahne mit Ei verquirlen, darübergießen, Käse darauf, 20 Minuten bei 200 °C backen.'])
r('Erbsensuppe mit Mettenden', 'omnivor', 'm,a', 50, 560, True,
  'Schälerbsen:80g:V; Mettenden:1Stk.:F; Kartoffel:1Stk.:O; Möhre:1Stk.:O; Lauch:0.25Stk.:O; *Gemüsebrühe:400ml:V; *Majoran:0.5TL:V',
  ['Erbsen mit Brühe 30 Minuten kochen.', 'Gemüse würfeln und 15 Minuten mitkochen.', 'Mettenden in Scheiben darin erwärmen, mit Majoran würzen.'])
r('Kassler mit Sauerkraut und Püree', 'omnivor', 'm,a', 35, 640, False,
  'Kasslerkotelett:1Stk.:F; Sauerkraut:150g:K; Kartoffeln:250g:O; Milch:60ml:K; Zwiebel:0.5Stk.:O; *Butter:10g:K',
  ['Kartoffeln kochen und mit Milch und Butter zu Püree stampfen.', 'Zwiebel andünsten, Sauerkraut zugeben und 15 Minuten garen.', 'Kassler im Kraut erwärmen und servieren.'])

# ---------------- Schnell & kinderfreundlich ----------------
r('Pizza-Toast', 'omnivor', 'a', 15, 480, True,
  'Toastbrot:2Scheiben:B; Salami:20g:F; Passierte Tomaten:40g:V; Mozzarella:40g:K; Paprika:0.25Stk.:O; *Oregano:0.25TL:V',
  ['Toast mit Tomate bestreichen.', 'Mit Salami, Paprika und Mozzarella belegen.', '10 Minuten bei 200 °C backen.'])
r('Gemüse-Pizza vom Blech', 'vegetarisch', 'a', 35, 620, True,
  'Pizzateig:0.5Rolle:K; Passierte Tomaten:80g:V; Mozzarella:60g:K; Paprika:0.5Stk.:O; Champignons:50g:O; Mais:30g:V; *Oregano:0.5TL:V',
  ['Teig auf ein Blech legen, mit Tomate bestreichen.', 'Gemüse und Mozzarella darauf verteilen.', '15 Minuten bei 220 °C backen.'])
r('Kartoffelsuppe mit Würstchen', 'omnivor', 'm,a', 35, 520, True,
  'Kartoffeln:250g:O; Möhre:1Stk.:O; Lauch:0.25Stk.:O; Wiener Würstchen:1Stk.:F; *Gemüsebrühe:400ml:V; *Majoran:0.5TL:V',
  ['Gemüse würfeln und in Brühe 20 Minuten kochen.', 'Teilweise pürieren.', 'Würstchen in Scheiben erwärmen, mit Majoran würzen.'])
r('Nudeln mit Tomatensoße und Gemüse', 'vegan', 'm,a', 20, 480, True,
  'Fusilli:100g:V; Passierte Tomaten:200g:V; Zucchini:0.5Stk.:O; Möhre:0.5Stk.:O; Basilikum:0.25Bund:O; *Olivenöl:1EL:V',
  ['Nudeln kochen.', 'Zucchini und Möhre fein raspeln und in Öl andünsten.', 'Tomaten zugeben und 10 Minuten köcheln, mit Basilikum servieren.'])
r('Reispfanne mit Ei und Gemüse', 'vegetarisch', 'a', 20, 480, True,
  'Reis (gekocht):180g:V; Eier:1Stk.:K; Erbsen (TK):50g:T; Möhre:0.5Stk.:O; Frühlingszwiebeln:1Stk.:O; Sojasauce:1EL:V; *Öl:1EL:V',
  ['Möhre würfeln und anbraten, Erbsen dazu.', 'Reis zugeben und knusprig braten.', 'Ei unterrühren, mit Sojasauce und Frühlingszwiebeln abschmecken.'])
r('Ofen-Süßkartoffeln mit Bohnen', 'vegan', 'a', 45, 470, True,
  'Süßkartoffel:250g:O; Schwarze Bohnen:100g:V; Mais:40g:V; Avocado:0.5Stk.:O; Limette:0.5Stk.:O; Sojajoghurt:40g:K; *Kreuzkümmel:0.5TL:V; *Öl:1EL:V',
  ['Süßkartoffeln halbieren und 40 Minuten bei 200 °C backen.', 'Bohnen und Mais mit Kreuzkümmel erwärmen.', 'Kartoffeln aufschneiden, füllen und mit Avocado, Joghurt und Limette servieren.'])
r('Grießbrei mit Apfelmus', 'vegetarisch', 'f,m', 15, 400, True,
  'Weichweizengrieß:40g:V; Milch:250ml:K; Apfelmus:100g:V; *Zucker:1EL:V; *Zimt:0.25TL:V',
  ['Milch mit Zucker aufkochen.', 'Grieß einrieseln lassen und unter Rühren 5 Minuten quellen.', 'Mit Apfelmus und Zimt servieren.'])
r('Lachs-Nudelauflauf', 'pescetarisch', 'a', 40, 650, True,
  'Penne:90g:V; Lachsfilet:90g:F; Brokkoli:100g:O; Sahne:50ml:K; Milch:50ml:K; Gouda:30g:K',
  ['Nudeln und Brokkoli vorgaren.', 'Mit Lachswürfeln in eine Form geben.', 'Sahne und Milch darübergießen, Käse darauf, 25 Minuten bei 190 °C backen.'])
r('Brokkoli-Käse-Suppe', 'vegetarisch', 'm,a', 25, 380, True,
  'Brokkoli:250g:O; Kartoffel:1Stk.:O; Schmelzkäse:30g:K; Brötchen:1Stk.:B; *Gemüsebrühe:350ml:V',
  ['Brokkoli und Kartoffel klein schneiden und in Brühe 15 Minuten kochen.', 'Schmelzkäse einrühren und pürieren.', 'Mit Brötchen servieren.'])


def parse_ing(spec):
    out = []
    for part in [p.strip() for p in spec.split(';') if p.strip()]:
        name, amount, cat = [x.strip() for x in part.split(':')]
        pantry = name.startswith('*')
        name = name.lstrip('*')
        m = re.match(r'^([0-9.]+)\s*(.*)$', amount)
        if not m:
            raise ValueError(f'Menge nicht lesbar: {part}')
        out.append({'n': name, 'q': float(m.group(1)) if '.' in m.group(1) else int(m.group(1)), 'u': m.group(2), 'c': CAT[cat], **({'p': 1} if pantry else {})})
    return out


MEALS = {'f': 'fruehstueck', 'm': 'mittag', 'a': 'abend'}
data = []
names = set()
for i, (name, diet, meals, time, kcal, kid, ing, steps) in enumerate(R, 1):
    assert name not in names, name
    names.add(name)
    assert diet in ('vegan', 'vegetarisch', 'pescetarisch', 'omnivor'), name
    data.append({'id': f'b{i}', 'name': name, 'diet': diet, 'meals': [MEALS[m] for m in meals.split(',')],
                 'time': time, 'kcal': kcal, 'kid': kid, 'ing': parse_ing(ing), 'steps': steps})

out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'rezepte.json')
with open(out, 'w', encoding='utf-8') as f:
    json.dump({'version': 1, 'recipes': data}, f, ensure_ascii=False, separators=(',', ':'))
from collections import Counter
print(len(data), 'Rezepte', dict(Counter(d['diet'] for d in data)), 'Frühstück:', sum('fruehstueck' in d['meals'] for d in data))
