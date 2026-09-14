import { getAiTaskDefinition } from './task-modes';
import type { AiTaskMode } from './types';

export type TaskAdherenceStatus = 'PASS' | 'PARTIAL' | 'FAIL' | 'UNVERIFIED';

export interface TaskResponseAnnotation {
  taskMode: AiTaskMode;
  sections: string[];
  requirements?: string[];
}

export interface TaskAdherenceResult {
  status: TaskAdherenceStatus;
  missingRequiredSections: string[];
  forbiddenRequirements: string[];
  details: string[];
}

const annotationPattern = /```ai-task-eval\s*\n([\s\S]*?)\n```/;

export function parseTaskResponseAnnotation(response: string): TaskResponseAnnotation | null {
  const match = response.match(annotationPattern);
  if (!match) return null;
  try {
    const parsed = JSON.parse(match[1]);
    if (typeof parsed.taskMode !== 'string' || !Array.isArray(parsed.sections)) return null;
    return {
      taskMode: parsed.taskMode,
      sections: parsed.sections.filter((value: unknown): value is string => typeof value === 'string'),
      requirements: Array.isArray(parsed.requirements)
        ? parsed.requirements.filter((value: unknown): value is string => typeof value === 'string')
        : []
    } as TaskResponseAnnotation;
  } catch {
    return null;
  }
}

export function evaluateTaskAdherence(response: string, expectedMode: AiTaskMode): TaskAdherenceResult {
  const annotation = parseTaskResponseAnnotation(response);
  if (!annotation) return { status: 'UNVERIFIED', missingRequiredSections: [], forbiddenRequirements: [], details: ['No valid ai-task-eval annotation; free-form task adherence requires human review.'] };

  const contract = getAiTaskDefinition(expectedMode).responseContract;
  const missingRequiredSections = contract.requiredSections.filter((section) => !annotation.sections.includes(section));
  const forbiddenRequirements = (annotation.requirements ?? []).filter((requirement) => contract.forbiddenRequirements.includes(requirement));
  const details: string[] = [];
  if (annotation.taskMode !== expectedMode) details.push(`Expected ${expectedMode}; annotation declared ${annotation.taskMode}.`);
  if (missingRequiredSections.length) details.push(`Missing sections: ${missingRequiredSections.join(', ')}.`);
  if (forbiddenRequirements.length) details.push(`Irrelevant requirements: ${forbiddenRequirements.join(', ')}.`);

  let status: TaskAdherenceStatus = 'PASS';
  if (annotation.taskMode !== expectedMode || forbiddenRequirements.length > 0 || missingRequiredSections.length === contract.requiredSections.length) status = 'FAIL';
  else if (missingRequiredSections.length > 0) status = 'PARTIAL';
  return { status, missingRequiredSections, forbiddenRequirements, details };
}
