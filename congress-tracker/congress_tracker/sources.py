"""Fetch and normalize congressional trade disclosures from free public sources.

Primary:  CapitolTrades BFF API (no key, current, covers House + Senate).
Fallback: House Stock Watcher / Senate Stock Watcher S3 dumps (community
          projects; may lag or go stale, kept for redundancy).

Every source is parsed defensively — a missing field drops the record, never
crashes the run — and results are merged and de-duplicated.
"""

from __future__ import annotations

import json
import logging
import re
import time
from datetime import date, datetime, timedelta

import requests

from .models import Trade, clean_name, clean_ticker

log = logging.getLogger(__name__)

UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) congress-tracker/1.0"}

CAPITOLTRADES_URL = "https://bff.capitoltrades.com/trades"
HOUSE_WATCHER_URL = (
    "https://house-stock-watcher-data.s3-us-west-2.amazonaws.com/data/all_transactions.json"
)
SENATE_WATCHER_URL = (
    "https://senate-stock-watcher-data.s3-us-west-2.amazonaws.com/aggregate/all_transactions.json"
)

PARTY_MAP = {"democrat": "D", "republican": "R", "independent": "I", "other": ""}

# "$1,001 - $15,000" / "$1,001,001 - $5,000,000" / "$50,000,000 +"
_AMOUNT_RE = re.compile(r"\$?([\d,]+)\s*(?:-\s*\$?([\d,]+))?")


def parse_amount_range(text: str) -> tuple[float, float]:
    m = _AMOUNT_RE.search(text or "")
    if not m:
        return 0.0, 0.0
    low = float(m.group(1).replace(",", ""))
    high = float(m.group(2).replace(",", "")) if m.group(2) else low
    return low, high


def _parse_date(value) -> date | None:
    if not value:
        return None
    s = str(value).strip()
    for fmt in ("%Y-%m-%d", "%m/%d/%Y", "%Y-%m-%dT%H:%M:%S"):
        try:
            return datetime.strptime(s[: len("2000-01-01T00:00:00")].split("+")[0], fmt).date()
        except ValueError:
            continue
    try:
        return datetime.fromisoformat(s.replace("Z", "+00:00")).date()
    except ValueError:
        return None


def _tx_type(raw: str) -> str:
    t = (raw or "").strip().lower()
    if t in ("buy", "purchase"):
        return "buy"
    if t.startswith("sale") or t == "sell":
        return "sell"
    return ""  # exchange / receive / unknown — not copyable


# ---------------------------------------------------------------- CapitolTrades


def fetch_capitoltrades(days_back: int, session: requests.Session | None = None,
                        page_size: int = 100, max_pages: int = 120) -> list[Trade]:
    ses = session or requests.Session()
    cutoff = date.today() - timedelta(days=days_back)
    trades: list[Trade] = []
    for page in range(1, max_pages + 1):
        resp = ses.get(
            CAPITOLTRADES_URL,
            params={"page": page, "pageSize": page_size},
            headers=UA,
            timeout=30,
        )
        resp.raise_for_status()
        payload = resp.json()
        rows = payload.get("data") or []
        if not rows:
            break
        stop = False
        for row in rows:
            t = _parse_capitoltrades_row(row)
            if t is None:
                continue
            if t.pub_date < cutoff:
                stop = True
                break
            trades.append(t)
        meta = (payload.get("meta") or {}).get("paging") or {}
        if stop or page >= int(meta.get("totalPages") or max_pages):
            break
        time.sleep(0.25)
    return trades


def _parse_capitoltrades_row(row: dict) -> Trade | None:
    try:
        pol = row.get("politician") or {}
        asset = row.get("asset") or {}
        issuer = row.get("issuer") or {}
        tx_type = _tx_type(row.get("txType"))
        tx_date = _parse_date(row.get("txDate"))
        pub_date = _parse_date(row.get("pubDate")) or _parse_date(row.get("filingDate"))
        if not (tx_type and tx_date and pub_date):
            return None
        name = clean_name(
            f"{pol.get('firstName', '')} {pol.get('lastName', '')}".strip()
            or row.get("politicianName", "")
        )
        if not name:
            return None
        ticker = clean_ticker(asset.get("assetTicker") or issuer.get("issuerTicker") or "")
        size_low = float(row.get("sizeRangeLow") or 0)
        size_high = float(row.get("sizeRangeHigh") or 0)
        if not (size_low or size_high):
            mid = float(row.get("value") or row.get("size") or 0)
            size_low = size_high = mid
        asset_type = (asset.get("assetType") or "").lower()
        if "option" in asset_type:
            norm_asset_type = "stock-options"
        elif asset_type in ("stock", "etf", "etn", "adr", ""):
            norm_asset_type = "stock"
        else:
            norm_asset_type = "other"
        return Trade(
            politician=name,
            ticker=ticker,
            tx_type=tx_type,
            tx_date=tx_date,
            pub_date=pub_date,
            chamber=(pol.get("chamber") or "").lower(),
            party=PARTY_MAP.get((pol.get("party") or "").lower(), ""),
            state=(pol.get("_stateId") or "").upper(),
            asset_name=issuer.get("issuerName") or asset.get("assetName") or "",
            asset_type=norm_asset_type,
            size_low=size_low,
            size_high=size_high,
            owner=(row.get("owner") or "").lower(),
            source="capitoltrades",
        )
    except (TypeError, ValueError, KeyError):
        return None


