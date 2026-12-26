export function light(px: Uint8Array): { bright: number; white: number };
export function eyes(on: Uint8Array, off: Uint8Array, width: number, height: number, spots: readonly { x: number; y: number }[], reach: number, step?: number): { seen: number; there: number };
export function spread(numbers: readonly number[]): { middle: number; worst: number };
export function under(sky: string): void;
