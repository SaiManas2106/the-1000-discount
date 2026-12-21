#!/usr/bin/env bash
# Run from verification/shopify on Linux x86-64.
set -euo pipefail
test "$(uname -sm)" = 'Linux x86_64' || { echo 'This reproduction recipe targets Linux x86-64.' >&2; exit 1; }
mkdir -p tools
fetch() {
  local url="$1" file="$2" expected="$3"
  curl -q --proto '=https' --proto-redir '=https' --fail --silent --show-error --location --retry 2 --max-time 120 -o "$file" "$url"
  printf '%s  %s\n' "$expected" "$file" | sha256sum --check
}

fetch https://github.com/Shopify/function-runner/releases/download/v9.2.4/function-runner-x86_64-linux-v9.2.4.gz \
  tools/runner.gz d2ec87aee3d79673331ef1111d1ebbdc1187212a2d539235a04d3dc80b2d1fbe
fetch https://github.com/bytecodealliance/javy/releases/download/v9.1.0/javy-x86_64-linux-v9.1.0.gz \
  tools/javy.gz a68b122d48eb3dfc1b801d4e14c39271fde3638243d3272d206e376ac9189e39
fetch https://cdn.shopify.com/shopifycloud/shopify-functions-javy-plugin/shopify_functions_javy_v4.wasm \
  tools/plugin.wasm b1b5f0d38cb5cd1692fa027db8186b73c3673cacd337bf3d6ee8cf16cac70087
fetch https://raw.githubusercontent.com/Shopify/extensions-templates/54a2dffc7ec90d5b756e2667312708d4ee55a972/functions-cart-checkout-validation-js/schema.graphql \
  tools/schema.graphql a61f3c81e8529d48272eec407fdd776deb8a6cd887596ea600688c5b4e670787
gzip -dc tools/runner.gz > tools/function-runner
gzip -dc tools/javy.gz > tools/javy
chmod +x tools/function-runner tools/javy
tools/function-runner --version
tools/javy --version
