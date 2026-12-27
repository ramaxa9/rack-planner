#!/bin/sh
set -eu

ROOT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$ROOT_DIR"

IMAGE_NAME=${IMAGE_NAME:-ramaxa9/rack-planner}
VERSION=$(node -p "require('./package.json').version")
VERSION_TAG="$IMAGE_NAME:$VERSION"
LATEST_TAG="$IMAGE_NAME:latest"

echo "Building project..."
npm run build

echo "Building Docker image..."
docker build --tag "$VERSION_TAG" --tag "$LATEST_TAG" .

if [ -n "${DOCKER_USERNAME:-}" ] || [ -n "${DOCKER_PASSWORD:-}" ]; then
  if [ -z "${DOCKER_USERNAME:-}" ] || [ -z "${DOCKER_PASSWORD:-}" ]; then
    echo "Set both DOCKER_USERNAME and DOCKER_PASSWORD to authenticate." >&2
    exit 1
  fi

  printf '%s' "$DOCKER_PASSWORD" | docker login --username "$DOCKER_USERNAME" --password-stdin
fi

echo "Pushing Docker image..."
docker push "$VERSION_TAG"
docker push "$LATEST_TAG"
