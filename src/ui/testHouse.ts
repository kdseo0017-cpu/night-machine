/** Helper for the tests of the screen, not game code: in a file that imports this, "beginning" starts in the small base of the battle tests. */
import { createGameSim } from '../sim';
import { HOUSE, configWith } from '../sim/battle/testHelpers';
import { SIMS } from './session';

SIMS.beginning = createGameSim(configWith(HOUSE));
