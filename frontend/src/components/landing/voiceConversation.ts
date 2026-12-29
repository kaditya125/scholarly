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
  { kind: 'lookup', start: 5.6, end: 8.2, text: 'Checking the official SSC CGL syllabus' },
  { kind: 'line', who: 'sadhya', start: 8.3, end: 15.4, text: 'Haan, SSC CGL Tier 1 maths mein trigonometry aati hai. Syllabus mein yeh mention hai. Aapko ismein koi specific topic padhna hai?' },
  { kind: 'line', who: 'you', start: 16.8, end: 21.5, text: 'Achha. Toh sin²θ + cos²θ = 1 kyun hota hai?' },
  { kind: 'lookup', start: 23.3, end: 25.2, text: 'Checking Sadhya’s study material' },
  { kind: 'line', who: 'sadhya', start: 25.2, end: 30.8, text: 'Yeh trigonometry ki ek bahut hi zaroori identity hai, jise Pythagoras theorem se samjha ja sakta hai', cutOff: true },
  { kind: 'line', who: 'you', start: 30.3, end: 33.7, text: 'Ek second, ruko. Yeh hypotenuse kya hota hai?' },
  { kind: 'line', who: 'sadhya', start: 35.1, end: 42.6, text: 'Hypotenuse ek right-angled triangle mein, jo sabse lambi side hoti hai, use kehte hain. Kya aap Pythagoras theorem ke baare mein jaanna chahte hain?' },
  { kind: 'line', who: 'you', start: 44.0, end: 48.5, text: 'Oh okay, got it! Now give me one quick question to try.' },
  { kind: 'line', who: 'sadhya', start: 50.0, end: 56.5, text: 'Theek hai! Yeh sawaal try karo: agar sin θ = 3/5 hai, toh cos θ ki value kya hogi?' },
];
