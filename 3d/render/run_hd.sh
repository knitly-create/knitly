#!/bin/bash
# Rendus de présentation HD (débruités avec Intel OIDN)
cd "$(dirname "$0")"
blender -b -P pochette_sim.py -- flat 1600 256 60000 > output/flat.log 2>&1
blender -b -P pochette_sim.py -- close 1600 256 60000 > output/close.log 2>&1
echo DONE > output/hd.done
