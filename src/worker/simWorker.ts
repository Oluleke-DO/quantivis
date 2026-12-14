import {
  evaluateEnterprisePortfolio,
  type EnterpriseControl,
  type EnterprisePortfolioResult,
  type EnterpriseScenario,
  type SimulationConfig,
} from "../quantivis_core";

export interface WorkerRequest {
  requestId: number;
  scenarios: EnterpriseScenario[];
  controls: EnterpriseControl[];
  budgetCap: number;
  config: SimulationConfig;
}

export interface WorkerResponse {
  requestId: number;
  result?: EnterprisePortfolioResult;
  error?: string;
  durationMs: number;
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const { requestId, scenarios, controls, budgetCap, config } = event.data;
  const start = performance.now();
  try {
    const result = evaluateEnterprisePortfolio(
      scenarios,
      controls,
      budgetCap,
      config
    );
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
