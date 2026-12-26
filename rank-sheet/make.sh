#!/bin/sh
# Seven weapons at one scale, day over night. usage: sh make.sh <repository checked out on claude/weapons-autocannon> <empty work folder>
# To compare another body: change the import and the pose of it in ranks.ts, and where it is fetched from below.
# The labels need Pretendard in ~/.fonts (ranksheet.py); in it stand the names and their places.
set -e
HERE=$(cd "$(dirname "$0")" && pwd); REPO=$(cd "$1" && pwd); WORK=$(mkdir -p "$2" && cd "$2" && pwd)
R=$WORK/rank; mkdir "$R"
cd "$REPO"; git fetch -q origin claude/weapons-rail claude/weapons-thermite
git archive HEAD src tools package.json tsconfig.json tsconfig.engine.json | tar -x -C "$R"
ln -s "$REPO/node_modules" "$R/node_modules"
mkdir -p "$R/tools/range/rail"
git show origin/claude/weapons-rail:tools/range/rail/guns.js > "$R/tools/range/rail/guns.js"
git show origin/claude/weapons-thermite:src/ui/look/models/kit/thermite.js > "$R/src/ui/look/models/kit/thermite.js"
rm "$R"/tools/range/packs/*.ts; cp "$HERE/ranks.ts" "$R/tools/range/packs/"
python3 "$HERE/forms.patch.py" "$R/tools/range/forms.ts"
(cd "$R" && node tools/build.mjs forms ranks)
cp "$HERE/ranks.mjs" "$HERE/ranksheet.py" "$WORK/"; cd "$WORK"; node ranks.mjs; python3 ranksheet.py
