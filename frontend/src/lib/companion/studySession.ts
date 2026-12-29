/**
 * How long the student has really been studying: time on a study page, with the page in view and some
 * sign of life. Pure; the app calls tick() now and then.
 */
export const TICK_MS = 30000;
const BREAK_AFTER_MIN = 50;
/** Reading a page takes a while without touching anything. */
const PRESENT_MS = 4 * 60000;
const RESET_MS = 10 * 60000;

export const isStudyPath = (path: string) => /^\/(read|chat|test|quiz|flashcards|research|notebooks|documents|plan|baseline-assessment|assessment)(\/|$)/.test(path);

export class StudySession {
  private active = 0;
  private lastActive = 0;
  private lastTick = 0;
  private toldAt = 0;

  get minutes() { return Math.floor(this.active / 60000); }

  /** Returns the minutes studied when a break is worth suggesting, once per stretch. */
  tick(now: number, s: { path: string; visible: boolean; lastInput: number; inAssessment: boolean }): number | null {
    const passed = Math.min(now - (this.lastTick || now), TICK_MS * 2); // a sleeping laptop is not studying
    this.lastTick = now;
    if (isStudyPath(s.path) && s.visible && now - s.lastInput < PRESENT_MS) {
      this.active += passed;
      this.lastActive = now;
    } else if (now - this.lastActive > RESET_MS) this.reset();
    // Kept back until the test is over
    if (s.inAssessment || this.minutes - this.toldAt < BREAK_AFTER_MIN) return null;
    this.toldAt = this.minutes;
    return this.minutes;
  }

  reset() {
    this.active = 0;
    this.toldAt = 0;
  }
}
export const studySession = new StudySession();
