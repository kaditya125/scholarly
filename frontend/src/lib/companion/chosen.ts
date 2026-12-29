import type { CompanionId } from '../../components/dashboard/StudentMascotStage';

/** Chosen on the dashboard; the same companion appears everywhere. */
export const chosenCompanion = (): CompanionId => {
  try {
    return localStorage.getItem('sadhya_companion_v1') === 'female' ? 'female' : 'male';
  } catch {
    return 'male';
  }
};
export const canUseWebGL = () => {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
};
export const prefersStill = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
