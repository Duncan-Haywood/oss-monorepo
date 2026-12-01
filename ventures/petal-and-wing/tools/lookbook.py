#!/usr/bin/env python3
"""AI lookbook images with Amazon Bedrock (Nova Canvas). Every image is an AI visualisation, not a photo.

  lookbook.py prompts [ids...]                 print the prompts (no API calls)
  lookbook.py product [ids...]                 studio product shot, guided by the front flat (CANNY_EDGE)
  lookbook.py model [ids...]                   editorial shot of a model wearing the piece
  lookbook.py tryon <person.jpg> <id> [image]  put a piece's product image onto a photo of a person

Auth: a Bedrock API key sent as "Authorization: Bearer ..." (in this cloud session the network
proxy injects it; locally set AWS_BEARER_TOKEN_BEDROCK). Region: BEDROCK_REGION (default us-east-1).
Images go to out/lookbook/<id>-<kind>.png with a manifest.json recording prompt, seed and model.
"""
import base64, json, os, subprocess, sys, urllib.request, urllib.error
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import wardrobe as W

MODEL = os.environ.get("NOVA_MODEL", "amazon.nova-canvas-v1:0")
REGION = os.environ.get("BEDROCK_REGION", "us-east-1")
URL = f"https://bedrock-runtime.{REGION}.amazonaws.com/model/{MODEL}/invoke"
OUT = W.OUT / "lookbook"
NEG = "text, watermark, logo, monogram, brand name, signature, blurry, deformed hands, extra fingers, extra limbs, distorted face, cropped head, low quality"

SETTING = {
    "evening": "in a softly lit grand salon with candlelight", "cocktail": "at an elegant evening terrace at dusk",
    "day": "on a sunlit Parisian street", "work": "in a bright minimalist gallery", "travel": "in a quiet airport lounge with natural light",
    "resort": "on a whitewashed terrace above the sea", "lounge": "in a serene bedroom with linen and morning light", "active": "in a bright studio",
}
FRAMING = {"shoe": "close-up of feet and lower legs wearing the shoes, styled", "bag": "model holding the bag, framed from shoulders to hips",
           "accessory": "close-up styled detail shot"}


def _short(s, n):
    s = " ".join(s.split())
    return s if len(s) <= n else s[: n - 1].rsplit(" ", 1)[0] + "…"


def piece_text(p, colour=None):
    m = p["materials"][0]
    colour = colour or (p.get("colourways") or ["neutral"])[0]
    details = "; ".join(p["design_details"][:3])
    return f"{p['name']} in {colour} {m['name'].lower()} ({m['composition']}). {_short(p['description'], 260)} Details: {_short(details, 260)}."


def prompt(p, kind, colour=None):
    if kind == "product":
        t = f"Professional e-commerce studio photograph on an invisible mannequin, pure white background, soft even light, sharp fabric texture. {piece_text(p, colour)}"
    else:
        occ = (p.get("occasion") or ["day"])[0]
        frame = FRAMING.get(p["category"], "full-length fashion editorial photograph of a woman wearing it, whole garment visible")
        t = f"High-end fashion lookbook photograph, {frame}, {SETTING.get(occ, 'in a bright studio')}, natural pose, 85mm lens, realistic fabric drape. {piece_text(p, colour)}"
    return _short(t, 1000)


def _post(body):
    req = urllib.request.Request(URL, data=json.dumps(body).encode(), method="POST",
                                 headers={"Content-Type": "application/json", "Accept": "application/json"})
    tok = os.environ.get("AWS_BEARER_TOKEN_BEDROCK")
    if tok:
        req.add_header("Authorization", "Bearer " + tok)
    try:
        with urllib.request.urlopen(req, timeout=180) as r:
            res = json.loads(r.read())
    except urllib.error.HTTPError as e:
        raise SystemExit(f"Bedrock HTTP {e.code}: {e.read().decode()[:500]}")
    if res.get("error"):
        raise SystemExit(f"Bedrock error: {res['error']}")
    return [base64.b64decode(i) for i in res["images"]]


