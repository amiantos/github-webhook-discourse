#!/usr/bin/env bash
set -euo pipefail

if [ -z "${1:-}" ]; then
  echo "Usage: $0 <owner/repo>"
  echo "Example: $0 amiantos/impostor"
  exit 1
fi

REPO="$1"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

# Load secret from .env
if [ -f "$SCRIPT_DIR/.env" ]; then
  GITHUB_WEBHOOK_SECRET=$(grep '^GITHUB_WEBHOOK_SECRET=' "$SCRIPT_DIR/.env" | cut -d= -f2-)
else
  echo "Error: .env file not found in $SCRIPT_DIR"
  exit 1
fi

if [ -z "$GITHUB_WEBHOOK_SECRET" ]; then
  echo "Error: GITHUB_WEBHOOK_SECRET not set in .env"
  exit 1
fi

WEBHOOK_URL="https://webhook.bradroot.me/webhook"
EVENTS='["fork","issues","pull_request","release","watch"]'

echo "Creating webhook on $REPO..."

gh api "repos/$REPO/hooks" \
  --method POST \
  --input - <<EOF
{
  "name": "web",
  "active": true,
  "events": $EVENTS,
  "config": {
    "url": "$WEBHOOK_URL",
    "content_type": "json",
    "secret": "$GITHUB_WEBHOOK_SECRET",
    "insecure_ssl": "0"
  }
}
EOF

echo "Webhook created on $REPO"