# ------------------------------------------------- House / Senate Stock Watcher


def _fetch_watcher(url: str, chamber: str, name_field: str, days_back: int,
                   session: requests.Session | None = None) -> list[Trade]:
    ses = session or requests.Session()
    resp = ses.get(url, headers=UA, timeout=120)
    resp.raise_for_status()
    rows = resp.json()
    cutoff = date.today() - timedelta(days=days_back)
    trades: list[Trade] = []
    for row in rows:
        try:
            tx_type = _tx_type(row.get("type"))
            tx_date = _parse_date(row.get("transaction_date"))
            pub_date = _parse_date(row.get("disclosure_date"))
            if not (tx_type and tx_date and pub_date) or pub_date < cutoff:
                continue
            name = clean_name(row.get(name_field, ""))
            if not name:
                continue
            low, high = parse_amount_range(row.get("amount", ""))
            desc = row.get("asset_description") or ""
            asset_type_raw = (row.get("asset_type") or "").lower()
            if "option" in asset_type_raw or "option" in desc.lower():
                asset_type = "stock-options"
            elif asset_type_raw and asset_type_raw not in ("stock", "etf", "other securities"):
                asset_type = "other"
            else:
                asset_type = "stock"
            trades.append(
                Trade(
                    politician=name,
                    ticker=clean_ticker(row.get("ticker", "")),
                    tx_type=tx_type,
                    tx_date=tx_date,
                    pub_date=pub_date,
                    chamber=chamber,
                    party=PARTY_MAP.get((row.get("party") or "").lower(), ""),
                    state=(row.get("state") or (row.get("district") or "")[:2]).upper(),
                    asset_name=desc,
                    asset_type=asset_type,
                    size_low=low,
                    size_high=high,
                    owner=(row.get("owner") or "").lower(),
                    source=f"{chamber}-stock-watcher",
                )
            )
        except (TypeError, ValueError, KeyError):
            continue
    return trades


def fetch_house_watcher(days_back: int, session=None) -> list[Trade]:
    return _fetch_watcher(HOUSE_WATCHER_URL, "house", "representative", days_back, session)


def fetch_senate_watcher(days_back: int, session=None) -> list[Trade]:
    return _fetch_watcher(SENATE_WATCHER_URL, "senate", "senator", days_back, session)


# ------------------------------------------------------------------------ merge


def fetch_all(days_back: int = 540) -> list[Trade]:
    """Fetch from every source that responds, merge, and de-duplicate.

    CapitolTrades rows win on duplicate keys (richer metadata).
    Raises RuntimeError only if *every* source fails.
    """
    ses = requests.Session()
    merged: dict[tuple, Trade] = {}
    errors: list[str] = []

    for fetcher, label in (
        (fetch_house_watcher, "house-stock-watcher"),
        (fetch_senate_watcher, "senate-stock-watcher"),
        (fetch_capitoltrades, "capitoltrades"),
    ):
        try:
            batch = fetcher(days_back, session=ses)
            log.info("%s: %d trades", label, len(batch))
            for t in batch:
                merged[t.dedup_key()] = t  # later sources (capitoltrades) overwrite
        except Exception as exc:  # noqa: BLE001 — any source may flake; others cover
            errors.append(f"{label}: {exc}")
            log.warning("source failed — %s: %s", label, exc)

    if not merged:
        raise RuntimeError("all trade sources failed: " + "; ".join(errors))
    return sorted(merged.values(), key=lambda t: t.pub_date, reverse=True)


def save_trades(trades: list[Trade], path: str) -> None:
    with open(path, "w", encoding="utf-8") as fh:
        json.dump([t.to_dict() for t in trades], fh, indent=1)


def load_trades(path: str) -> list[Trade]:
    with open(path, encoding="utf-8") as fh:
        rows = json.load(fh)
    out = []
    for r in rows:
        r = dict(r)
        r["tx_date"] = _parse_date(r["tx_date"])
        r["pub_date"] = _parse_date(r["pub_date"])
        out.append(Trade(**r))
    return out
