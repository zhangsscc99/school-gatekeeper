#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "=== [1/2] Running Unit Tests (node --test) ==="
node --test tests/unit/*.test.mjs

echo ""
echo "=== [2/2] Running Playwright E2E (390x844 touch, --repeat-each=3) ==="
npx playwright test --repeat-each=3

echo ""
echo "=== ALL VERIFICATION CHECKS PASSED ==="
