import { parse } from "yaml";
import presetsRaw from "../../knowledge/presets.yaml?raw";
import type { ControlExpenditure, ScenarioInput } from "../quantivis_core";

export interface KnowledgePreset {
  id: string;
  name: string;
  description: string;
  defaultBudgetCap: number;
  scenario: ScenarioInput;
  controls: ControlExpenditure[];
}

interface RawPresetsFile {
  presets: KnowledgePreset[];
}

const parsed = parse(presetsRaw) as RawPresetsFile;

export const KNOWLEDGE_PRESETS: KnowledgePreset[] = parsed.presets ?? [];
