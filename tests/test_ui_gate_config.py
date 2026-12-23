import unittest
import json

from ui_gate_config import load_gate_config, origin_headers, sanitize_request_body


class UiGateConfigTests(unittest.TestCase):
    def test_reads_admin_password_from_environment(self):
        base, username, password = load_gate_config({
            "BRYCEN_UI_GATE_BASE_URL": "http://127.0.0.1:8770",
            "BRYCEN_BPO3D_ADMIN_PASSWORD": "scratch-only-test-password",
        })

        self.assertEqual(base, "http://127.0.0.1:8770")
        self.assertEqual(username, "admin")
        self.assertEqual(password, "scratch-only-test-password")

    def test_requires_admin_password_without_default(self):
        with self.assertRaisesRegex(RuntimeError, "BRYCEN_BPO3D_ADMIN_PASSWORD"):
            load_gate_config({})

    def test_api_requests_include_same_origin_header(self):
        self.assertEqual(
            origin_headers("http://localhost:8770", "access-token"),
            {
                "Content-Type": "application/json",
                "Origin": "http://localhost:8770",
                "Authorization": "Bearer access-token",
            },
        )

    def test_redacts_credentials_and_tokens_from_request_logs(self):
        payload = (
            '{"username":"admin","password":"secret-value",'
            '"refresh_token":"refresh-value","safe":"visible"}'
        )

        self.assertEqual(json.loads(sanitize_request_body(payload)), {
            "username": "admin",
            "password": "[REDACTED]",
            "refresh_token": "[REDACTED]",
            "safe": "visible",
        })


if __name__ == "__main__":
    unittest.main()
