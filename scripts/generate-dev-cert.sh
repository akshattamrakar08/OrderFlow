#!/usr/bin/env bash
set -euo pipefail

CERT_DIR="${1:-.certs}"
mkdir -p "$CERT_DIR"
openssl req -x509 -newkey rsa:2048 -nodes -days 365 \
  -keyout "$CERT_DIR/localhost-key.pem" \
  -out "$CERT_DIR/localhost-cert.pem" \
  -subj "/CN=orderflow" \
  -addext "subjectAltName=DNS:orderflow,DNS:orderflow.test,DNS:localhost,IP:127.0.0.1,IP:::1"
echo "Wrote $CERT_DIR/localhost-key.pem and $CERT_DIR/localhost-cert.pem"
