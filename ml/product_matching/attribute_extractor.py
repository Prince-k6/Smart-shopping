"""Stage 2: Rule-based structured attribute extraction for product matching."""

import re
from dataclasses import dataclass, field
from typing import Optional

from ml.product_matching.normalizer import BRAND_ALIASES, normalize_text

KNOWN_BRANDS = sorted(set(BRAND_ALIASES.values()) | {
    "apple", "samsung", "oneplus", "xiaomi", "poco", "realme", "vivo", "oppo",
    "nothing", "motorola", "google", "sony", "jbl", "boat", "bose", "sennheiser",
    "lg", "whirlpool", "bosch", "ifb", "hp", "dell", "lenovo", "asus", "acer",
    "amul", "nestle", "tata", "britannia", "aashirvaad", "fortune", "surf excel",
    "mother dairy", "cadbury", "dabur", "himalaya", "nivea", "philips",
})

# Order matters: longer multi-word tiers checked first
VARIANT_TIERS = [
    "pro max",
    "pro plus",
    "ultra",
    "pro",
    "max",
    "plus",
    "mini",
    "lite",
    "air",
    "neo",
    "fe",
    "se",
    "gt",
]

COLOR_MAP: dict[str, str] = {
    "onyx black": "black",
    "phantom black": "black",
    "midnight black": "black",
    "obsidian": "black",
    "graphite": "black",
    "space black": "black",
    "titanium black": "black",
    "black": "black",
    "midnight": "black",
    "starlight": "white",
    "marble gray": "gray",
    "titanium gray": "gray",
    "space gray": "gray",
    "space grey": "gray",
    "gray": "gray",
    "grey": "gray",
    "silver": "silver",
    "white": "white",
    "glacier white": "white",
    "blue": "blue",
    "cobalt violet": "violet",
    "violet": "violet",
    "purple": "purple",
    "green": "green",
    "emerald": "green",
    "gold": "gold",
    "pink": "pink",
    "yellow": "yellow",
    "amber yellow": "yellow",
    "red": "red",
    "orange": "orange",
    "titanium": "titanium",
}


@dataclass
class ExtractedAttributes:
    normalized_title: str
    brand: Optional[str] = None
    model: Optional[str] = None
    model_number: Optional[str] = None
    generation_tokens: tuple[str, ...] = field(default_factory=tuple)
    storage_gb: Optional[int] = None
    ram_gb: Optional[int] = None
    pack_size: Optional[str] = None
    color: Optional[str] = None
    variant_tiers: tuple[str, ...] = field(default_factory=tuple)
    connectivity: Optional[str] = None
    gtin: Optional[str] = None

    def to_dict(self) -> dict:
        return {
            "normalized_title": self.normalized_title,
            "brand": self.brand,
            "model": self.model,
            "model_number": self.model_number,
            "generation_tokens": list(self.generation_tokens),
            "storage_gb": self.storage_gb,
            "ram_gb": self.ram_gb,
            "pack_size": self.pack_size,
            "color": self.color,
            "variant_tiers": list(self.variant_tiers),
            "connectivity": self.connectivity,
            "gtin": self.gtin,
        }


