"""Origin validation and same-origin behavior for G0.6/S2."""
import json
import socket
import sys
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import pytest

TESTS_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(TESTS_DIR))
from fixtures.server import server_fixture


def find_test_port():
    for port in range(28770, 28870):
        with socket.socket() as probe:
            try:
                probe.bind(("127.0.0.1", port))
                return port
            except OSError:
                continue
    raise RuntimeError("No available test server port")


@pytest.fixture(scope="module")
def server():
    with server_fixture(port=find_test_port()) as instance:
        yield instance


def request(server, method, path, origin=None):
    data = json.dumps({}).encode("utf-8") if method in {
        "POST", "PUT", "PATCH", "DELETE"
    } else None
    headers = {"Content-Type": "application/json"}
    if origin is not None:
        headers["Origin"] = origin
    req = Request(server["url"] + path, data=data, headers=headers, method=method)
    try:
        with urlopen(req, timeout=5) as response:
            return response.status, response.read().decode("utf-8")
    except HTTPError as error:
        return error.code, error.read().decode("utf-8")


def test_post_from_unlisted_origin_is_forbidden(server, monkeypatch):
    monkeypatch.delenv("BRYCEN_BPO3D_ALLOWED_ORIGINS", raising=False)

    status, body = request(
        server, "POST", "/api/auth/refresh", "https://attacker.invalid"
    )

    assert status == 403, body


@pytest.mark.parametrize("method", ["POST", "PUT", "PATCH", "DELETE"])
def test_write_without_origin_is_forbidden(server, method):
    status, body = request(server, method, "/api/auth/refresh")

    assert status == 403, body


def test_same_origin_post_is_not_blocked_by_origin_check(server, monkeypatch):
    monkeypatch.delenv("BRYCEN_BPO3D_ALLOWED_ORIGINS", raising=False)
    origin = server["url"]

    status, _ = request(server, "POST", "/api/auth/refresh", origin)

    # The endpoint rejects the empty refresh payload, proving Origin passed validation.
    assert status == 400


def test_configured_origin_is_allowed(server, monkeypatch):
    allowed_origin = "https://annotation.example.test"
    monkeypatch.setenv("BRYCEN_BPO3D_ALLOWED_ORIGINS", allowed_origin)

    status, _ = request(server, "POST", "/api/auth/refresh", allowed_origin)

    assert status == 400


@pytest.mark.parametrize("method", ["PUT", "PATCH", "DELETE"])
def test_unsupported_write_methods_still_reject_unlisted_origin(server, method):
    status, body = request(
        server, method, "/api/unlisted", "https://attacker.invalid"
    )

    assert status == 403, body


def test_nginx_does_not_emit_wildcard_cors_headers():
    nginx_config = (Path(__file__).resolve().parents[1] / "nginx.conf").read_text(
        encoding="utf-8"
    )

    assert "Access-Control-Allow-Origin" not in nginx_config
    assert "Access-Control-Allow-Credentials" not in nginx_config
