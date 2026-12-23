// The kit's register: every thing under its id. A module has build(options) and pose(object, state, time); most also
// have states (worth showing), size [w, h] in tiles, air(fx, state, time) for smoke and sparks, and spots to stand on.
import * as wall from './wall.js';
import * as door from './door.js';
import * as deck from './deck.js';
import * as pod from './pod.js';
import * as anchor from './anchor.js';
import * as collector from './collector.js';
import * as walkway from './walkway.js';
import * as step from './step.js';
import * as goods from './goods.js';
import * as rack from './rack.js';
import * as freezer from './freezer.js';
import * as combatRack from './combatrack.js';
import * as drill from './drill.js';
import * as rig from './derrick.js';
import * as handdrill from './handdrill.js';
import * as vein from './vein.js';
import * as smelter from './smelter.js';
import * as stove from './stove.js';
import * as bed from './bed.js';
import * as hospital from './hospital.js';
import * as mushroom from './mushroom.js';
import * as potato from './potato.js';
import * as fiberwood from './fiberwood.js';
import * as workbench from './workbench.js';
import * as research from './research.js';
import * as refinery from './refinery.js';
import * as heart from './heart.js';
import * as lever from './lever.js';
import * as turret from './turret.js';
import * as mortar from './mortar.js';
import * as otter from './otter.js';
import * as monster from './monster.js';

export const KIT = { wall, door, deck, pod, anchor, collector, walkway, step, goods, rack, freezer, combatRack, drill, rig, handdrill, vein, smelter, stove, bed, hospital, mushroom, potato, fiberwood, workbench, research, refinery, heart, lever, turret, mortar, otter, monster };
