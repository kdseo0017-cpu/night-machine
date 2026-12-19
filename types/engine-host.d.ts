/**
 * The only host APIs the engine (src/core, src/sim, src/config) may use. They exist in both
 * browsers and Node, so headless runs and the browser build behave the same.
 * Used by tsconfig.engine.json, which compiles the engine without DOM or Node types.
 * Add a declaration here only for an API that is deterministic and available on every host.
 */
declare function structuredClone<T>(value: T): T;
