# Recipe normalisation rules (meal-planner → Mealie)

Family: 2 adults, a 4-year-old and a 1-year-old. Everyone eats the same dish; the toddler's portion is adapted at the end. All recipe content is in **Spanish**.

## Output format
Produce a JSON array of recipes, in exactly this shape:

```json
{
  "name": "Merluza al horno con patatas",
  "description": "1–2 frases en español.",
  "servings": 4,
  "categories": ["plato-principal"],
  "tags": ["pescado", "apto-bebe"],
  "extras": {
    "fridge_days": 2,
    "freezable": false,
    "freezer_months": 0,
    "toddler_notes": "Apartar su ración antes de salar; desmenuzar y revisar espinas."
  },
  "ingredients": [
    {"quantity": 600, "unit": "g", "food": "merluza", "note": "en lomos", "text": "600 g de lomos de merluza"},
    {"quantity": 2, "unit": null, "food": "patata", "foodPlural": "patatas", "note": "medianas", "text": "2 patatas medianas"},
    {"quantity": 10, "unit": "loncha", "unitPlural": "lonchas", "food": "jamón serrano", "note": "", "text": "10 lonchas de jamón serrano"},
    {"quantity": null, "unit": null, "food": "sal", "note": "al gusto", "text": "Sal"}
  ],
  "steps": ["Paso 1 …", "Paso 2 …"],
  "source": "https://… (only the URL of the page the recipe was taken from, or 'Guía Batch Cooking (PDF), p. N')",
  "sourceNote": "versión Mycook estándar; adaptado: sin panceta (optional: variant or adaptation)",
  "image": "https://…/photo.jpg (direct image URL, jpg/png/webp, of this dish)"
}
```

## Field rules
- **servings:** the number of standard adult portions the quantities produce. Keep the source's number.
- **categories:** `["plato-principal"]` for main dishes (the only ones the planner plans). Other recipes use one of `desayuno`, `postre`, `snack`, `guarnicion`, `base`, `salsa`.
- **tags:** pick from exactly `legumbre`, `pescado`, `pescado-azul`, `huevo`, `carne`, `carne-blanca`, `apto-bebe`, `bajo-en-sal`, plus the optional appliance tags `crock-pot` and `mycook`.
  - The main protein decides the tag.
  - Oily fish (salmon, sardine, mackerel, anchovy, fresh tuna (bonito), trout) gets **both** `pescado` and `pescado-azul`.
  - Chicken, turkey and rabbit get **both** `carne` and `carne-blanca`.
  - `apto-bebe` marks recipes that can be adapted for a 1-year-old and follow the safety rules below. Only those are planned automatically by the planner.
  - Recipes that are not toddler-safe are allowed (to grow the general library): omit `apto-bebe`; `toddler_notes` may be empty. Red meat uses `carne` without `carne-blanca`.
  - `bajo-en-sal` marks low-salt main dishes, for the planner's "Bajas en sal" requirement. See "Low salt" below.
- **Ingredients:**
  - `food` is the canonical Spanish name: **singular, lowercase, no "de"** ("cebolla", "zanahoria", "lenteja pardina", "aceite de oliva virgen extra", "tomate triturado").
  - Use the same name for the same food across recipes, so the shopping list adds them up.
  - `unit` is the measure, singular: `g`, `kg`, `ml`, `L`, `cucharada`, `cucharadita`, `pizca`, or a counted unit already in Mealie (`diente`, `lata`, `manojo`, `rama`, `hoja`, `loncha`, `sobre`, `taza`, `vaso`, `tallo`, `trozo`, `rodaja`, `filete`, `lomo`, `cabeza`, `puñado`, `gota`, `onza`…). Use `null` only for whole pieces of the food ("2 zanahorias" → quantity 2, unit null, food "zanahoria").
  - The measure always goes in `unit`, never in `note`: "10 lonchas de jamón serrano" is unit `loncha`, not unit `null` with note "en lonchas". `note` keeps only size and preparation ("pequeño, picado").
  - When the measure names a different cut or product, change the food instead: "4 alitas de pollo" is food "alita de pollo", not "pollo troceado" with note "alitas".
  - `foodPlural` and `unitPlural` give the plural name ("cebollas", "lonchas"). Set `foodPlural` for every food counted in pieces and `unitPlural` for every counted unit; the planner and Mealie show them when the quantity is above 1. They are required when the food or unit is new, and the loader also fills them in on existing ones that lack them. Measured foods ("arroz", "harina de trigo") need no plural.
  - `quantity` is a number, or `null` for "al gusto".
  - `text` is the original line.
