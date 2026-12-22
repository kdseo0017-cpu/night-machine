#!/bin/bash
# Computes the three bakes of look-dev round 7 and packs them into ../../baked. Run it from this folder after building
# blast and front (see README, "다시 굽는 법"). The raw pictures go to $RAW (default: /tmp/bake-r7) and take a few gigabytes.
#   hero   the fuel mist, the fireball and its smoke      seconds after the round has landed
#   near   the dust wall of the blast's pressure wave     seconds of the script
#   far    the dust wall of the late shock front          seconds of the script
set -e
RAW=${RAW:-/tmp/bake-r7}; mkdir -p "$RAW"
node base.mjs > "$RAW/base.txt"
./front near "$RAW/base.txt" "$RAW/near" cell=0.15 pic=640 wind=20 turb=24 sigma=3 pick=8 drag=1.1 rough=1.5 end=5.4
./front far "$RAW/base.txt" "$RAW/far" cell=0.2 pic=1024 end=9.95 turb=34 sigma=2.8 pick=11 low=0.75 ahead=0.14 thin=0.7
./blast "$RAW/hero" cell=0.09 pic=512 end=6.8 every=1 front=60 burn=20 buoy=11 mix=0.05 heat=2.8 turb=12 spray=10 sprayDiv=80 slump=5 jet1=0.4 sprayT=0.3 expand=3.6 cool=26 coolLate=7 slowHeat=1.05 slow=0.5 rich=1.1 thinLate=0.05
python3 pack.py "$RAW/hero" hero --warp=0.9
python3 pack.py "$RAW/near" near --dust --q=50
python3 pack.py "$RAW/far" far --dust --q=50
