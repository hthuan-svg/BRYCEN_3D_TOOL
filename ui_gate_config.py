import json
import os


def load_gate_config(environ=os.environ):
    password = environ.get('BRYCEN_BPO3D_ADMIN_PASSWORD')
    if not password:
        raise RuntimeError('BRYCEN_BPO3D_ADMIN_PASSWORD must be set for the UI gate')
    return (
        environ.get('BRYCEN_UI_GATE_BASE_URL', 'http://localhost:8770'),
        environ.get('BRYCEN_UI_GATE_ADMIN_USERNAME', 'admin'),
        password,
    )


def sanitize_request_body(body):
    try:
        payload = json.loads(body)
    except (TypeError, json.JSONDecodeError):
        return '[unparsed request body omitted]'
    if isinstance(payload, dict):
        for key in ('password', 'refresh_token', 'access_token', 'token'):
            if key in payload:
                payload[key] = '[REDACTED]'
    return json.dumps(payload, ensure_ascii=False)


def origin_headers(base_url, token=None):
    headers = {
        'Content-Type': 'application/json',
        'Origin': base_url.rstrip('/'),
    }
    if token:
        headers['Authorization'] = 'Bearer ' + token
    return headers
