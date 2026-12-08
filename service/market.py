"""Resolve a single equity with Yahoo Finance before spending a worker slot."""
import re

import httpx

from service.store import AdmissionError


def validate_equity(ticker):
    try:
        return _lookup(ticker)
    except AdmissionError as exc:
        if exc.code != 422 or not re.fullmatch(r"[A-Z]+\.[AB]", ticker):
            raise
        return _lookup(ticker.replace(".", "-"))


def _lookup(symbol):
    for host in ("query1", "query2"):
        try:
            response = httpx.get(f"https://{host}.finance.yahoo.com/v8/finance/chart/{symbol}",
                                 params={"range": "1mo", "interval": "1d"},
                                 headers={"User-Agent": "Mozilla/5.0"}, timeout=4.5)
            if response.status_code not in (200, 404):
                continue
            chart = response.json()["chart"]
            if (chart.get("error") or {}).get("code") == "Not Found":
                raise AdmissionError(422, "The provider did not recognize this equity ticker.")
            if response.status_code != 200 or chart.get("error"):
                continue
            meta = chart["result"][0]["meta"]
            if meta["symbol"].upper() != symbol or meta["instrumentType"] != "EQUITY":
                raise AdmissionError(422, "The provider did not recognize this equity ticker.")
            return symbol
        except (httpx.HTTPError, ValueError, KeyError, IndexError, TypeError, AttributeError):
            continue
    raise AdmissionError(503, "The market-data provider is temporarily unavailable.")
