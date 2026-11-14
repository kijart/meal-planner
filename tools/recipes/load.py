"""Load a batch of normalised recipes into Mealie. See README.md."""
import json, os, sys, urllib.request, urllib.error, re, unicodedata

BASE = os.environ["MEALIE_URL"].rstrip("/")
TOKEN = os.environ["MEALIE_TOKEN"]
FORCE_IMAGES = os.environ.get("FORCE_IMAGES") == "1"


def call(method, path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, method=method)
    req.add_header("Authorization", f"Bearer {TOKEN}")
    req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            raw = r.read()
            return json.loads(raw) if raw else None
    except urllib.error.HTTPError as e:
        raise SystemExit(f"{method} {path} -> {e.code}: {e.read()[:400]!r}")


def slugify(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def index(path):
    return {x["name"].lower(): x for x in call("GET", f"{path}?perPage=-1")["items"]}


def ensure(cache, path, name, extra=None):
    key = name.lower()
    if key not in cache:
        cache[key] = call("POST", path, {"name": name, **(extra or {})})
    return cache[key]


def main(file):
    recipes = json.load(open(file, encoding="utf-8"))
    tags, cats = index("/api/organizers/tags"), index("/api/organizers/categories")
    foods, units = index("/api/foods"), index("/api/units")
    existing = {x["slug"] for x in call("GET", "/api/recipes?perPage=-1")["items"]}

    for r in recipes:
        slug = slugify(r["name"])
        if slug not in existing:
            slug = call("POST", "/api/recipes", {"name": r["name"]})
        full = call("GET", f"/api/recipes/{slug}")
        ingredients = []
        for i in r["ingredients"]:
            food = ensure(foods, "/api/foods", i["food"]) if i.get("food") else None
            unit = ensure(units, "/api/units", i["unit"], {"abbreviation": i["unit"]}) if i.get("unit") else None
            ingredients.append({
                "quantity": i.get("quantity") or 0,
                "unit": {"id": unit["id"], "name": unit["name"]} if unit else None,
                "food": {"id": food["id"], "name": food["name"]} if food else None,
                "note": i.get("note", ""),
                "originalText": i.get("text", ""),
                "display": "",
            })
        full.update({
            "description": r.get("description", ""),
            "recipeServings": r["servings"],
            "recipeYieldQuantity": 0,
            "recipeYield": "",
            "orgURL": r.get("source"),
            "recipeCategory": [ensure(cats, "/api/organizers/categories", c) for c in r["categories"]],
            "tags": [ensure(tags, "/api/organizers/tags", t) for t in r["tags"]],
            "recipeIngredient": ingredients,
            "recipeInstructions": [{"text": s, "title": "", "ingredientReferences": []} for s in r["steps"]],
            "extras": {k: str(v).lower() if isinstance(v, bool) else str(v) for k, v in r["extras"].items()},
        })
        full["settings"] = {**(full.get("settings") or {}), "disableAmount": False}
        call("PUT", f"/api/recipes/{slug}", full)
        if r.get("image") and (FORCE_IMAGES or not full.get("image")):
            try:
                call("POST", f"/api/recipes/{slug}/image", {"url": r["image"]})
            except SystemExit as e:
                print("  image failed:", e)
        print("ok", slug)


if __name__ == "__main__":
    main(sys.argv[1])
