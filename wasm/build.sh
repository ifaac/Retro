#!/usr/bin/env bash
set -euo pipefail

mkdir -p dist

em++ gravity_core.cpp \
  -std=c++17 \
  -O3 \
  -fno-fast-math \
  -ffp-contract=off \
  -Wall -Wextra -Werror \
  -sWASM=1 \
  -sMODULARIZE=1 \
  -sEXPORT_NAME=createGravityCore \
  -sENVIRONMENT=web,node \
  -sALLOW_MEMORY_GROWTH=1 \
  -sFILESYSTEM=0 \
  -sEXPORTED_RUNTIME_METHODS='["HEAPF64"]' \\
  -sEXPORTED_FUNCTIONS='["_malloc","_free","_gravity_newtonian_zonal","_gravity_eih1pn_zonal"]' \
  -o dist/gravity-core.js
