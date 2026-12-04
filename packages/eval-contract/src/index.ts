// Single source of truth for the runtime <-> evaluation boundary.
//
// The bridge is a versioned HTTP + JSON contract. Neither repository imports
// the other's source tree; Hearth OS owns scenario execution and emits a
// scenario-report/1 document, Hearth Eval owns scoring, storage and display.
export const EVAL_CONTRACT_VERSION = "1.0.0";

export * from "./scenario.ts";