- **steps:** clear, numbered-free sentences. Rewrite them in new wording and keep them concise. Never copy long passages verbatim.
- **extras:**
  - `fridge_days`: realistic days the cooked dish keeps in the fridge. Stews and legumes 3–4, cooked fish 1–2, tortilla 1–2, chicken 3.
  - `freezable`: true only if it freezes well once cooked. Stews, legumes, meatballs and sauces are true. Dishes with potato chunks, tortillas and battered fish are false.
  - `freezer_months`: usually 3, and 0 if not freezable.
  - `toddler_notes`: one practical sentence for the 1-year-old, e.g. "Apartar antes de salar", texture (chafar/desmenuzar), bones, whole legumes to squash.

## Safety for the children (Spanish AESAN guidance) — required for `apto-bebe`
Exclude these:
- swordfish, bluefin tuna, shark and pike (mercury, under 10 years);
- raw or undercooked egg;
- honey;
- whole nuts;
- added sugar as a main element;
- very spicy dishes;
- raw sprouts.

Keep salt to "al gusto, after setting the toddler's portion aside".

## Low salt — required for `bajo-en-sal`
Tag a main dish `bajo-en-sal` only if none of its ingredients is:
- stock cubes or ready-made stock (caldo en pastilla, caldo preparado); homemade or unspecified stock is fine;
- soy, tamari, Worcestershire, oyster or fish sauce, miso, kimchi, gochujang, sriracha, barbecue sauce, ketchup or chipotle;
- cured meats (jamón, chorizo, beicon, panceta, lacón, salchicha, morcilla, sobrasada) or pâté;
- cured or soft cheese (curado, parmesano, manchego, feta, azul, tierno, de cabra tierno, rallado, en lonchas, quesitos); fresh cheese (Burgos, requesón, queso fresco batido) is fine;
- canned or smoked fish (atún or bonito en conserva or en aceite, anchoas, salmón ahumado) or desalted salt cod;
- olives, capers, gherkins, piquillo peppers in a can, canned cream soup, tomate frito or pan rallado.

Rinsed canned pulses, canned crushed tomato and a little mustard are fine. Salt must be "al gusto" or a pinch, never measured in teaspoons or tablespoons.

## Sources
- Prefer reputable Spanish sites with complete recipes: consumer.es, directoalpaladar.com, elcorteingles.es/aptc, vitonica.com, publico.es/culturas/recetas, recetasderechupete.com, hogarmania.com.
- Local books (batch cooking guide, Futurlife21 books, Taurus MyCook ebooks), only free or purchased official copies, read with python pypdf (`python3 -I`). Never download pirated books.
- Always record `source`: a bare URL, nothing after it, or a book reference. Remarks about the variant or the adaptation go in `sourceNote`, which the loader saves as a recipe note titled «Origen».

## Image (required)
- `image` may also be a path relative to the batch file (e.g. `img/receta.jpg`) for photos extracted from a local book; the loader uploads the file.
- `image` must be a **direct image URL** (it ends in, or serves, jpg, png or webp) that shows the dish.
- Prefer the source page's main photo (`og:image`).
- For PDF recipes, use the photo of an equivalent dish on a reputable recipe site.
- Check that it responds with HTTP 200 and an image content type: `curl -sI URL`.

## Appliance recipes (tags `crock-pot`, `mycook`)
The family owns a **Crock-Pot slow cooker (4.7 L)** and a **Taurus MyCook Easy** (a food processor that cooks, similar to a Thermomix).
- An appliance recipe adds the tag `crock-pot` or `mycook`, on top of its protein tags.
- Its steps are written for that appliance:
  - Crock-Pot: LOW/HIGH and hours; total contents at most about 3.5 L.
  - MyCook: temperature, time, speed, reverse (giro inverso) and the butterfly accessory (mariposa) when needed.
- Mention the appliance in the name, e.g. "Lentejas a la Crock-Pot".

## Appliance sources
- MyCook (family model: **MyCook Easy**): https://mycook.es/ (official Taurus recipes). Pages are JavaScript-rendered: read them with `node tools/recipes/fetch-page.mjs <url> "Mycook estándar"`, which renders the page headlessly, selects the variant and prints the text and `og:image`. Use the "Mycook estándar" variant (non-connected models such as the Easy) when offered, otherwise the published one and say which in `sourceNote`. Keep machine settings exactly as published.
- Crock-Pot: https://www.crockpot.com.es/recetas/, https://www.crockpotting.es/p/indice and https://www.directoalpaladar.com/recetario/14-recetas-crock-pot-para-comer-bien-esclavizarse-cocina. Others are fine if they are reputable.
- Mark a recipe adapted from its source in `sourceNote` ("adaptado: …", saying what changed).
