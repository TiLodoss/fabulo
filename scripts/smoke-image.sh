#!/usr/bin/env bash
# Runs an image like a deployment (test secret, new volume), waits until Docker reports it healthy,
# runs the @smoke specs against it, then checks that it stops cleanly on SIGTERM and starts again on
# the same volume. Prints the container logs on failure.
# Usage: scripts/smoke-image.sh IMAGE (needs Docker, the dependencies and Playwright's Chromium).
set -euo pipefail

image=${1:?usage: scripts/smoke-image.sh IMAGE}
name=fabulo-smoke
port=${SMOKE_PORT:-3000}

finish() {
  local status=$?
  if [ "$status" -ne 0 ]; then
    echo "--- Container logs" >&2
    docker logs "$name" >&2 || true
  fi
  docker rm --force "$name" > /dev/null 2>&1 || true
  docker volume rm "$name" > /dev/null 2>&1 || true
}
trap finish EXIT

wait_healthy() {
  local status
  for _ in $(seq 60); do
    status=$(docker inspect --format '{{if .State.Running}}{{.State.Health.Status}}{{else}}exited{{end}}' "$name")
    case $status in
      healthy) return 0 ;;
      unhealthy | exited)
        echo "The container is $status." >&2
        return 1
        ;;
    esac
    sleep 2
  done
  echo "The container is still not healthy after 2 minutes." >&2
  return 1
}

docker run --detach --name "$name" --publish "127.0.0.1:$port:3000" \
  --env LOCAL_MODE_TOKEN_SECRET=smoke-test-only --volume "$name:/data" "$image" > /dev/null
wait_healthy

E2E_BASE_URL="http://127.0.0.1:$port" yarn workspace @fabulo/web test:e2e

# Docker sends SIGTERM, then SIGKILL after 10s (exit code 137): the server must exit by itself.
docker stop "$name" > /dev/null
exit_code=$(docker inspect --format '{{.State.ExitCode}}' "$name")
if [ "$exit_code" != 0 ]; then
  echo "The container exited with code $exit_code on SIGTERM." >&2
  exit 1
fi

# A restart on the same volume finds the migrations applied.
docker start "$name" > /dev/null
wait_healthy
echo "The image $image passed the smoke tests."
