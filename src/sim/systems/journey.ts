import type { System } from '../../core/types';

/**
 * FOUNDATION DEMO SYSTEM. The machine moves at the speed of its drive setting; crossing a zone
 * boundary emits an event; reaching the end wins. Replaced by the real engine/power rules in the
 * first content layer. Runs on the real clock: the machine keeps moving during a fight.
 */
export const journeySystem: System = {
  id: 'journey',
  clock: 'real',
  update(ctx) {
    const { journey } = ctx.state;
    const cfg = ctx.config.journey;
    journey.distance = Math.min(cfg.length, journey.distance + cfg.speeds[journey.drive] * ctx.dt);
    const zone = Math.min(Math.floor(journey.distance / cfg.zoneLength), Math.ceil(cfg.length / cfg.zoneLength) - 1);
    if (zone !== journey.zone) {
      journey.zone = zone;
      ctx.emit({ type: 'journey.zone', zone });
    }
    if (journey.distance >= cfg.length) ctx.end('win', 'The machine reached its destination.');
  },
};