def extract_attributes(
    title: str,
    explicit_brand: Optional[str] = None,
    explicit_model: Optional[str] = None,
    explicit_variant: Optional[str] = None,
    explicit_gtin: Optional[str] = None,
) -> ExtractedAttributes:
    combined = " ".join(part for part in [title, explicit_variant or ""] if part)
    norm = normalize_text(combined, remove_noise=False)

    # 1. Brand
    brand: Optional[str] = None
    if explicit_brand:
        eb = normalize_text(explicit_brand)
        brand = BRAND_ALIASES.get(eb, eb)
    if not brand:
        for b in sorted(KNOWN_BRANDS, key=len, reverse=True):
            if re.search(rf"\b{re.escape(b)}\b", norm):
                brand = b
                break

    # 2. RAM and Storage
    ram_gb: Optional[int] = None
    storage_gb: Optional[int] = None

    ram_match = re.search(r"\b(\d{1,2})gb\s*(?:ram|memory)\b", norm)
    if ram_match:
        ram_gb = int(ram_match.group(1))

    gb_values = [int(m.group(1)) for m in re.finditer(r"\b(\d{1,4})gb\b", norm)]
    for val in gb_values:
        if ram_gb is not None and val == ram_gb:
            continue
        if val in {32, 64, 128, 256, 512, 1024, 2048}:
            storage_gb = val
            break
    if storage_gb is None and gb_values:
        # Distinguish likely RAM (<= 24GB) vs storage (>= 32GB)
        high_vals = [v for v in gb_values if v >= 32]
        low_vals = [v for v in gb_values if v <= 24]
        if high_vals:
            storage_gb = high_vals[0]
        if ram_gb is None and low_vals:
            ram_gb = low_vals[0]

    # 3. Pack size / weight / volume / screen size
    pack_size: Optional[str] = None
    pack_match = re.search(r"\b(\d+(?:\.\d+)?(?:g|ml|inch))\b", norm)
    if pack_match:
        pack_size = pack_match.group(1)

    # 4. Color
    color: Optional[str] = None
    for shade in sorted(COLOR_MAP.keys(), key=len, reverse=True):
        if re.search(rf"\b{re.escape(shade)}\b", norm):
            color = COLOR_MAP[shade]
            break

    # 5. Variant tiers (Pro, Pro Max, Plus, Ultra, FE, Lite, Mini, etc.)
    found_tiers: list[str] = []
    padded = f" {norm} "
    remaining = padded
    for tier in VARIANT_TIERS:
        pattern = rf"\b{re.escape(tier)}\b"
        if re.search(pattern, remaining):
            found_tiers.append(tier)
            remaining = re.sub(pattern, " ", remaining)

    # 6. Connectivity (5G / 4G)
    connectivity: Optional[str] = None
    if re.search(r"\b5g\b", norm):
        connectivity = "5g"
    elif re.search(r"\b4g\b", norm):
        connectivity = "4g"

    # 7. Model number (alphanumeric codes like SM-S921B, WH-1000XM5, A2894, MLY33HN)
    model_number: Optional[str] = None
    for tok in norm.split():
        if re.match(r"^(?=.*[a-z])(?=.*\d)[a-z0-9-]{4,}$", tok) and not re.match(
            r"^\d+(?:gb|mb|g|ml|inch)$", tok
        ) and tok not in {"5g", "4g"}:
            model_number = tok
            break

    # 8. Generation / series tokens (e.g., s24, 15, xm5, m3, gen2)
    gen_tokens: list[str] = []
    # Match model series identifiers such as s24, a55, 15, m3, xm5, watch6
    for m in re.finditer(r"\b(?:[a-z]{1,4}\d{1,3}[a-z]?|\d{1,2})\b", norm):
        tok = m.group(0)
        if tok in {"5g", "4g"}:
            continue
        if ram_gb is not None and tok == str(ram_gb):
            continue
        if storage_gb is not None and tok == str(storage_gb):
            continue
        gen_tokens.append(tok)

    # Deduplicate while preserving order
    seen: set[str] = set()
    unique_gens = tuple(t for t in gen_tokens if not (t in seen or seen.add(t)))

    model_str = explicit_model
    if not model_str:
        # Build clean model signature from normalized title minus brand/color/storage
        model_tokens = [
            t
            for t in norm.split()
            if t != brand
            and not re.match(r"^\d+(?:gb|mb|g|ml|inch)$", t)
            and t not in {"ram", "5g", "4g"}
            and t != color
        ]
        model_str = " ".join(model_tokens[:6]) if model_tokens else None

    gtin = explicit_gtin
    if not gtin:
        gtin_match = re.search(r"\b(\d{8}|\d{12}|\d{13}|\d{14})\b", norm)
        if gtin_match:
            gtin = gtin_match.group(1)

    return ExtractedAttributes(
        normalized_title=norm,
        brand=brand,
        model=model_str,
        model_number=model_number,
        generation_tokens=unique_gens,
        storage_gb=storage_gb,
        ram_gb=ram_gb,
        pack_size=pack_size,
        color=color,
        variant_tiers=tuple(sorted(set(found_tiers))),
        connectivity=connectivity,
        gtin=gtin,
    )
