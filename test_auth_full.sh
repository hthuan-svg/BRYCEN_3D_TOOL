#!/bin/bash
# Test health check via nginx
echo "=== Health check ==="
curl -s http://localhost/api/health

echo ""
echo "=== Login test ==="
RESPONSE=$(curl -s -X POST http://localhost/api/auth/login -H "Content-Type: application/json" -d '{"username":"admin","password":"${BRYCEN_BPO3D_ADMIN_PASSWORD:?Set BRYCEN_BPO3D_ADMIN_PASSWORD}"}')
echo $RESPONSE

echo ""
echo "=== Test /api/auth/me ==="
TOKEN=$(echo $RESPONSE | python3 -c "import sys, json; print(json.load(sys.stdin)['access_token'])" 2>/dev/null)
if [ ! -z "$TOKEN" ]; then
    echo "Token: ${TOKEN:0:30}..."
    curl -s -H "Authorization: Bearer $TOKEN" http://localhost/api/auth/me
else
    echo "No token received"
fi

echo ""
echo "=== Test /api/auth/refresh ==="
REFRESH_TOKEN=$(echo $RESPONSE | python3 -c "import sys, json; print(json.load(sys.stdin)['refresh_token'])" 2>/dev/null)
if [ ! -z "$REFRESH_TOKEN" ]; then
    curl -s -X POST http://localhost/api/auth/refresh -H "Content-Type: application/json" -d "{\"refresh_token\":\"$REFRESH_TOKEN\"}"
else
    echo "No refresh token"
fi

echo ""
echo "=== Test logout ==="
if [ ! -z "$TOKEN" ]; then
    curl -s -X POST http://localhost/api/auth/logout -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN"
else
    echo "No token for logout"
fi

echo ""
echo "=== Test /api/auth/me after logout ==="
if [ ! -z "$TOKEN" ]; then
    curl -s -H "Authorization: Bearer $TOKEN" http://localhost/api/auth/me
else
    echo "No token"
fi