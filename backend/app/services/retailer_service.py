"""Retailer integration service: status synchronization and concurrent connector execution."""

import asyncio
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.integrations.base import (
    BaseRetailerConnector,
    ConnectorUnavailableError,
    IntegrationState,
    IntegrationStatusInfo,
    NormalizedListing,
)
from backend.app.integrations.quickcommerce_base import QuickCommercePlatformConnector
from backend.app.integrations.quickcommerce_client import QuickCommerceClient, has_quickcommerce_key
from backend.app.integrations.registry import registry
from backend.app.models.entities import PlatformStatus


def sync_and_list_statuses(db: Session) -> list[IntegrationStatusInfo]:
    """Combine live connector status definitions with persisted sync metadata."""
    persisted_by_retailer = {
        row.retailer: row for row in db.scalars(select(PlatformStatus)).all()
    }
    statuses: list[IntegrationStatusInfo] = []
    now = datetime.now(timezone.utc)
    dirty = False

    for connector in registry.all():
        info = connector.get_integration_status()
        row = persisted_by_retailer.get(info.retailer)
        if row is None:
            row = PlatformStatus(
                retailer=info.retailer,
                status=info.status.value,
                error_message=None if info.status == IntegrationState.ACTIVE else info.reason,
                updated_at=now,
            )
            db.add(row)
            dirty = True
        else:
            if info.status != IntegrationState.ACTIVE or row.status != IntegrationState.ERROR.value:
                if row.status != info.status.value:
                    row.status = info.status.value
                    row.updated_at = now
                    dirty = True
            if info.status != IntegrationState.ACTIVE:
                if row.error_message != info.reason:
                    row.error_message = info.reason
                    row.updated_at = now
                    dirty = True
            elif (
                row.status == IntegrationState.ERROR.value
                and row.error_message
                and "422 Unprocessable Entity" in row.error_message
                and "groupsearch" in row.error_message
            ):
                row.status = IntegrationState.ACTIVE.value
                row.error_message = None
                row.updated_at = now
                dirty = True
            info.last_successful_sync = row.last_successful_sync
            if row.status == IntegrationState.ERROR.value and info.status == IntegrationState.ACTIVE:
                info.status = IntegrationState.ERROR
                info.error_message = row.error_message
        statuses.append(info)

    if dirty:
        db.commit()
    return statuses


def _is_qc_searchable(connector: BaseRetailerConnector) -> bool:
    if isinstance(connector, QuickCommercePlatformConnector):
        return connector.supports_keyword_search and has_quickcommerce_key()
    using_qc = getattr(connector, "using_quickcommerce", None)
    return callable(using_qc) and bool(using_qc())


async def _run_connector_search(
    connector: BaseRetailerConnector,
    query: str,
    lat: Optional[float] = None,
    lon: Optional[float] = None,
    pincode: Optional[str] = None,
) -> tuple[str, IntegrationState, list[NormalizedListing], str | None]:
    status_info = connector.get_integration_status()
    if status_info.status != IntegrationState.ACTIVE:
        return connector.retailer_key, status_info.status, [], status_info.reason

    try:
        listings = await connector.search_products(query)
        return connector.retailer_key, IntegrationState.ACTIVE, listings, None
    except TypeError:
        listings = await connector.search_products(query)
        return connector.retailer_key, IntegrationState.ACTIVE, listings, None
    except ConnectorUnavailableError as exc:
        return connector.retailer_key, exc.status, [], str(exc)
    except Exception as exc:
        return connector.retailer_key, IntegrationState.ERROR, [], f"{type(exc).__name__}: {exc}"


def get_target_qc_platforms(
    retailer_filter: Optional[str] = None,
    platforms: Optional[list[str]] = None,
) -> list[str]:
    """Return the active QuickCommerceAPI-searchable platform keys for a search request."""
    all_connectors = registry.all()
    if retailer_filter:
        key = retailer_filter.strip().lower()
        all_connectors = [c for c in all_connectors if c.retailer_key == key]
    elif platforms:
        allowed = {p.strip().lower() for p in platforms if p.strip()}
        all_connectors = [c for c in all_connectors if c.retailer_key in allowed]

    keys: list[str] = []
    for connector in all_connectors:
        if connector.get_integration_status().status == IntegrationState.ACTIVE and _is_qc_searchable(connector):
            keys.append(connector.retailer_key)
    return keys


