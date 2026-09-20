#!/bin/sh
# Joins js/ into app.bundle.js. Needs Node.js. Run from this folder.
npx esbuild js/app.js --bundle --format=iife --target=es2020 --outfile=app.bundle.js
