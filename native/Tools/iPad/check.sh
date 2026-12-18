#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
xcrun swiftc -swift-version 5 -warnings-as-errors -target "$(uname -m)-apple-macos14.0" \
    Device.swift Install.swift Checks.swift -o "$work/check"
"$work/check"
