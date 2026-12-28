#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
: "${ANDROID_HOME:?Set ANDROID_HOME to the Android SDK}"
: "${KITNA_KEYSTORE:?Set KITNA_KEYSTORE to the private PKCS12 file}"
: "${KITNA_PASSWORD_FILE:?Set KITNA_PASSWORD_FILE to the private password file}"
tools="$ANDROID_HOME/build-tools/35.0.0"
./gradlew assembleRelease
unsigned=build/outputs/apk/release/kitna-re-release-unsigned.apk
signed=build/kitna-re.apk
"$tools/apksigner" sign --ks "$KITNA_KEYSTORE" --ks-key-alias kitna-re \
  --ks-pass "file:$KITNA_PASSWORD_FILE" --v4-signing-enabled false \
  --out "$signed" "$unsigned"
"$tools/zipalign" -c 4 "$signed"
report=$("$tools/apksigner" verify --print-certs --verbose "$signed")
printf '%s\n' "$report"
digest=$(echo "$report" | awk '/^Signer #1 certificate SHA-256 digest:/ {print $NF}')
expected=$(node -p 'require("../public/.well-known/assetlinks.json")[0].target.sha256_cert_fingerprints[0].replaceAll(":","").toLowerCase()')
if [[ "$digest" != "$expected" || -z "$digest" ]]; then
  echo 'Signing certificate does not match assetlinks.json' >&2
  exit 1
fi
mkdir -p ../public/downloads
cp "$signed" ../public/downloads/kitna-re.apk
