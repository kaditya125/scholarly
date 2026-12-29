import type { MascotActionName } from '../components/dashboard/StudentMascotStage';

/** Sent by the layout when the navigation on the left opens; `detail.drawer` on phones. */
export const NAV_OPENED_EVENT = 'sadhya:nav-opened';

const STEP_GESTURE: Record<string, MascotActionName> = {
  profile: 'Nod_Yes',
  notebook: 'Explain',
  assessment: 'Thinking',
  chat: 'Wave_Greeting',
  explore: 'Look_Around',
};

/** Points at a getting-started card, then acts out the step; a finished step earns a thumbs-up. */
export function stepHint(stepId: string, done: boolean, point: MascotActionName): MascotActionName[] {
  return [point, done ? 'Thumbs_Up' : STEP_GESTURE[stepId] ?? 'Smile'];
}
