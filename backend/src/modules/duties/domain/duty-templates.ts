import { normalizeDutyTitle } from './swap-engine.js';

export interface DutyTemplate {
  readonly key: string;
  readonly title: string;
  readonly defaultDifficultyPoints: number;
  readonly isBuiltIn: boolean;
}

/**
 * Extensible catalog of default room duties.
 * Add new built-in templates here; room-specific tasks are merged automatically.
 */
export const DEFAULT_DUTY_TEMPLATES: readonly DutyTemplate[] = [
  {
    key: 'fill-water',
    title: 'Fill Water',
    defaultDifficultyPoints: 2,
    isBuiltIn: true,
  },
  {
    key: 'clean-room',
    title: 'Clean Room',
    defaultDifficultyPoints: 3,
    isBuiltIn: true,
  },
  {
    key: 'clean-utensils',
    title: 'Clean Utensils',
    defaultDifficultyPoints: 3,
    isBuiltIn: true,
  },
];

export function mergeDutyTemplates(
  customTasks: readonly { readonly title: string; readonly difficultyPoints: number }[],
): readonly DutyTemplate[] {
  const seen = new Set<string>();
  const result: DutyTemplate[] = [];

  for (const template of DEFAULT_DUTY_TEMPLATES) {
    const normalized = normalizeDutyTitle(template.title);
    if (!seen.has(normalized)) {
      seen.add(normalized);
      result.push(template);
    }
  }

  for (const task of customTasks) {
    const trimmed = task.title.trim();
    const normalized = normalizeDutyTitle(trimmed);
    if (!trimmed || seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    result.push({
      key: normalized.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'custom-duty',
      title: trimmed,
      defaultDifficultyPoints: Math.min(10, Math.max(1, task.difficultyPoints)),
      isBuiltIn: false,
    });
  }

  return result;
}
