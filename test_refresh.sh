#!/bin/bash
# Login first
RESPONSE=$(curl -s -X POST http://localhost/api/auth/login -H "Content-Type: application/json" -d '{"username":"admin","password":"${BRYCEN_BPO3D_ADMIN_PASSWORD:?Set BRYCEN_BPO3D_ADMIN_PASSWORD}"}')
echo "Login: $RESPONSE"

REFRESH_TOKEN=$(echo $RESPONSE | python3 -c "import sys, json; print(json.load(sys.stdin)['refresh_token'])" 2>/dev/null)
echo "Refresh token: $REFRESH_TOKEN"

# Test refresh
REFRESH_RESPONSE=$(curl -s -X POST http://localhost/api/auth/refresh -H "Content-Type: application/json" -d "{\"refresh_token\":\"$REFRESH_TOKEN\"}")
echo "Refresh response: $REFRESH_RESPONSE"