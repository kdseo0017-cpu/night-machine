#!/bin/bash
# Computes the three bakes of look-dev round 7 and packs them into ../../baked. Run it from this folder after building
# blast and front (see README, "다시 굽는 법"). The raw pictures go to $RAW (default: /tmp/bake-r7) and take a few gigabytes.
#   hero   the fuel mist, the fireball and its smoke      seconds after the round has landed
#   near   the dust wall of the blast's pressure wave     seconds of the script
#   far    the dust wall of the late shock front, with the smoke it finds hanging there (hero/hand.bin)    seconds of the script
# In all three the base stands as a wall without an upper end (pillar.h).
set -e
RAW=${RAW:-/tmp/bake-r7}; mkdir -p "$RAW"
export OMP_WAIT_POLICY=passive
node base.mjs > "$RAW/base.txt"
./blast "$RAW/hero" "$RAW/base.txt" cell=0.1 pic=512 every=1 hand=5.85 end=6.1 front=60 burn=20 buoy=11 mix=0.05 heat=2.8 turb=12 spray=10 sprayDiv=80 slump=5 jet1=0.75 sprayT=0.3 expand=3.6 cool=26 coolLate=7 slowHeat=1.05 slow=0.5 rich=1.1 thinLate=0.05 offX=-0.9 offZ=0.7 wide=0.42 patchy=0.95
./front near "$RAW/base.txt" "$RAW/near" cell=0.15 pic=640 turb=40 big=1.5 sigma=2.2 pick=12 drag=1.4 rough=1.2 thin=0.7 end=5.2
./front far "$RAW/base.txt" "$RAW/far" "$RAW/hero/hand.bin" cell=0.3 pic=896 turb=55 big=1.6 sigma=2.4 sootSigma=1.55 pick=20 low=0.75 ahead=0.12 thin=0.5 hold=0.5 spin=0.25 tail=13 rest=0.02 kick=60 end=9.95
python3 pack.py "$RAW/hero" hero --warp=0.9
python3 pack.py "$RAW/near" near --dust --q=50
python3 pack.py "$RAW/far" far --dust --q=50
