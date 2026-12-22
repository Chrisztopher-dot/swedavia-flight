from datetime import datetime
from unittest.mock import patch

from fastapi.testclient import TestClient
import server

client = TestClient(server.app)


def test_health_endpoint_minimal_and_headers():
    server._rate_limit_buckets.clear()
    resp = client.get("/api/health")
    assert resp.status_code == 200
    body = resp.json()
    assert set(body.keys()) == {"status", "timestamp"}
    assert body["status"] == "online"
    assert resp.headers["x-content-type-options"] == "nosniff"
    assert resp.headers["x-frame-options"] == "DENY"
    assert resp.headers["cache-control"] == "no-store"
    assert "content-security-policy" in resp.headers


def test_cors_blocks_unknown_origin():
    server._rate_limit_buckets.clear()
    resp = client.get("/api/health", headers={"Origin": "https://evil.example"})
    assert resp.status_code == 200
    assert "access-control-allow-origin" not in resp.headers


def test_rate_limiter_blocks_excess_requests():
    server._rate_limit_buckets.clear()
    with patch.object(server, "RATE_LIMIT_REQUESTS", 3):
        assert client.get("/api/health").status_code == 200
        assert client.get("/api/health").status_code == 200
        assert client.get("/api/health").status_code == 200
        blocked = client.get("/api/health")
        assert blocked.status_code == 429
        assert "retry-after" in blocked.headers


def test_airport_validation_and_path_traversal():
    server._rate_limit_buckets.clear()
    assert client.get("/api/flights?airport=ZZZ&mode=departures").status_code == 400
    assert client.get("/api/flights?airport=../../x&mode=departures").status_code == 422


def test_invalid_calendar_date_rejected():
    server._rate_limit_buckets.clear()
    resp = client.get("/api/flights?airport=ARN&mode=departures&date=2026-02-31")
    assert resp.status_code == 422
    assert "Invalid calendar date" in resp.json()["detail"]


def test_parse_utc_stockholm_timezone():
    winter = server.parse_utc("2026-12-22T12:00:00Z")
    summer = server.parse_utc("2026-07-15T12:00:00Z")
    assert winter is not None and winter.hour == 13  # CET UTC+1
    assert summer is not None and summer.hour == 14  # CEST UTC+2


def test_extract_status_and_delay_categories():
    sample = {
        "locationAndStatus": {
            "flightLegStatus": "CAN",
            "flightLegStatusEnglish": "Cancelled",
            "flightLegStatusSwedish": "Inställd",
        },
        "departureTime": {"scheduledUtc": "2026-12-22T12:00:00Z"},
    }
    assert server.extract_status(sample, "departures") == "Cancelled"
