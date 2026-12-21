#!/usr/bin/env bash
set -euo pipefail

# Deploy the static SPA build to the server.
# Override SERVER / SSH_PORT / BASE from the environment if needed:
#   SERVER=user@host SSH_PORT=22 BASE=/var/www/pizzason ./scripts/deploy.sh

SERVER="${SERVER:-stumburs@192.168.0.101}"
SSH_PORT="${SSH_PORT:-6922}"
BASE="${BASE:-/var/www/pizzason}"
REL="$(date +%Y%m%d-%H%M%S)"

npm run build

# Upload the new build into its own release folder
ssh -p "$SSH_PORT" "$SERVER" "mkdir -p '$BASE/releases/$REL'"
rsync -az --delete -e "ssh -p $SSH_PORT" build/ "$SERVER:$BASE/releases/$REL/"

# Atomically switch the symlink, then prune old releases (keep the last 5)
ssh -p "$SSH_PORT" "$SERVER" "
  set -e
  ln -sfn '$BASE/releases/$REL' '$BASE/current.tmp' &&
  mv -T '$BASE/current.tmp' '$BASE/current' &&
  cd '$BASE/releases' &&
  ls -1dt */ | tail -n +6 | xargs -r rm -rf
"

echo "Deployed $REL"
