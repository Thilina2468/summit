#!/bin/sh
# ─────────────────────────────────────────────────────────────────────────────
# Garage bootstrap (idempotent)
#
# Brings a single-node Garage cluster online and provisions the dev key + buckets.
# Safe to re-run: every step checks current state before mutating.
#
# Env expected (set by docker-compose):
#   GARAGE_RPC_SECRET     matches infra/garage/garage.toml
#   GARAGE_ADMIN_TOKEN    matches infra/garage/garage.toml [admin].admin_token
#   GARAGE_HOST           e.g. "garage" (resolves via Docker DNS)
# ─────────────────────────────────────────────────────────────────────────────
set -eu

GARAGE_BIN="/garage"
KEY_NAME="summit-app"
ACCESS_KEY="GK0123456789abcdef01234567"
SECRET_KEY="7c2f6b8e9d4a3f1c5b8e2d9a7c4f1b6e9d2a5c8f3b6e9d2a7c4f1b6e9d2a5c8f"
BUCKETS="recordings exports attachments"
ZONE="dc1"
CAPACITY="1G"

GARAGE_HOST="${GARAGE_HOST:-garage}"
ADMIN_URL="http://${GARAGE_HOST}:3903"

log() { echo "[garage-init] $*"; }

# ── 1. Wait for the Garage admin API to respond ─────────────────────────────
log "waiting for garage admin API at ${ADMIN_URL}..."
i=0
until wget -q --header="Authorization: Bearer ${GARAGE_ADMIN_TOKEN}" -O - "${ADMIN_URL}/v1/status" >/dev/null 2>&1; do
  i=$((i + 1))
  if [ "${i}" -ge 30 ]; then
    log "ERROR: garage admin API did not respond within ~60s"
    exit 1
  fi
  sleep 2
done
log "garage admin API is reachable"

# ── 2. Get the local node's full id via admin API ───────────────────────────
NODE_ID="$(
  wget -q --header="Authorization: Bearer ${GARAGE_ADMIN_TOKEN}" -O - "${ADMIN_URL}/v1/status" \
    | jq -r '.nodes[0].id'
)"

if [ -z "${NODE_ID}" ]; then
  log "ERROR: could not extract node id from admin API"
  wget -q --header="Authorization: Bearer ${GARAGE_ADMIN_TOKEN}" -O - "${ADMIN_URL}/v1/status" || true
  exit 1
fi
log "local node id: ${NODE_ID}"

# Point the CLI at this node for all subsequent RPC calls.
export GARAGE_RPC_HOST="${NODE_ID}@${GARAGE_HOST}:3901"

# ── 3. Apply layout if not already applied ──────────────────────────────────
NODE_PREFIX="$(echo "${NODE_ID}" | cut -c1-16)"
if "${GARAGE_BIN}" layout show 2>/dev/null | grep -qE "^${NODE_PREFIX}"; then
  log "layout already applied for node ${NODE_PREFIX}, skipping assign"
else
  log "assigning layout: zone=${ZONE} capacity=${CAPACITY}"
  "${GARAGE_BIN}" layout assign -z "${ZONE}" -c "${CAPACITY}" "${NODE_PREFIX}"
  "${GARAGE_BIN}" layout apply --version 1
  log "layout applied"
fi

# ── 4. Import the deterministic dev key (idempotent) ────────────────────────
if "${GARAGE_BIN}" key info "${KEY_NAME}" >/dev/null 2>&1; then
  log "key '${KEY_NAME}' already exists, skipping import"
else
  log "importing key '${KEY_NAME}'"
  "${GARAGE_BIN}" key import --yes -n "${KEY_NAME}" "${ACCESS_KEY}" "${SECRET_KEY}"
fi

# ── 5. Create buckets and grant the key read/write/owner on each ────────────
for b in ${BUCKETS}; do
  if "${GARAGE_BIN}" bucket info "${b}" >/dev/null 2>&1; then
    log "bucket '${b}' already exists"
  else
    log "creating bucket '${b}'"
    "${GARAGE_BIN}" bucket create "${b}"
  fi
  "${GARAGE_BIN}" bucket allow --read --write --owner "${b}" --key "${KEY_NAME}" >/dev/null
done

# ── 6. Summary ──────────────────────────────────────────────────────────────
log "─────────────────────────────────────────────────────────────"
log "Garage ready."
log "  endpoint: http://${GARAGE_HOST}:3900"
log "  region:   garage"
log "  key:      ${KEY_NAME} (${ACCESS_KEY})"
log "  buckets:  ${BUCKETS}"
log "─────────────────────────────────────────────────────────────"
