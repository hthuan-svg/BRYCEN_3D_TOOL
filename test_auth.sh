#!/bin/bash
# Test health check via nginx
echo "=== Health check ==="
curl -s http://localhost/api/health

echo ""
echo "=== Login test ==="
curl -s -X POST http://localhost/api/auth/login -H "Content-Type: application/json" -d '{"username":"admin","password":"${BRYCEN_BPO3D_ADMIN_PASSWORD:?Set BRYCEN_BPO3D_ADMIN_PASSWORD}"}'

echo ""
echo "=== Test with token ==="
TOKEN=$(curl -s -X POST http://localhost/api/auth/login -H "Content-Type: application/json" -d '{"username":"admin","password":"${BRYCEN_BPO3D_ADMIN_PASSWORD:?Set BRYCEN_BPO3D_ADMIN_PASSWORD}"}' | python3 -c "import sys, json; print(json.load(sys.stdin)['access_token'])" 2>/dev/null)
if [ ! -z "$TOKEN" ]; then
    echo "Token: ${TOKEN:0:30}..."
    curl -s -H "Authorization: Bearer $TOKEN" http://localhost/api/auth/me
else
    echo "No token received"
fi