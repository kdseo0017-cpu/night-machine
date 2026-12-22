#!/bin/bash
# Bakes the folds of the dark again (about 20 seconds on four cores) and packs them into ../../baked. Needs g++ with
# OpenMP, and Python with numpy and Pillow (AVIF).
set -e
cd "$(dirname "$0")"
g++ -O3 -march=native -ffast-math -fopenmp -o sheet sheet.cpp
OMP_NUM_THREADS=2 ./sheet lip lip.bin rub=30 gather=0.14 bend=4e-5 rough=0.9 vary=0.6 seed=9 crest=2.6 time=1.8 sub=600 &
OMP_NUM_THREADS=2 ./sheet lie lie.bin rub=20 gather=0.03 gatherS=0.03 bend=1e-4 rough=0.8 time=1.6 sub=600 &
wait
python3 pack.py lip.bin lip --soft=1.3
python3 pack.py lie.bin lie --soft=1.1
