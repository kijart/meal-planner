"""Load a batch of normalised recipes into Mealie. See README.md."""
import json, os, sys, urllib.request, urllib.error, re, unicodedata, uuid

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


def upload_image(slug, path):
    boundary = uuid.uuid4().hex
    ext = os.path.splitext(path)[1].lstrip(".").lower() or "jpg"
    with open(path, "rb") as f:
        data = f.read()
    body = (
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"extension\"\r\n\r\n{ext}\r\n"
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"image\"; filename=\"image.{ext}\"\r\n"
        f"Content-Type: application/octet-stream\r\n\r\n"
    ).encode() + data + f"\r\n--{boundary}--\r\n".encode()
    req = urllib.request.Request(f"{BASE}/api/recipes/{slug}/image", data=body, method="PUT")
    req.add_header("Authorization", f"Bearer {TOKEN}")
    req.add_header("Content-Type", f"multipart/form-data; boundary={boundary}")
    urllib.request.urlopen(req, timeout=60).read()


def slugify(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def index(path):
    return {x["name"].lower(): x for x in call("GET", f"{path}?perPage=-1")["items"]}


def ensure(cache, path, name, extra=None, plural=None):
    key = name.lower()
    if key not in cache:
        cache[key] = call("POST", path, {"name": name, "pluralName": plural, **(extra or {})})
    elif plural and not cache[key].get("pluralName"):
        cache[key] = call("PUT", f"{path}/{cache[key]['id']}", {**cache[key], "pluralName": plural})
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
            food = ensure(foods, "/api/foods", i["food"], plural=i.get("foodPlural")) if i.get("food") else None
            unit = (
                ensure(units, "/api/units", i["unit"], {"abbreviation": i["unit"]}, i.get("unitPlural"))
                if i.get("unit")
                else None
            )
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
            "notes": [n for n in full.get("notes") or [] if n.get("title") != "Origen"]
            + ([{"title": "Origen", "text": r["sourceNote"]}] if r.get("sourceNote") else []),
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
                if r["image"].startswith("http"):
                    call("POST", f"/api/recipes/{slug}/image", {"url": r["image"]})
                else:
                    upload_image(slug, os.path.join(os.path.dirname(os.path.abspath(file)), r["image"]))
            except (SystemExit, OSError, urllib.error.URLError) as e:
                print("  image failed:", e)
        print("ok", slug)


if __name__ == "__main__":
    main(sys.argv[1])
