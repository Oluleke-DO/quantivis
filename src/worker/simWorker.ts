import {
  evaluatePortfolio,
  type ControlExpenditure,
  type PortfolioResult,
  type ScenarioInput,
  type SimulationConfig,
} from "../quantivis_core";

export interface WorkerRequest {
  requestId: number;
  scenario: ScenarioInput;
  controls: ControlExpenditure[];
  budgetCap: number;
  config: SimulationConfig;
}

export interface WorkerResponse {
  requestId: number;
  result?: PortfolioResult;
  error?: string;
  durationMs: number;
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const { requestId, scenario, controls, budgetCap, config } = event.data;
  const start = performance.now();
  try {
    const result = evaluatePortfolio(scenario, controls, budgetCap, config);
    const response: WorkerResponse = {
      requestId,
      result,
      durationMs: Math.round(performance.now() - start),
    };
    self.postMessage(response);
  } catch (err) {
    const response: WorkerResponse = {
      requestId,
      error: err instanceof Error ? err.message : "Simulation error",
      durationMs: Math.round(performance.now() - start),
    };
    self.postMessage(response);
  }
};
