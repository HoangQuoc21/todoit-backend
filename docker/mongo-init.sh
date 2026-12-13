#!/usr/bin/env bash
set -euo pipefail

mongo() {
  mongosh 'mongodb://mongodb:27017/admin?directConnection=true&serverSelectionTimeoutMS=1000' \
    --quiet --username "$MONGO_INITDB_ROOT_USERNAME" \
    --password "$MONGO_INITDB_ROOT_PASSWORD" --eval "$1"
}

wait_for_mongo() {
  local check="$1"
  for ((attempt = 0; attempt < 60; attempt++)); do
    if mongo "$check" >/dev/null 2>&1; then
      return
    fi
    sleep 1
  done

  echo "Timed out waiting for MongoDB" >&2
  return 1
}

wait_for_mongo 'if (!db.adminCommand({ ping: 1 }).ok) quit(1)'
mongo '
  try {
    rs.status()
  } catch (error) {
    if (error.code !== 94) throw error
    const result = rs.initiate({
      _id: "rs0",
      members: [{ _id: 0, host: "mongodb:27017" }],
    })
    if (!result.ok) throw new Error(result.errmsg)
  }
'
wait_for_mongo 'if (!db.hello().isWritablePrimary || db.hello().setName !== "rs0") quit(1)'
