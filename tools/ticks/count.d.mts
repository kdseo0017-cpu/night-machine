export const COUNTS: Record<string, Record<string, readonly RegExp[]>>;
export function withCounters(text: string, path: string, missed?: (name: string) => void): string;
