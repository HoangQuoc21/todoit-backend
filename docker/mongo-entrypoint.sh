#!/usr/bin/env bash
set -euo pipefail

keyfile=/data/configdb/replica.key
if [[ ! -s "$keyfile" ]]; then
  umask 077
  head -c 512 /dev/urandom | base64 -w 0 > "$keyfile.tmp"
  mv "$keyfile.tmp" "$keyfile"
fi

chown mongodb:mongodb "$keyfile"
chmod 400 "$keyfile"

# Use the Docker hostname so initialization waits for the final mongod, which
# accepts network connections after the image finishes seeding the database.
bash /opt/todoit/mongo-init.sh &
exec docker-entrypoint.sh mongod --replSet rs0 --keyFile "$keyfile" --bind_ip_all
