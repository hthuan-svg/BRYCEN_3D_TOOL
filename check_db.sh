#!/bin/bash
cd /home/itadmin/brycen-bpo-3d
echo ${BRYCEN_SUDO_PASSWORD:?Set BRYCEN_SUDO_PASSWORD} | sudo -S docker compose exec -T db psql -U postgres -d brycen -c "SELECT user_id, refresh_token_hash, access_token_hash, expires_at, revoked_at FROM user_sessions ORDER BY created_at DESC LIMIT 5;"