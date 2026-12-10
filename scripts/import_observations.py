"""CLI script to import a user-provided CSV of observed retailer prices into SQLite."""

import argparse
import csv
from datetime import datetime
from pathlib import Path
import sys

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from backend.app.database.session import SessionLocal, init_db
from backend.app.integrations.base import NormalizedListing
from backend.app.integrations.registry import registry
from backend.app.services.price_persistence_service import persist_listing_and_observation


def import_csv(csv_path: Path) -> None:
    init_db()
    imported = 0
    deduplicated = 0
    alerts = 0

    with csv_path.open("r", encoding="utf-8") as fh, SessionLocal() as db:
        reader = csv.DictReader(fh)
        for row in reader:
            retailer = row["retailer"].strip().lower()
            if retailer not in registry.supported_retailers():
                raise ValueError(f"Unsupported retailer: {retailer}")
            collected_at = (
                datetime.fromisoformat(row["collected_at"].replace("Z", "+00:00"))
                if row.get("collected_at")
                else None
            )
            listing = NormalizedListing(
                retailer=retailer,
                external_product_id=row.get("external_product_id") or None,
                product_name=row["product_title"].strip(),
                brand=row.get("brand") or None,
                model=row.get("model") or None,
                variant=row.get("variant") or None,
                category=row.get("category") or None,
                price=float(row["price"]),
                mrp=float(row["mrp"]) if row.get("mrp") else None,
                delivery_charge=float(row["delivery_charge"]) if row.get("delivery_charge") else None,
                availability=row.get("availability") or "in_stock",
                location=row.get("location") or None,
                product_url=row["product_url"].strip(),
                image_url=row.get("image_url") or None,
                source="user_cli_csv_import",
                **({"fetched_at": collected_at} if collected_at else {}),
            )
            _, _, _, is_dup, _, triggered = persist_listing_and_observation(
                db=db,
                listing=listing,
                collection_event_id=row.get("collection_event_id") or None,
            )
            if is_dup:
                deduplicated += 1
            else:
                imported += 1
            alerts += triggered

    print(f"Import complete: imported={imported}, deduplicated={deduplicated}, alerts_triggered={alerts}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Import user-observed prices CSV into PriceLens SQLite DB.")
    parser.add_argument("csv_file", type=Path, help="Path to UTF-8 CSV file")
    args = parser.parse_args()
    import_csv(args.csv_file)
