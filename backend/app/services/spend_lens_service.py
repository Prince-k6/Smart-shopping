"""Spend Lens service: personal shopping expense and savings analytics."""

from collections import defaultdict
from datetime import datetime, timezone

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from backend.app.integrations.registry import registry
from backend.app.models.entities import SpendRecord
from backend.app.schemas.api import SpendLensSummaryOut, SpendRecordCreateRequest, SpendRecordOut


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def create_spend_record(
    db: Session,
    user_id: int,
    payload: SpendRecordCreateRequest,
) -> SpendRecordOut:
    mrp_val = float(payload.mrp) if payload.mrp is not None else None
    savings = round(max(0.0, mrp_val - payload.amount_paid), 2) if mrp_val and mrp_val > payload.amount_paid else 0.0
    purchased_at = payload.purchased_at or datetime.now(timezone.utc)

    record = SpendRecord(
        user_id=user_id,
        product_id=payload.product_id,
        retailer=payload.retailer.strip().lower(),
        item_title=payload.item_title.strip(),
        category=payload.category.strip() if payload.category else "General",
        amount_paid=round(float(payload.amount_paid), 2),
        mrp=round(mrp_val, 2) if mrp_val is not None else None,
        savings=savings,
        purchased_at=purchased_at,
        notes=payload.notes.strip() if payload.notes else None,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return SpendRecordOut.model_validate(record)


def delete_spend_record(db: Session, user_id: int, record_id: int) -> bool:
    row = db.scalar(
        select(SpendRecord).where(SpendRecord.id == record_id, SpendRecord.user_id == user_id)
    )
    if row is None:
        return False
    db.delete(row)
    db.commit()
    return True


def get_spend_lens_summary(db: Session, user_id: int) -> SpendLensSummaryOut:
    rows = db.scalars(
        select(SpendRecord)
        .where(SpendRecord.user_id == user_id)
        .order_by(desc(SpendRecord.purchased_at), desc(SpendRecord.id))
    ).all()

    display_names = {c.retailer_key: c.display_name for c in registry.all()}
    total_spent = 0.0
    total_mrp = 0.0
    total_saved = 0.0

    retailer_agg: dict[str, dict[str, float | int | str]] = {}
    category_agg: dict[str, dict[str, float | int | str]] = {}
    month_agg: dict[str, dict[str, float | int | str]] = defaultdict(
        lambda: {"month": "", "spent": 0.0, "saved": 0.0, "orders": 0}
    )

    records_out: list[SpendRecordOut] = []
    for row in rows:
        paid = float(row.amount_paid)
        mrp_val = float(row.mrp) if row.mrp is not None else paid
        saved = float(row.savings)
        total_spent += paid
        total_mrp += mrp_val
        total_saved += saved

        ret_key = row.retailer.lower()
        if ret_key not in retailer_agg:
            retailer_agg[ret_key] = {
                "retailer": ret_key,
                "display_name": display_names.get(ret_key, ret_key.title()),
                "spent": 0.0,
                "saved": 0.0,
                "orders": 0,
            }
        retailer_agg[ret_key]["spent"] = round(float(retailer_agg[ret_key]["spent"]) + paid, 2)
        retailer_agg[ret_key]["saved"] = round(float(retailer_agg[ret_key]["saved"]) + saved, 2)
        retailer_agg[ret_key]["orders"] = int(retailer_agg[ret_key]["orders"]) + 1

        cat_key = row.category or "General"
        if cat_key not in category_agg:
            category_agg[cat_key] = {"category": cat_key, "spent": 0.0, "saved": 0.0, "orders": 0}
        category_agg[cat_key]["spent"] = round(float(category_agg[cat_key]["spent"]) + paid, 2)
        category_agg[cat_key]["saved"] = round(float(category_agg[cat_key]["saved"]) + saved, 2)
        category_agg[cat_key]["orders"] = int(category_agg[cat_key]["orders"]) + 1

        month_key = _ensure_utc(row.purchased_at).strftime("%Y-%m")
        month_agg[month_key]["month"] = month_key
        month_agg[month_key]["spent"] = round(float(month_agg[month_key]["spent"]) + paid, 2)
        month_agg[month_key]["saved"] = round(float(month_agg[month_key]["saved"]) + saved, 2)
        month_agg[month_key]["orders"] = int(month_agg[month_key]["orders"]) + 1

        records_out.append(SpendRecordOut.model_validate(row))

    order_count = len(rows)
    avg_order = round(total_spent / order_count, 2) if order_count > 0 else 0.0

    by_retailer = sorted(retailer_agg.values(), key=lambda x: float(x["spent"]), reverse=True)
    by_category = sorted(category_agg.values(), key=lambda x: float(x["spent"]), reverse=True)
    by_month = sorted(month_agg.values(), key=lambda x: str(x["month"]))

    return SpendLensSummaryOut(
        total_spent=round(total_spent, 2),
        total_mrp=round(total_mrp, 2),
        total_saved=round(total_saved, 2),
        order_count=order_count,
        average_order_value=avg_order,
        by_retailer=by_retailer,
        by_category=by_category,
        by_month=by_month,
        records=records_out,
    )