async def search_active_connectors(
    db: Session,
    query: str,
    retailer_filter: Optional[str] = None,
    platforms: Optional[list[str]] = None,
    lat: Optional[float] = None,
    lon: Optional[float] = None,
    pincode: Optional[str] = None,
    cached_qc_platforms: Optional[set[str]] = None,
    skip_qc_connectors: bool = False,
) -> tuple[list[NormalizedListing], list[dict[str, str]], list[str]]:
    """
    Query active connectors concurrently without letting one failure break others.
    Batches QuickCommerceAPI-backed searchable connectors via /v1/groupsearch when active.
    Returns: (listings, errors, queried_qc_platform_keys)
    """
    all_connectors = registry.all()
    if retailer_filter:
        key = retailer_filter.strip().lower()
        all_connectors = [c for c in all_connectors if c.retailer_key == key]
    elif platforms:
        allowed = {p.strip().lower() for p in platforms if p.strip()}
        all_connectors = [c for c in all_connectors if c.retailer_key in allowed]

    qc_group_keys: list[str] = []
    direct_connectors: list[BaseRetailerConnector] = []

    for connector in all_connectors:
        status_info = connector.get_integration_status()
        if status_info.status != IntegrationState.ACTIVE:
            direct_connectors.append(connector)
        elif _is_qc_searchable(connector):
            if skip_qc_connectors:
                continue
            if not cached_qc_platforms or connector.retailer_key not in cached_qc_platforms:
                qc_group_keys.append(connector.retailer_key)
        elif isinstance(connector, QuickCommercePlatformConnector) and not connector.supports_keyword_search:
            # Croma supports /v1/item lookup, not keyword search
            continue
        else:
            direct_connectors.append(connector)

    all_listings: list[NormalizedListing] = []
    errors: list[dict[str, str]] = []
    now = datetime.now(timezone.utc)
    persisted_by_retailer = {
        row.retailer: row for row in db.scalars(select(PlatformStatus)).all()
    }

    # Execute direct connectors + QuickCommerce groupsearch concurrently
    async def _run_qc_group():
        if not qc_group_keys:
            return [], []
        if len(qc_group_keys) == 1:
            key = qc_group_keys[0]
            try:
                items = await QuickCommerceClient.search(
                    key, query=query, lat=lat, lon=lon, pincode=pincode
                )
                return items, []
            except Exception as exc:
                return [], [{"retailer": key, "status": "ERROR", "error": f"{type(exc).__name__}: {exc}"}]
        try:
            return await QuickCommerceClient.group_search(
                qc_group_keys, query=query, lat=lat, lon=lon, pincode=pincode
            )
        except Exception as exc:
            return [], [
                {"retailer": k, "status": "ERROR", "error": f"{type(exc).__name__}: {exc}"}
                for k in qc_group_keys
            ]

    direct_tasks = [
        _run_connector_search(c, query, lat=lat, lon=lon, pincode=pincode)
        for c in direct_connectors
    ]
    qc_result, direct_results = await asyncio.gather(_run_qc_group(), asyncio.gather(*direct_tasks))

    qc_listings, qc_errors = qc_result
    all_listings.extend(qc_listings)
    errors.extend(qc_errors)
    qc_error_map = {e["retailer"]: e["error"] for e in qc_errors}

    for key in qc_group_keys:
        row = persisted_by_retailer.get(key)
        if row is None:
            row = PlatformStatus(retailer=key, status=IntegrationState.ACTIVE.value, updated_at=now)
            db.add(row)
        row.updated_at = now
        if key in qc_error_map:
            row.status = IntegrationState.ERROR.value
            row.error_message = qc_error_map[key]
        else:
            row.status = IntegrationState.ACTIVE.value
            row.last_successful_sync = now
            row.error_message = None

    for retailer, state, listings, err_msg in direct_results:
        row = persisted_by_retailer.get(retailer)
        if row is None:
            row = PlatformStatus(retailer=retailer, status=state.value, updated_at=now)
            db.add(row)
        row.status = state.value
        row.updated_at = now

        if state == IntegrationState.ACTIVE:
            row.last_successful_sync = now
            row.error_message = None
            all_listings.extend(listings)
        elif state == IntegrationState.ERROR:
            row.error_message = err_msg
            errors.append({"retailer": retailer, "status": state.value, "error": err_msg or "Unknown error"})
        else:
            row.error_message = err_msg

    db.commit()
    return all_listings, errors, qc_group_keys
