/**
 * The recorded conversation played on the landing page.
 *
 * Recorded 29 December 2026 against the production voice setup: the same model, voice (Kore),
 * system prompt and tools as `voiceGateway.ts`, with the student's lines streamed in at speaking
 * pace. Sadhya's replies are what came back, unedited. Two waits for a lookup were shortened and
 * the opening greeting was left off; nothing was cut from inside a reply. The one reply that stops
 * short does so because the student talked over it.
 *
 * Times are seconds into the clip, measured from the audio. If the clip is re-recorded, every
 * number and line here has to be redone with it.
 */
export const VOICE_CLIP = {
  src: '/media/voice-conversation-ssc-cgl.mp3',
  duration: 57.3,
};

export type VoiceEntry =
  | { kind: 'line'; who: 'you' | 'sadhya'; start: number; end: number; text: string; cutOff?: boolean }
  | { kind: 'lookup'; start: number; end: number; text: string };

export const VOICE_ENTRIES: VoiceEntry[] = [
  { kind: 'line', who: 'you', start: 0.3, end: 4.0, text: 'SSC CGL ke Tier 1 maths mein trigonometry aati hai kya?' },
  { kind: 'lookup', start: 5.6, end: 8.2, text: 'Checked the official SSC CGL syllabus, ssc.gov.in' },
  { kind: 'line', who: 'sadhya', start: 8.3, end: 15.4, text: 'Haan, SSC CGL Tier 1 maths mein trigonometry aati hai. Syllabus mein yeh mention hai. Aapko ismein koi specific topic padhna hai?' },
  { kind: 'line', who: 'you', start: 16.8, end: 21.5, text: 'Achha. Toh sin²θ + cos²θ = 1 kyun hota hai?' },
  { kind: 'lookup', start: 23.3, end: 25.2, text: 'Checked Sadhya’s study material' },
  { kind: 'line', who: 'sadhya', start: 25.2, end: 30.8, text: 'Yeh trigonometry ki ek bahut hi zaroori identity hai, jise Pythagoras theorem se samjha ja sakta hai', cutOff: true },
  { kind: 'line', who: 'you', start: 30.3, end: 33.7, text: 'Ek second, ruko. Yeh hypotenuse kya hota hai?' },
  { kind: 'line', who: 'sadhya', start: 35.1, end: 42.6, text: 'Hypotenuse ek right-angled triangle mein, jo sabse lambi side hoti hai, use kehte hain. Kya aap Pythagoras theorem ke baare mein jaanna chahte hain?' },
  { kind: 'line', who: 'you', start: 44.0, end: 48.5, text: 'Oh okay, got it! Now give me one quick question to try.' },
  { kind: 'line', who: 'sadhya', start: 50.0, end: 56.5, text: 'Theek hai! Yeh sawaal try karo: agar sin θ = 3/5 hai, toh cos θ ki value kya hogi?' },
];

export const VOICE_MOMENTS = [
  { at: 0, until: 16, title: 'It checks before it answers', body: 'Asked about the paper, it looks in the syllabus the commission published. If it does not have one, it says so.' },
  { at: 24.6, until: 34.9, title: 'It stops when you cut in', body: 'Talk over it mid-sentence. It goes quiet and listens to the new question.' },
  { at: 34.9, until: 43.5, title: 'It follows your doubt', body: 'The small question gets answered first, and then it offers to go back.' },
  { at: 43.5, until: 57.3, title: 'It keeps up with how you talk', body: 'Hindi, English or both in one sentence. You never pick a language.' },
];

/** Loudness of the clip in 112 equal slices, 0–100, so the timeline shows the real recording. */
export const VOICE_PEAKS = [49, 64, 85, 86, 66, 68, 79, 75, 0, 0, 0, 0, 0, 0, 0, 0, 82, 80, 95, 86, 73, 81, 57, 65, 100, 68, 60, 90, 61, 75, 39, 0, 28, 52, 62, 52, 56, 57, 61, 61, 63, 74, 16, 0, 0, 0, 0, 0, 0, 69, 82, 78, 90, 82, 48, 81, 68, 80, 80, 70, 55, 25, 59, 69, 64, 48, 0, 0, 2, 74, 78, 77, 74, 46, 74, 75, 70, 72, 28, 78, 60, 73, 64, 35, 0, 1, 87, 72, 70, 53, 69, 89, 82, 60, 52, 0, 0, 1, 79, 84, 61, 35, 74, 71, 73, 62, 52, 77, 69, 78, 50, 0];
