#!/bin/bash
# Add access_token_hash column to user_sessions table
echo "=== Adding access_token_hash column ==="
echo ${BRYCEN_SUDO_PASSWORD:?Set BRYCEN_SUDO_PASSWORD} | sudo -S docker compose exec -T db psql -U postgres -d brycen -c "ALTER TABLE user_sessions ADD COLUMN IF NOT EXISTS access_token_hash VARCHAR(255);"

echo ""
echo "=== Verify column added ==="
echo ${BRYCEN_SUDO_PASSWORD:?Set BRYCEN_SUDO_PASSWORD} | sudo -S docker compose exec -T db psql -U postgres -d brycen -c "\d user_sessions"