def flat_png(p, w, h):
    """Rasterise the front flat to PNG at w x h (white background) for edge conditioning."""
    d = OUT / "cond"; d.mkdir(parents=True, exist_ok=True)
    svg = d / f"{p['id']}.svg"; png = d / f"{p['id']}.png"
    svg.write_text(p["flats"]["front"])
    js = (f"const {{chromium}}=require(require('module').createRequire(process.execPath).resolve('playwright'));"
          f"(async()=>{{const b=await chromium.launch();const pg=await b.newPage({{viewport:{{width:{w},height:{h}}}}});"
          f"await pg.setContent(`<body style=\"margin:0;background:#fff;display:flex;align-items:center;justify-content:center;height:{h}px\">`+require('fs').readFileSync({json.dumps(str(svg))},'utf8').replace('<svg','<svg style=\"height:{int(h*0.92)}px;width:auto\"')+'</body>');"
          f"await pg.screenshot({{path:{json.dumps(str(png))}}});await b.close()}})()")
    subprocess.run(["node", "-e", js], check=True)
    return base64.b64encode(png.read_bytes()).decode()


def record(entry):
    mf = OUT / "manifest.json"
    data = json.loads(mf.read_text()) if mf.exists() else {}
    data[entry["file"]] = entry
    mf.write_text(json.dumps(data, indent=1))


def generate(ids, kind, seed=7):
    OUT.mkdir(parents=True, exist_ok=True)
    w, h = (768, 1152)
    for p in W.load(ids):
        t = prompt(p, kind)
        params = {"text": t, "negativeText": NEG}
        if kind == "product":
            params.update(conditionImage=flat_png(p, w, h), controlMode="CANNY_EDGE", controlStrength=0.45)
        body = {"taskType": "TEXT_IMAGE", "textToImageParams": params,
                "imageGenerationConfig": {"numberOfImages": 1, "width": w, "height": h, "cfgScale": 6.5, "seed": seed, "quality": "premium"}}
        img = _post(body)[0]
        f = OUT / f"{p['id']}-{kind}.png"; f.write_bytes(img)
        record({"file": f.name, "piece": p["id"], "kind": kind, "model": MODEL, "seed": seed, "prompt": t, "ai_generated": True})
        print("wrote", f)


GARMENT_CLASS = {"dress": "FULL_BODY", "top": "UPPER_BODY", "knit": "UPPER_BODY", "outerwear": "UPPER_BODY", "suit": "UPPER_BODY",
                 "trouser": "LOWER_BODY", "skirt": "LOWER_BODY", "lounge": "FULL_BODY", "swim": "FULL_BODY", "shoe": "FOOTWEAR"}


def tryon(person, pid, garment=None):
    p = W.load([pid])[0]
    gc = GARMENT_CLASS.get(p["category"])
    if not gc:
        raise SystemExit(f"try-on supports garments and shoes, not {p['category']}")
    garment = Path(garment) if garment else OUT / f"{pid}-product.png"
    if not garment.exists():
        raise SystemExit(f"no garment image {garment}; run: lookbook.py product {pid}")
    b64 = lambda f: base64.b64encode(Path(f).read_bytes()).decode()
    body = {"taskType": "VIRTUAL_TRY_ON",
            "virtualTryOnParams": {"sourceImage": b64(person), "referenceImage": b64(garment),
                                   "maskType": "GARMENT", "garmentBasedMask": {"garmentClass": gc}},
            "imageGenerationConfig": {"numberOfImages": 1, "quality": "premium"}}
    img = _post(body)[0]
    f = OUT / f"tryon-{Path(person).stem}-{pid}.png"; f.write_bytes(img)
    record({"file": f.name, "piece": pid, "kind": "tryon", "model": MODEL, "person": Path(person).name, "ai_generated": True})
    print("wrote", f)


if __name__ == "__main__":
    cmd, *a = sys.argv[1:] or ["prompts"]
    if cmd == "prompts":
        for p in W.load(a):
            print(f"## {p['id']}\nproduct: {prompt(p, 'product')}\nmodel:   {prompt(p, 'model')}\n")
    elif cmd in ("product", "model"):
        generate(a, cmd)
    elif cmd == "tryon":
        tryon(*a)
    else:
        print(__doc__)
