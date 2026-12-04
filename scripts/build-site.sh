#!/bin/sh
# Assembles the landing page in _site/: the pages, the logo, the icons and the images they use.
set -eu
cd "$(dirname "$0")/.."
rm -rf _site
cp -R site _site
cp static/logo.svg static/icons/apple-touch-icon.png _site/
mkdir -p _site/images/es
cp docs/images/*.webp docs/images/og.png _site/images/
cp docs/images/es/*.webp docs/images/es/og.png _site/images/es/
