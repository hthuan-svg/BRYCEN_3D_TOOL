"""Docker-network smoke tests for static assets served through Nginx."""

import os
import unittest
from urllib.error import HTTPError
from urllib.request import urlopen


NGINX_BASE_URL = os.environ.get("BRYCEN_NGINX_TEST_URL")


@unittest.skipUnless(
    NGINX_BASE_URL,
    "set BRYCEN_NGINX_TEST_URL to run the Docker Nginx integration checks",
)
class NginxStaticProxyTests(unittest.TestCase):
    def assert_asset_is_served(self, path, expected_content_type):
        try:
            response = urlopen(f"{NGINX_BASE_URL}{path}", timeout=5)
        except HTTPError as error:
            status = error.code
            content_type = error.headers.get("Content-Type", "")
            body = error.read()
        else:
            with response:
                status = response.status
                content_type = response.headers.get("Content-Type", "")
                body = response.read()

        self.assertEqual(status, 200, f"{path} returned HTTP {status}")
        self.assertIn(expected_content_type, content_type)
        self.assertTrue(body, f"{path} returned an empty body")

    def test_stylesheet_is_served_through_nginx(self):
        self.assert_asset_is_served("/style.css", "text/css")

    def test_application_script_is_served_through_nginx(self):
        self.assert_asset_is_served("/app.js", "javascript")


if __name__ == "__main__":
    unittest.main()
