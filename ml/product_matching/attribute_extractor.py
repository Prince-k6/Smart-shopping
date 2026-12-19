"""Stage 2: Rule-based structured attribute extraction for product matching."""

import re
from dataclasses import dataclass, field
from typing import Optional

from ml.product_matching.normalizer import BRAND_ALIASES, normalize_text

KNOWN_BRANDS = sorted(set(BRAND_ALIASES.values()) | {
    "apple", "samsung", "oneplus", "xiaomi", "poco", "realme", "vivo", "oppo",
    "nothing", "motorola", "google", "iqoo", "sony", "jbl", "boat", "bose", "sennheiser",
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
    "hyper black": "black",
    "pitch black": "black",
    "charcoal black": "black",
    "sapphire black": "black",
    "alpha black": "black",
    "black velvet": "black",
    "obsidian": "black",
    "graphite": "black",
    "space black": "black",
    "titanium black": "black",
    "dark night": "black",
    "black": "black",
    "midnight": "black",
    "starlight": "white",
    "marble gray": "gray",
    "titanium gray": "gray",
    "phantom grey": "gray",
    "space gray": "gray",
    "space grey": "gray",
    "gray": "gray",
    "grey": "gray",
    "quick silver": "silver",
    "silver": "silver",
    "lunar pearl": "white",
    "turbo white": "white",
    "white": "white",
    "glacier white": "white",
    "mist blue": "blue",
    "deep blue": "blue",
    "fresh blue": "blue",
    "flash blue": "blue",
    "ice blue": "blue",
    "icy blue": "blue",
    "horizon blue": "blue",
    "midnight blue": "blue",
    "mosaic blue": "blue",
    "monsoon blue": "blue",
    "glacier": "blue",
    "ultramarine": "blue",
    "navy": "blue",
    "blue shadow": "blue",
    "titanium silverblue": "silver",
    "blue": "blue",
    "teal": "teal",
    "cobalt violet": "violet",
    "violet": "violet",
    "lavender": "purple",
    "purple": "purple",
    "fresh mint": "green",
    "vivid mint": "green",
    "forest green": "green",
    "cyber green": "green",
    "lake green": "green",
    "sage": "green",
    "green": "green",
    "emerald": "green",
    "gold": "gold",
    "soft pink": "pink",
    "hibiscus": "pink",
    "pink": "pink",
    "yellow": "yellow",
    "amber yellow": "yellow",
    "burgundy": "red",
    "red": "red",
    "cosmic orange": "orange",
    "orange": "orange",
    "titanium": "titanium",
}


def infer_product_type(norm: str) -> str:
    """Classify listing into broad product type so cases/glass/audio never merge with phones."""
    if re.search(r"\b(?:tempered glass|screen protector|screen guard|alignmaster)\b", norm):
        return "accessory_glass"
    if re.search(r"\b(?:back cover|mobile cover|phone case|case cover|bumper|silicone case)\b", norm):
        return "accessory_case"
    if re.search(r"\b(?:earbuds|earphones|headphones|headset|tws|soundbar|speaker)\b", norm):
        return "accessory_audio"
    if re.search(r"\b(?:charger|adapter|power bank|charging cable|usb c cable|usb a cable|usb cable|cable)\b", norm):
        return "accessory_power"
    if re.search(r"\b(?:iphone|ipad|tablet|keypad mobile|galaxy|nord|n\d+x|pixel|smartphone|mobile phone|5g|\d+gb ram|mah|amoled|snapdragon|dimensity)\b", norm):
        return "device"
    if re.search(r"\b(?:\d+g|\d+ml|milk|butter|paneer|curd|ghee|atta|rice|tea|coffee|noodles|biscuit)\b", norm):
        return "grocery"
    return "general"


def infer_category(title: str, explicit_category: Optional[str] = None) -> Optional[str]:
    """Derive a clean human-readable category when the API omits one."""
    norm = normalize_text(title, remove_noise=False)
    ptype = infer_product_type(norm)
    if re.search(
        r"\b(?:earbuds|earphones|headphones|headset|tws|speaker|soundbar|wireless audio)\b",
        norm,
    ):
        return "Audio & Earbuds"
    if re.search(r"\b(?:serum|moisturizer|sunscreen|skincare|skin care)\b", norm):
        return "Skincare"
    if ptype in {"accessory_glass", "accessory_case", "accessory_power"}:
        return "Mobile Accessories"
    if re.search(r"\b(?:macbook|laptop|thinkpad|ideapad|vivobook|chromebook)\b", norm):
        return "Laptops"
    is_kitchenware = bool(
        re.search(
            r"\b(?:butter dish|container|keeper|holder|lunch box|tiffin|microwave safe|for kitchen|for refrigerator)\b",
            norm,
        )
    )
    if not is_kitchenware and re.search(
        r"\b(?:tv|television|monitor|refrigerator|washing machine|air conditioner|"
        r"microwave|oven|fan|chimney|vacuum cleaner)\b",
        norm,
    ):
        return "Electronics & Appliances"
    if ptype == "device":
        return "Smartphones"
    if is_kitchenware:
        return "Groceries & Essentials"
    if re.search(r"\b(?:milk|butter|paneer|curd|ghee|yogurt|yoghurt|tea|coffee|juice|beverage|drink)\b", norm):
        return "Dairy & Beverages"
    if re.search(r"\b(?:formula|baby food|infant|toddler|baby)\b", norm):
        return "Groceries & Essentials"
    if re.search(
        r"\b(?:cleanser|face wash|shampoo|skin care|skincare|serum|moisturizer|"
        r"lotion|cream|sunscreen|deodorant|soap|toothpaste|cosmetic|makeup)\b",
        norm,
    ):
        return "Personal Care"
    if re.search(
        r"\b(?:atta|rice|tea|coffee|noodles|"
        r"biscuit|chocolate|juice|beverage|snack)\b",
        norm,
    ):
        return "Groceries & Essentials"
    if re.search(
        r"\b(?:shirt|tshirt|t-shirt|jeans|shoe|sandal|dress|watch|bag|"
        r"wallet|sunglasses|jacket)\b",
        norm,
    ):
        return "Fashion & Accessories"
    if re.search(r"\b(?:notebook|diary|pen|pencil|paper|marker|stationery|textbook|book)\b", norm):
        return "Stationery & Books"
    if ptype == "accessory_audio":
        return "Audio & Earbuds"
    if ptype == "grocery":
        return "Groceries & Essentials"
    if explicit_category and explicit_category.strip():
        explicit = normalize_text(explicit_category, remove_noise=False)
        if "mobile" in explicit or "mobiles" in explicit or "phone" in explicit or "smartphone" in explicit:
            return "Smartphones"
        if explicit in {
            "smartphones",
            "laptops",
            "electronics & appliances",
            "mobile accessories",
            "audio & earbuds",
            "groceries & essentials",
            "personal care",
            "skincare",
            "fashion & accessories",
            "stationery & books",
            "dairy & beverages",
            "other",
        }:
            return explicit_category.strip()
    return None


def build_core_title(norm: str) -> str:
    """Strip marketing/spec boilerplate from Indian e-commerce titles for clean matching."""
    cleaned = f" {norm} "
    patterns = [
        # Quick-commerce trailing single-unit markers
        r"\b1\s*(?:pc|pcs|unit|units|pack)\b",
        # Camera / battery / display / charging / processor marketing specs
        r"\b\d+(?:\.\d+)?\s*(?:mp|mah|hz|fps|w|cm|mm|inch|nit|nits)\b",
        r"\b\d{1,2}\.\d{1,2}\b",  # e.g. 6.72, 15.40, 1.5k
        r"\b(?:1\.5k|2k|4k|8k|uhd|fhd|hd|qhd|amoled|oled|xdr|ltpo|ip6[5689]k?)\b",
        r"\b(?:snapdragon\s+[a-z0-9\s]{1,18}|dimensity\s+[a-z0-9\s]{1,14}|a1[6789]\s*(?:pro)?\s*chip)\b",
        r"\b(?:rear camera|front camera|fusion camera|main camera|dual ai camera|provisual engine|camera control)\b",
        r"\b(?:apple intelligence|built for apple intelligence|works with airpods|with apple care|apple care)\b",
        r"\b(?:no cost emi|additional exchange offers|super retina xdr|super retina|retina|display|battery|processor|storage|rom|ram)\b",
        r"\b(?:segment s \w+|world s first|india s 1st|personalized ai|personalised ai|galaxy ai|oneplus ai|google gemini|knox security|s pen included)\b",
        r"\b(?:lifetime display warranty|military grade durability|ultra sleek design|hypercharge|fast charging|cooling system|smoothness)\b",
        r"\b(?:mobile phone|smartphone|5g|4g|with|and|for|the|in|biggest|largest|fastest|slimmest|brightest|highest|complete|supersized|breakthrough|all day|life|ip rating|stable|gaming|first|most|built)\b",
    ]
    for pat in patterns:
        cleaned = re.sub(pat, " ", cleaned)
    return " ".join(cleaned.split())


@dataclass
class ExtractedAttributes:
    normalized_title: str
    core_title: str = ""
    product_type: str = "general"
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
            "core_title": self.core_title,
            "product_type": self.product_type,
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

    # 3. Pack size / weight / volume / screen size (ignore single-unit markers like "1 pc" / "1 unit")
    pack_size: Optional[str] = None
    pack_match = re.search(r"\b(\d+(?:\.\d+)?(?:g|ml|inch))\b", norm)
    if pack_match:
        pack_size = pack_match.group(1)
    else:
        multi_pack_match = re.search(r"\b([2-9]\d*|\d{2,})\s*(?:pcs|pack|packs|units)\b", norm)
        if multi_pack_match:
            pack_size = f"{multi_pack_match.group(1)}pcs"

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

    product_type = infer_product_type(norm)
    core_title = build_core_title(norm)

    # 7. Model number (alphanumeric codes like SM-S921B, WH-1000XM5, A2894, MLY33HN)
    model_number: Optional[str] = None
    for tok in core_title.split():
        if re.match(r"^(?=.*[a-z])(?=.*\d)[a-z0-9-]{4,}$", tok) and not re.match(
            r"^\d+(?:gb|mb|g|ml|inch)$", tok
        ) and tok not in {"5g", "4g"}:
            model_number = tok
            break

    # 8. Generation / series tokens extracted from clean core_title (not spec boilerplate)
    gen_tokens: list[str] = []
    for m in re.finditer(r"\b(?:[a-z]{1,4}\d{1,3}[a-z]?|\d{1,2}[a-z]?)\b", core_title):
        tok = m.group(0)
        if tok in {"5g", "4g"}:
            continue
        if re.match(r"^\d+(?:gb|mb|g|ml)$", tok):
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
        # Build clean model signature from core_title minus brand/color/storage
        model_tokens = [
            t
            for t in core_title.split()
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
        core_title=core_title,
        product_type=product_type,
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
