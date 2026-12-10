"""Notification and price-drop alert evaluation service."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.models.entities import Alert, Product, Watchlist
from backend.app.schemas.api import AlertOut


def evaluate_price_alerts(
    db: Session,
    product_id: int,
    listing_id: int,
    retailer: str,
    observed_price: float,
    availability: str,
) -> int:
    """Create alerts for any watchlist entries whose target_price >= observed_price."""
    if observed_price <= 0 or availability == "out_of_stock":
        return 0

    watchlists = db.scalars(
        select(Watchlist).where(
            Watchlist.product_id == product_id,
            Watchlist.target_price >= observed_price,
        )
    ).all()

    if not watchlists:
        return 0

    product = db.scalar(select(Product).where(Product.id == product_id))
    product_name = product.canonical_name if product else f"Product #{product_id}"

    created_count = 0
    for wl in watchlists:
        # Avoid duplicate unread alert for exact same price & retailer & watchlist
        existing_unread = db.scalar(
            select(Alert).where(
                Alert.user_id == wl.user_id,
                Alert.product_id == product_id,
                Alert.retailer == retailer,
                Alert.triggered_price == observed_price,
                Alert.is_read.is_(False),
            )
        )
        if existing_unread is not None:
            continue

        alert = Alert(
            user_id=wl.user_id,
            product_id=product_id,
            watchlist_id=wl.id,
            listing_id=listing_id,
            retailer=retailer,
            triggered_price=observed_price,
            target_price=wl.target_price,
            message=(
                f"Price alert for {product_name}: observed ₹{observed_price:,.2f} on {retailer.title()} "
                f"(your target: ₹{wl.target_price:,.2f})."
            ),
            is_read=False,
        )
        db.add(alert)
        created_count += 1

    if created_count > 0:
        db.flush()
    return created_count


def list_user_alerts(db: Session, user_id: int, unread_only: bool = False) -> list[AlertOut]:
    stmt = select(Alert).where(Alert.user_id == user_id)
    if unread_only:
        stmt = stmt.where(Alert.is_read.is_(False))
    stmt = stmt.order_by(Alert.created_at.desc(), Alert.id.desc())
    alerts = db.scalars(stmt).all()

    product_ids = {a.product_id for a in alerts}
    products_by_id: dict[int, str] = {}
    if product_ids:
        for prod in db.scalars(select(Product).where(Product.id.in_(product_ids))).all():
            products_by_id[prod.id] = prod.canonical_name

    return [
        AlertOut(
            id=a.id,
            product_id=a.product_id,
            product_name=products_by_id.get(a.product_id),
            retailer=a.retailer,
            triggered_price=a.triggered_price,
            target_price=a.target_price,
            message=a.message,
            is_read=a.is_read,
            created_at=a.created_at,
        )
        for a in alerts
    ]


def mark_alert_read(db: Session, user_id: int, alert_id: int, is_read: bool = True) -> Alert | None:
    alert = db.scalar(select(Alert).where(Alert.id == alert_id, Alert.user_id == user_id))
    if alert is None:
        return None
    alert.is_read = is_read
    db.commit()
    db.refresh(alert)
    return alert
