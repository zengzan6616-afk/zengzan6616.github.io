"""为作品图生成列表/首屏用的响应式缩略图（480w / 960w WebP）。

原作保留在 portfolio-images/，只在打开大图时加载，兼顾首屏体积与放大清晰度。
"""
import json
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "portfolio-data.json"
OUT = ROOT / "portfolio-thumbs"
WIDTHS = (480, 960)


def variants(src):
    if not src or not src.startswith("portfolio-images/"):
        return []
    source = ROOT / src
    if not source.exists():
        return []
    base = Path(src).stem
    made = []
    with Image.open(source) as image:
        frame = image.convert("RGB")
        for width in WIDTHS:
            if frame.width <= width:
                continue
            height = max(1, round(frame.height * width / frame.width))
            copy = frame.resize((width, height), Image.LANCZOS)
            OUT.mkdir(exist_ok=True)
            target = OUT / f"{base}-{width}.webp"
            copy.save(target, "WEBP", quality=80, method=6)
            made.append(target)
    return made


def main():
    data = json.loads(DATA.read_text(encoding="utf-8"))
    sources = []
    for group in ("hero", "tiles"):
        for card in data.get(group, []):
            if card.get("src"):
                sources.append(card["src"])
    unique = sorted(set(sources))
    made = 0
    for src in unique:
        made += len(variants(src))
    total = sum(file.stat().st_size for file in OUT.glob("*.webp"))
    print(json.dumps({"works": len(unique), "files": made, "megabytes": round(total / 1048576, 2)}, ensure_ascii=False))


if __name__ == "__main__":
    sys.exit(main())
