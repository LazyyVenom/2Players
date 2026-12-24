#!/bin/sh
# Builds, uploads to DEPLOY_HOST and, with --restart, restarts the matchmaking server.
set -e
cd "$(dirname "$0")/.."
npm run build
[ -f .env.deploy ] && . ./.env.deploy
H=${DEPLOY_HOST:?Set DEPLOY_HOST, for example user@example.com, in .env.deploy}
export COPYFILE_DISABLE=1
ssh -o BatchMode=yes $H 'cat > /srv/2players/server.mjs.new && chmod 644 /srv/2players/server.mjs.new && mv /srv/2players/server.mjs.new /srv/2players/server.mjs' < apps/server/dist/server.mjs
# Assets first, then index.html, so a page never points at a file that is not there yet.
tar --no-xattrs -cf - -C apps/web/dist assets | ssh -o BatchMode=yes $H 'mkdir -p /var/www/2players && tar --no-same-owner -xf - -C /var/www/2players'
tar --no-xattrs -cf - -C apps/web/dist --exclude ./assets . | ssh -o BatchMode=yes $H 'tar --no-same-owner -xf - -C /var/www/2players && chmod -R a+rX /var/www/2players'
[ "$1" = --restart ] && ssh -o BatchMode=yes $H 'systemctl restart 2players' || true
