'use strict';
// Lokale Lebensmittel-Datenbank für die Tracker-Suche (Werte pro 100 g; sv = übliche Portion in g).
// Verpackte Produkte kommen per Barcode-Scan / Online-Suche aus Open Food Facts und werden lokal gespeichert.
const FOODDB = [];
((...rows) => rows.forEach(r => FOODDB.push({ n: r[0], k: r[1], p: r[2], c: r[3], f: r[4], sv: r[5] || 0 })))(
  // Fleisch, Fisch, Ei
  ['Hähnchenschenkel (ohne Haut)', 120, 20, 0, 4.5, 150], ['Hähnchen-Döner (Fleisch)', 190, 19, 3, 11, 150], ['Rindersteak (Hüfte)', 135, 22, 0, 5, 200], ['Rinderhack (gemischt)', 230, 19, 0, 17, 125],
  ['Schweinefilet', 110, 22, 0, 2, 150], ['Schweineschnitzel (paniert, gebraten)', 245, 17, 12, 14, 180], ['Bratwurst', 300, 13, 1, 27, 100], ['Wiener Würstchen', 290, 12, 1, 26, 50],
  ['Kochschinken', 105, 20, 1, 2.5, 30], ['Salami', 370, 21, 1, 31, 30], ['Putenbrust-Aufschnitt', 100, 21, 1, 1.5, 30], ['Leberkäse', 290, 12, 1, 27, 100],
  ['Garnelen', 85, 18, 0, 1, 100], ['Forelle', 110, 20, 0, 3.5, 150], ['Hering (Matjes)', 270, 16, 0, 23, 80], ['Fischstäbchen (gebraten)', 220, 12, 20, 10, 150],
  ['Ei (ganz)', 150, 12.5, 1, 11, 60], ['Eiklar', 50, 11, 0.7, 0.2, 100], ['Rührei', 165, 11, 1.5, 13, 120],
  // Milchprodukte
  ['Milch 1,5 %', 47, 3.4, 4.9, 1.5, 250], ['Milch 3,5 %', 64, 3.3, 4.8, 3.5, 250], ['Haferdrink', 45, 0.8, 7, 1.5, 250], ['Sojadrink (ungesüßt)', 35, 3.5, 0.5, 2, 250],
  ['Magerquark', 67, 12, 4, 0.2, 250], ['Skyr natur', 63, 11, 4, 0.2, 200], ['Naturjoghurt 1,5 %', 50, 4, 5, 1.5, 150], ['Griechischer Joghurt 10 %', 130, 6, 4, 10, 150],
  ['Hüttenkäse', 95, 12.5, 2.5, 4, 200], ['Harzer Käse', 125, 27, 0, 0.7, 50], ['Gouda', 360, 24, 0, 29, 30], ['Mozzarella', 250, 18, 1.5, 19, 125],
  ['Feta', 265, 16, 1, 22, 50], ['Parmesan', 400, 35, 0, 29, 15], ['Frischkäse', 250, 5.5, 3, 24, 30], ['Butter', 740, 0.7, 0.6, 82, 10],
  ['Whey-Proteinpulver', 380, 78, 7, 5, 30], ['Proteinriegel', 370, 33, 30, 13, 55], ['Proteinpudding', 75, 10, 6, 1.5, 200],
  // Getreide, Beilagen, Brot
  ['Reis (gekocht)', 130, 2.7, 28, 0.3, 200], ['Reis (roh)', 350, 7, 78, 0.6, 80], ['Nudeln (gekocht)', 150, 5.5, 30, 0.9, 250], ['Nudeln (roh)', 355, 12.5, 71, 1.5, 100],
  ['Vollkornnudeln (gekocht)', 140, 6, 26, 1.2, 250], ['Kartoffeln (gekocht)', 72, 2, 15, 0.1, 250], ['Süßkartoffel', 86, 1.6, 20, 0.1, 250], ['Pommes frites', 290, 3.5, 36, 14, 150],
  ['Kartoffelpüree', 95, 2, 14, 3.5, 250], ['Couscous (gekocht)', 112, 3.8, 23, 0.2, 200], ['Quinoa (gekocht)', 120, 4.4, 21, 1.9, 200], ['Bulgur (gekocht)', 110, 3.5, 22, 0.3, 200],
  ['Haferflocken', 370, 13.5, 59, 7, 60], ['Müsli (ungesüßt)', 365, 11, 60, 7, 60], ['Cornflakes', 375, 7, 84, 0.9, 40], ['Granola', 450, 9, 60, 18, 50],
  ['Vollkornbrot', 215, 7.5, 39, 1.5, 50], ['Weißbrot / Toast', 265, 8, 49, 3.5, 25], ['Brötchen', 275, 9, 55, 1.5, 60], ['Laugenbrezel', 290, 9, 58, 2.5, 85],
  ['Wrap / Tortilla', 300, 8, 50, 7, 65], ['Reiswaffeln', 385, 8, 82, 3, 8], ['Knäckebrot', 340, 11, 65, 2, 12], ['Bagel', 265, 10, 51, 1.5, 85],
  // Hülsenfrüchte, pflanzliches Protein
  ['Linsen (gekocht)', 115, 9, 20, 0.4, 200], ['Kichererbsen (Dose)', 120, 7, 16, 2.5, 150], ['Kidneybohnen (Dose)', 105, 7.5, 15, 0.6, 150], ['Tofu natur', 125, 13, 1.5, 7.5, 150],
  ['Räuchertofu', 175, 18, 2, 10, 150], ['Tempeh', 190, 19, 8, 11, 100], ['Seitan', 135, 25, 4, 2, 100], ['Hummus', 300, 7, 12, 24, 40], ['Edamame', 125, 12, 9, 5, 100],
  // Gemüse
  ['Brokkoli', 34, 3, 3, 0.4, 150], ['Paprika', 30, 1, 5, 0.3, 150], ['Tomaten', 18, 0.9, 3, 0.2, 100], ['Gurke', 14, 0.7, 2, 0.2, 100], ['Karotten', 39, 0.9, 7, 0.2, 100],
  ['Spinat', 23, 2.9, 1, 0.4, 150], ['Zucchini', 19, 1.6, 2, 0.4, 150], ['Champignons', 22, 3, 0.6, 0.3, 100], ['Blumenkohl', 25, 2, 3, 0.3, 150], ['Grüne Bohnen', 31, 2, 4, 0.2, 150],
  ['Erbsen', 80, 5.5, 11, 0.5, 100], ['Mais (Dose)', 85, 3, 15, 1.5, 100], ['Gemischter Salat', 17, 1.3, 2, 0.2, 100], ['Zwiebel', 40, 1.2, 8, 0.2, 50], ['Avocado', 160, 2, 2, 15, 80],
  // Obst
  ['Apfel', 55, 0.3, 12, 0.2, 180], ['Banane', 93, 1.1, 21, 0.2, 120], ['Orange', 47, 0.9, 9, 0.2, 180], ['Erdbeeren', 33, 0.8, 6, 0.4, 150], ['Heidelbeeren', 45, 0.7, 8, 0.6, 125],
  ['Weintrauben', 70, 0.7, 16, 0.3, 150], ['Mango', 62, 0.6, 13, 0.4, 150], ['Ananas', 55, 0.5, 12, 0.2, 150], ['Kiwi', 55, 1, 10, 0.6, 75], ['Wassermelone', 38, 0.6, 8, 0.2, 250],
  ['Datteln (getrocknet)', 290, 2, 66, 0.5, 30], ['Rosinen', 310, 2.5, 70, 0.6, 30], ['Apfelmus', 80, 0.2, 18, 0.2, 100],
  // Fette, Nüsse, Saucen
  ['Olivenöl', 884, 0, 0, 100, 10], ['Rapsöl', 884, 0, 0, 100, 10], ['Erdnussbutter', 600, 25, 12, 50, 20], ['Mandeln', 600, 21, 5, 53, 30], ['Walnüsse', 690, 15, 6, 65, 30],
  ['Cashews', 580, 18, 27, 44, 30], ['Erdnüsse (geröstet)', 600, 26, 10, 50, 30], ['Chiasamen', 440, 17, 4, 31, 15], ['Leinsamen', 490, 22, 0, 37, 15],
  ['Ketchup', 105, 1.5, 24, 0.2, 20], ['Mayonnaise', 700, 1, 2, 77, 15], ['Senf', 90, 6, 6, 4, 10], ['Pesto', 450, 5, 6, 45, 20], ['Tomatensauce', 60, 1.5, 9, 1.5, 125],
  ['Honig', 305, 0.4, 75, 0, 15], ['Marmelade', 250, 0.4, 60, 0.2, 20], ['Nuss-Nougat-Creme', 540, 6, 57, 31, 20], ['Zucker', 400, 0, 100, 0, 5],
  // Fertiggerichte, Fast Food
  ['Pizza Margherita', 250, 10, 30, 9, 350], ['Pizza Salami', 270, 11, 29, 12, 350], ['Döner Kebab (komplett)', 215, 12, 20, 10, 350], ['Burger (Cheeseburger)', 260, 13, 27, 11, 120],
  ['Currywurst mit Pommes', 240, 8, 22, 13, 400], ['Lasagne', 150, 8, 13, 7, 400], ['Spaghetti Bolognese', 140, 7, 16, 5, 400], ['Chili con Carne', 110, 8, 9, 4.5, 400],
  ['Sushi (gemischt)', 150, 5.5, 28, 1.5, 250], ['Gebratener Reis mit Hähnchen', 165, 8, 22, 5, 400], ['Linsensuppe', 75, 4.5, 10, 1.5, 400], ['Caesar Salad mit Hähnchen', 130, 9, 5, 8, 350],
  ['Falafel', 330, 13, 32, 17, 100], ['Belegtes Brötchen (Käse)', 260, 11, 30, 10, 130], ['Croissant', 410, 8, 45, 21, 60], ['Pfannkuchen', 200, 6.5, 26, 7.5, 150],
  // Snacks, Süßes
  ['Schokolade (Vollmilch)', 535, 7, 57, 30, 25], ['Zartbitterschokolade 70 %', 580, 8, 35, 43, 25], ['Gummibärchen', 345, 7, 77, 0.5, 30], ['Chips', 535, 6, 50, 34, 40],
  ['Salzstangen', 385, 10, 76, 4, 30], ['Kekse (Butterkeks)', 440, 8, 73, 12, 25], ['Kuchen (Rührkuchen)', 390, 5.5, 50, 19, 80], ['Eis (Vanille)', 200, 3.5, 23, 11, 75],
  ['Popcorn (gesalzen)', 480, 9, 55, 24, 30], ['Studentenfutter', 480, 13, 40, 30, 30],
  // Getränke
  ['Orangensaft', 45, 0.7, 9, 0.2, 250], ['Apfelschorle', 25, 0.1, 6, 0, 330], ['Cola', 42, 0, 10.6, 0, 330], ['Cola Zero', 0.3, 0, 0, 0, 330], ['Energy Drink', 46, 0, 11, 0, 250],
  ['Bier', 43, 0.5, 3, 0, 500], ['Wein (trocken)', 70, 0.1, 0.5, 0, 150], ['Cappuccino', 40, 2.2, 3.5, 2, 200], ['Latte Macchiato', 55, 3, 5, 2.5, 300], ['Proteinshake (mit Wasser)', 38, 7.8, 0.7, 0.5, 300],
);
