"""Black-box tests for the minimal public API allowlist in G0.4/S6."""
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
    for port in range(8770, 8870):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
            try:
                probe.bind(("0.0.0.0", port))
                return port
            except OSError:
                continue
    raise RuntimeError("No available test server port")


@pytest.fixture(scope="module")
def server():
    with server_fixture(port=find_test_port()) as instance:
        yield instance


def request_status(server, method, path):
    data = json.dumps({}).encode("utf-8") if method == "POST" else None
    headers = {"Content-Type": "application/json"} if data is not None else {}
    if data is not None:
        headers["Origin"] = server["url"]
    request = Request(server["url"] + path, data=data, headers=headers, method=method)
    try:
        with urlopen(request, timeout=5) as response:
            return response.status, response.read().decode("utf-8")
    except HTTPError as error:
        return error.code, error.read().decode("utf-8")


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("GET", "/api/scene?id=missing"),
        ("GET", "/api/ontology"),
        ("POST", "/api/ontology"),
        ("GET", "/api/preferences"),
        ("POST", "/api/preferences"),
        ("GET", "/api/annotation-locks?scene_id=missing"),
        ("POST", "/api/annotation-locks"),
        ("POST", "/api/app-lifetime"),
        ("GET", "/api/browse"),
        ("POST", "/api/browse"),
        ("GET", "/api/scenes"),
        ("GET", "/api/work-config"),
        ("GET", "/api/auth/me"),
        ("POST", "/api/auth/logout"),
        ("GET", "/api/auth/health"),
        ("GET", "/api/auth/unlisted"),
        ("GET", "/api/scene/unlisted"),
        ("GET", "/api/unlisted"),
    ],
)
def test_non_public_api_routes_require_authentication(server, method, path):
    status, body = request_status(server, method, path)
    assert status == 401, body


@pytest.mark.parametrize(
    ("method", "path", "expected_status"),
    [
        ("GET", "/api/health", 200),
        ("GET", "/api/instance", 200),
        ("POST", "/api/auth/login", 400),
        ("POST", "/api/auth/refresh", 400),
    ],
)
def test_only_required_public_api_routes_bypass_auth(server, method, path, expected_status):
    status, _ = request_status(server, method, path)
    assert status == expected_status


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("POST", "/api/health"),
        ("POST", "/api/instance"),
        ("GET", "/api/auth/login"),
        ("GET", "/api/auth/refresh"),
    ],
)
def test_public_route_requires_auth_for_unlisted_method(server, method, path):
    status, body = request_status(server, method, path)
    assert status == 401, body
