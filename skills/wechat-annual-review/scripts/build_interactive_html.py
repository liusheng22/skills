"""Pack a review, artwork, print renderer and editing controls into a file:// page."""
import argparse
from base64 import b64encode
import hashlib
import json
from pathlib import Path
import sys

sys.dont_write_bytecode = True
from review import clean, configure, defaults, THEMES
from frames import shared_script, payload_json

HERE = Path(__file__).parent


def build(args, parser):
    assets = {}
    d = clean(args.review, images=assets)
    v = defaults(d)
    variants = configure(parser, args, d, v)
    images = {}
    for src, data in assets.items():
        ext = src.split(".")[-1].replace("jpg", "jpeg")
        images[src] = "data:image/" + ext + ";base64," + b64encode(data).decode("ascii")
    payload = payload_json(d, v, images, variants)
    css = (HERE / "reader.css").read_text(encoding="utf-8")
    js = ('"use strict";\nconst payload=JSON.parse(document.getElementById("review").textContent);\n'
          + shared_script() + (HERE / "reader.js").read_text(encoding="utf-8"))

    def digest(body):
        return "'sha256-" + b64encode(hashlib.sha256(body.encode()).digest()).decode() + "'"

    policy = ("default-src 'none'; base-uri 'none'; object-src 'none'; form-action 'none'; "
              "connect-src 'none'; img-src data:; style-src " + digest(css) + "; script-src " + digest(js))
    page = (HERE / "reader.html").read_text(encoding="utf-8")
    return (page.replace("%CSP%", policy).replace("%YEAR%", str(d["year"])).replace("%CSS%", css)
            .replace("%JS%", js).replace("%PAYLOAD%", payload))


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--review",type=Path,required=True)
    p.add_argument("--output",type=Path,required=True)
    p.add_argument("--mode",choices=("personal","group","owner"))
    p.add_argument("--copy-json",type=Path)
    p.add_argument("--names",type=Path)
    p.add_argument("--anonymous",action="store_true")
    p.add_argument("--owner-edition",action="store_true")
    p.add_argument("--theme",choices=THEMES)
    p.add_argument("--swap-sticker",nargs=2)
    p.add_argument("--set-var",action="append",default=[])
    args = p.parse_args()
    html = build(args,p)
    args.output.parent.mkdir(parents=True,exist_ok=True)
    args.output.write_text(html,encoding="utf-8")


if __name__ == "__main__":
    main()
