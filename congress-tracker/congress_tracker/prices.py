"""Daily close prices from Stooq (free, no API key), with a local CSV cache.

The cache lives in data/prices/ and is committed by the daily workflow, so
repeated runs only re-download series older than CACHE_MAX_AGE_DAYS.
"""

from __future__ import annotations

import csv
import io
import logging
import os
import time
from datetime import date, datetime, timedelta

import requests

log = logging.getLogger(__name__)

STOOQ_URL = "https://stooq.com/q/d/l/"
CACHE_MAX_AGE_DAYS = 2
FETCH_DELAY_S = 0.35  # be polite; stooq rate-limits aggressive callers

History = dict[date, float]  # trading day -> close


class PriceStore:
    def __init__(self, cache_dir: str):
        self.cache_dir = cache_dir
        os.makedirs(cache_dir, exist_ok=True)
        self._mem: dict[str, History] = {}
        self._failed: set[str] = set()
        self.session = requests.Session()

    def get(self, ticker: str) -> History:
        """Full daily close history for a US ticker; {} if unavailable."""
        ticker = ticker.upper()
        if ticker in self._mem:
            return self._mem[ticker]
        if ticker in self._failed:
            return {}
        hist = self._read_cache(ticker)
        if hist is None:
            hist = self._fetch(ticker)
            if hist:
                self._write_cache(ticker, hist)
        if hist:
            self._mem[ticker] = hist
            return hist
        self._failed.add(ticker)
        return {}

    # ------------------------------------------------------------------ cache

    def _cache_path(self, ticker: str) -> str:
        safe = ticker.replace("/", "_")
        return os.path.join(self.cache_dir, f"{safe}.csv")

    def _read_cache(self, ticker: str) -> History | None:
        path = self._cache_path(ticker)
        try:
            age = time.time() - os.path.getmtime(path)
        except OSError:
            return None
        if age > CACHE_MAX_AGE_DAYS * 86400:
            return None
        with open(path, encoding="utf-8") as fh:
            return _parse_stooq_csv(fh.read())

    def _write_cache(self, ticker: str, hist: History) -> None:
        path = self._cache_path(ticker)
        with open(path, "w", encoding="utf-8", newline="") as fh:
            w = csv.writer(fh)
            w.writerow(["Date", "Close"])
            for d in sorted(hist):
                w.writerow([d.isoformat(), f"{hist[d]:.4f}"])

    # ------------------------------------------------------------------ fetch

    def _fetch(self, ticker: str) -> History:
        time.sleep(FETCH_DELAY_S)
        symbol = ticker.lower().replace("-", "-")  # stooq uses e.g. brk-b.us
        try:
            resp = self.session.get(
                STOOQ_URL,
                params={"s": f"{symbol}.us", "i": "d"},
                timeout=30,
                headers={"User-Agent": "Mozilla/5.0 congress-tracker/1.0"},
            )
            resp.raise_for_status()
            hist = _parse_stooq_csv(resp.text)
            if hist:
                return hist
        except requests.RequestException as exc:
            log.warning("stooq fetch failed for %s: %s", ticker, exc)
        return self._fetch_yfinance(ticker)

    @staticmethod
    def _fetch_yfinance(ticker: str) -> History:
        """Optional fallback — only used if the yfinance package is installed."""
        try:
            import yfinance  # type: ignore
        except ImportError:
            return {}
        try:
            df = yfinance.Ticker(ticker).history(period="5y", auto_adjust=True)
            return {
                idx.date(): float(row["Close"])
                for idx, row in df.iterrows()
                if row.get("Close") == row.get("Close")  # NaN guard
            }
        except Exception as exc:  # noqa: BLE001 — fallback must never crash the run
            log.warning("yfinance fallback failed for %s: %s", ticker, exc)
            return {}


def _parse_stooq_csv(text: str) -> History:
    text = (text or "").strip()
    if not text.lower().startswith("date,"):
        return {}
    hist: History = {}
    reader = csv.DictReader(io.StringIO(text))
    for row in reader:
        try:
            d = datetime.strptime(row["Date"], "%Y-%m-%d").date()
            hist[d] = float(row["Close"])
        except (KeyError, TypeError, ValueError):
            continue
    return hist


# ------------------------------------------------------------------- lookups


def price_on_or_after(hist: History, d: date, max_forward: int = 7) -> tuple[date, float] | None:
    for i in range(max_forward + 1):
        day = d + timedelta(days=i)
        if day in hist:
            return day, hist[day]
    return None


def price_on_or_before(hist: History, d: date, max_back: int = 7) -> tuple[date, float] | None:
    for i in range(max_back + 1):
        day = d - timedelta(days=i)
        if day in hist:
            return day, hist[day]
    return None


def latest_price(hist: History) -> tuple[date, float] | None:
    if not hist:
        return None
    d = max(hist)
    return d, hist[d]
