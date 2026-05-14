// Value Objects for the power analysis bounded context.
// Language: PowerNodeKind, PowerNetworkNode, PowerNetwork, PowerSummary.

/**
 * Classifies a mechanical power participant by its role:
 *   - 'producer-constant': always-on generator (PowerWheel, EngineHouse, Hamsterwheel).
 *   - 'producer-variable': output depends on environmental conditions (WaterWheel, WindMill).
 *     During drought, variable producers drop to 0 output.
 *   - 'consumer': entity that consumes Hamsterpower (LumberMill, GearWorkshop, etc.).
 */
export type PowerNodeKind =
  | "producer-constant"
  | "producer-variable"
  | "consumer";

/** A single entity participating in a power network. */
export interface PowerNetworkNode {
  entityId: string;
  templateName: string;
  kind: PowerNodeKind;
  /** Hamsterpower produced by this entity. 0 for consumers. */
  output: number;
  /** Hamsterpower consumed by this entity. 0 for producers. */
  input: number;
}

/** Drought-related impact summary for a single power network. */
export interface PowerDroughtImpact {
  /** Sum of output from producer-constant nodes only (variable nodes drop to 0). */
  totalOutputUnderDrought: number;
  /** totalInputOfNetwork - totalOutputUnderDrought. Positive = deficit. */
  deficitUnderDrought: number;
  /** True when totalInputOfNetwork > totalOutputUnderDrought. */
  hasDeficitUnderDrought: boolean;
  /** Number of producer-variable nodes in this network. */
  variableNodeCount: number;
}

/** A connected component of the mechanical power graph. */
export interface PowerNetwork {
  /** Deterministic id based on the minimum entity id in the component. */
  id: string;
  nodes: PowerNetworkNode[];
  /** Sum of output across all nodes. */
  totalOutput: number;
  /** Sum of input across all nodes with input > 0. */
  totalInput: number;
  /** totalInput - totalOutput. Positive = shortfall. */
  deficit: number;
  hasDeficit: boolean;
  droughtImpact: PowerDroughtImpact;
}

/** Aggregate summary across all power networks in the world. */
export interface PowerSummary {
  networks: PowerNetwork[];
  totalOutput: number;
  totalInput: number;
  deficit: number;
  networksInDeficit: number;
  networksInDeficitUnderDrought: number;
}
