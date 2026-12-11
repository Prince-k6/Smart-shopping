"""Stage 1: Text normalization for Indian e-commerce & quick-commerce titles."""

import re
import unicodedata

BRAND_ALIASES: dict[str, str] = {
    "1+": "oneplus",
    "one plus": "oneplus",
    "nord": "oneplus",
    "iphone": "apple",
    "ipad": "apple",
    "macbook": "apple",
    "airpods": "apple",
    "galaxy": "samsung",
    "pixel": "google",
    "narzo": "realme",
    "redmi": "xiaomi",
    "poco": "poco",
    "realme": "realme",
    "iqoo": "iqoo",
    "boat": "boat",
    "jbl": "jbl",
    "sony": "sony",
    "lg": "lg",
    "hp": "hp",
    "lenovo": "lenovo",
    "dell": "dell",
    "asus": "asus",
    "acer": "acer",
    "amul": "amul",
    "tata": "tata",
    "aashirvaad": "aashirvaad",
    "fortune": "fortune",
    "nestle": "nestle",
    "maggi": "maggi",
    "surf excel": "surf excel",
}

NOISE_WORDS = {
    "new",
    "latest",
    "authentic",
    "original",
    "genuine",
    "offer",
    "deal",
    "combo",
    "with",
    "and",
    "for",
    "by",
    "india",
    "indian",
    "warranty",
    "official",
}


def normalize_units(text: str) -> str:
    """Standardize storage, RAM, weight, volume, and screen size units."""
    # Normalize storage/RAM formats like "256 GB" -> "256gb", "1 TB" -> "1024gb"
    text = re.sub(r"\b(\d+(?:\.\d+)?)\s*tb\b", lambda m: f"{int(float(m.group(1)) * 1024)}gb", text)
    text = re.sub(r"\b(\d+)\s*gb\b", r"\1gb", text)
    text = re.sub(r"\b(\d+)\s*mb\b", r"\1mb", text)

    # Normalize slash/plus RAM+Storage notation like "8gb/256gb", "8/256gb", "8gb+256gb", "8gb + 256gb"
    text = re.sub(
        r"\b(\d{1,2})\s*(?:gb)?\s*[+/]\s*(\d{2,4})gb\b",
        r"\1gb ram \2gb",
        text,
    )
    # Normalize "ce 3" -> "ce3", "ce 4" -> "ce4", etc.
    text = re.sub(r"\bce\s+(\d+)\b", r"ce\1", text)

    # Weight and volume for groceries / quick-commerce
    text = re.sub(
        r"\b(\d+(?:\.\d+)?)\s*(?:kg|kilogram|kilograms)\b",
        lambda m: f"{int(round(float(m.group(1)) * 1000))}g",
        text,
    )
    text = re.sub(r"\b(\d+(?:\.\d+)?)\s*(?:gm|gms|grams|gram|g)\b", lambda m: f"{int(round(float(m.group(1))))}g", text)
    text = re.sub(
        r"\b(\d+(?:\.\d+)?)\s*(?:l|ltr|ltrs|litre|litres|liter|liters)\b",
        lambda m: f"{int(round(float(m.group(1)) * 1000))}ml",
        text,
    )
    text = re.sub(r"\b(\d+(?:\.\d+)?)\s*(?:ml|millilitre|milliliter)\b", lambda m: f"{int(round(float(m.group(1))))}ml", text)

    # Screen sizes
    text = re.sub(r"\b(\d{2,3}(?:\.\d+)?)\s*(?:inch|inches|\")\b", r"\1inch", text)
    return text


def normalize_text(text: str, remove_noise: bool = False) -> str:
    """Normalize a product title or query into canonical lowercase tokens."""
    if not text:
        return ""
    text = unicodedata.normalize("NFKC", text).lower()
    # Replace separators and quotes/primes with spaces, preserving alphanumeric, +, / for RAM+storage, and decimal points inside numbers
    text = re.sub(r"[(),\[\]{}|:;_&'’\"″“”]+", " ", text)
    text = re.sub(r"(?<!\d)[./-]|[-/](?!\d)", " ", text)
    text = normalize_units(text)
    text = re.sub(r"[+/]+", " ", text)

    # Standardize known brand aliases at word boundaries
    for alias, canonical in BRAND_ALIASES.items():
        if alias != canonical and re.search(rf"\b{re.escape(alias)}\b", text):
            if canonical not in text:
                text = f"{canonical} {text}"

    tokens = [tok for tok in re.split(r"\s+", text.strip()) if tok]
    if remove_noise:
        tokens = [tok for tok in tokens if tok not in NOISE_WORDS]
    return " ".join(tokens)
