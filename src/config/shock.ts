/** The shockwave launcher (docs/design/raids-screen.md, 3.4). All its numbers are [for testing], from there. */
export interface ShockConfig {
  /** The item it is loaded with. */
  charge: string;
  /** Tiles in each row, straight out from the wall tile aimed at. */
  rows: number[];
  /** Tiles a monster is pushed, and the damage it takes from that, shell or not. */
  push: number;
  damage: number;
  /** Kills count for this. */
  weapon: string;
  /** Then it stands still, and after that walks slower by this share. */
  standSeconds: number;
  slowSeconds: number;
  slowBy: number;
  /** Charges kept in the combat racks for each otter of the crew, those in the launchers included. */
  perGear: number;
}

export const shock: ShockConfig = {
  charge: 'charge',
  rows: [1, 3, 5],
  push: 2,
  damage: 1,
  weapon: 'shockwave',
  standSeconds: 2,
  slowSeconds: 3.5,
  slowBy: 0.3,
  perGear: 2,
};
