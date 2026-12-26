/** When the button to drive does what. */
import { awaitsFuel } from '../sim/battle/travel';
import type { Session } from './session';

/** Is it dark, or about to be, so that a mere direction is enough to drive off? */
export function fleesNow({ sky, sim, hourTicks }: Session): boolean {
  return sky.dark || sky.toDark <= sim.config.battle.era.warningHours * hourTicks;
}

/** Waits the machine for fuel, so that the button calls its way off? Not when it may go on at a word, and not in the dark: to stand there is the end. */
export function callsOff(session: Session): boolean {
  const { travel } = session.board().b;
  return awaitsFuel(travel) && !travel.fueled && !session.sky.dark;
}
