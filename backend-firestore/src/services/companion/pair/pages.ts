/**
 * What each page of Sadhya is for, as the companions may describe it. Only what the page really does.
 *
 * The browser sends a key from this list, never a URL: an address can carry a document id, an invite
 * code or a reset token. frontend/src/lib/companion/pair/pages.ts maps routes to the same keys, and a
 * frontend test fails when the two lists differ or a route has no entry.
 */
export interface PageKnowledge {
  title: string;
  does: string;
  /** Things a person can do here. */
  can: string[];
  /** Pages worth suggesting from here. */
  next: PageKey[];
}

const define = <K extends string>(pages: Record<K, Omit<PageKnowledge, 'next'> & { next?: string[] }>) => pages;

const PAGES = define({
  signup: { title: 'Create account', does: 'Creates a student or teacher account by email, Google or GitHub.', can: ['choose student or teacher', 'sign up with email, Google or GitHub'] },
  signin: { title: 'Sign in', does: 'Signs in to an existing account and resets a forgotten password.', can: ['sign in', 'ask for a password reset link'] },
  verify_email: { title: 'Verify email', does: 'Waits for the person to open the link sent to their email.', can: ['confirm the email is verified', 'send the link again', 'use another email'] },
  select_role: { title: 'Choose role', does: 'Asks whether the account is for a student or a teacher. Only support can change it later.', can: ['choose student or teacher'] },
  consent: { title: 'Terms and privacy step', does: 'Shows a short summary of the terms and privacy policy with links to the full text. The person decides whether to agree.', can: ['read the summary', 'open the full policies'], next: ['terms', 'privacy'] },
  onboarding: { title: 'Set-up', does: 'Asks for the exam, paper, subjects, own level, optional target and study preferences.', can: ['choose an exam', 'choose subjects', 'say how prepared they feel', 'finish later'], next: ['baseline', 'dashboard'] },
  teacher_onboarding: { title: 'Teacher set-up', does: 'Collects the teacher’s subjects, experience and introduction for their profile.', can: ['fill in the teaching profile'], next: ['teach'] },
  terms: { title: 'Terms of Service', does: 'The rules for using Sadhya.', can: ['read the terms'], next: ['privacy', 'refunds'] },
  privacy: { title: 'Privacy Policy', does: 'Explains what data Sadhya collects, why, and how to have it deleted.', can: ['read the policy'], next: ['terms'] },
  refunds: { title: 'Refund policy', does: 'Explains when a payment is refunded.', can: ['read the policy'], next: ['support'] },
  security: { title: 'Security', does: 'Explains how accounts and data are protected.', can: ['read about security'] },
  policies: { title: 'Policies', does: 'Collects every Sadhya policy in one place.', can: ['open a policy'] },
  baseline: { title: 'Starting check', does: 'A short adaptive check that finds where to begin. No pass mark, no rank, no time limit; every answer is saved.', can: ['start or continue the check', 'do it later'], next: ['dashboard'] },
  baseline_question: { title: 'Starting check question', does: 'One question of the check.', can: [] },
  test: { title: 'Test', does: 'A test or practice set in progress.', can: [] },
  baseline_report: { title: 'Starting check report', does: 'Shows the result by subject and topic, how sure it is, and what to work on first.', can: ['read the result by topic'], next: ['tests', 'plan', 'documents'] },
  attempt: { title: 'Test review', does: 'Shows one finished test with answers and explanations.', can: ['go through each answer'], next: ['tests', 'report'] },
  report: { title: 'Report', does: 'Shows test results over time and by topic.', can: ['see results by topic'], next: ['tests', 'analytics'] },
  dashboard: { title: 'Dashboard', does: 'The student’s home: tutor, tests, plan, progress and achievements.', can: ['start a study session', 'open tests, documents or the plan'], next: ['tests', 'documents', 'chat', 'plan'] },
  welcome: { title: 'Welcome', does: 'A short briefing after set-up.', can: ['go to the dashboard'], next: ['dashboard'] },
  chat: { title: 'AI tutor', does: 'Answers study questions in detail, with sources where it has them. Also takes documents and photos.', can: ['ask a doubt', 'upload a document or a photo of a question'], next: ['tests', 'documents'] },
  research: { title: 'Research', does: 'Researches a topic more deeply and writes it up.', can: ['start a research question'], next: ['chat'] },
  flashcards: { title: 'Flashcards', does: 'Cards for quick recall.', can: ['revise with flashcards'], next: ['tests'] },
  tests: { title: 'Test centre', does: 'Starts mock tests, topic practice and past-paper questions, and lists earlier attempts.', can: ['start a mock test', 'practise a topic', 'solve past-paper questions'], next: ['report', 'documents'] },
  analytics: { title: 'Analytics', does: 'Charts of practice, accuracy and topics.', can: ['see accuracy by topic'], next: ['tests', 'coverage'] },
  coverage: { title: 'Syllabus coverage', does: 'Shows which parts of the exam syllabus have been practised.', can: ['see what is left'], next: ['tests', 'plan'] },
  plan: { title: 'Today’s plan', does: 'Lists today’s study tasks and why each was chosen.', can: ['start a task'], next: ['planner', 'tests'] },
  planner: { title: 'Planner', does: 'Makes and shows the study timetable.', can: ['make a timetable', 'tick off a task', 'rebalance missed tasks'], next: ['plan'] },
  documents: { title: 'Documents', does: 'The student’s library: textbooks, past papers and their own notes.', can: ['open a book or paper', 'upload a document'], next: ['chat', 'tests'] },
  reader: { title: 'Reader', does: 'Reads one chapter or document.', can: ['read', 'ask about the text'], next: ['tests', 'documents'] },
  notebooks: { title: 'Notebooks', does: 'Notebooks built from the student’s sources, with summaries, cards and quizzes.', can: ['open or create a notebook'], next: ['chat'] },
  podcasts: { title: 'Podcasts', does: 'Turns study material into audio lessons.', can: ['listen', 'make an episode'], next: ['documents'] },
  video_lesson: { title: 'Video lesson', does: 'Makes and plays a video explanation.', can: ['watch a lesson'], next: ['chat'] },
  workspace: { title: 'AI workspace', does: 'A place to start tutor tasks from.', can: ['start a task'], next: ['chat'] },
  explore: { title: 'Explore', does: 'Shows subjects and material to discover.', can: ['browse material'], next: ['documents'] },
  doubts: { title: 'My doubts', does: 'Keeps the questions the student saved.', can: ['go back to a saved doubt'], next: ['chat'] },
  my_classes: { title: 'My classes', does: 'Classes the student has joined.', can: ['open a class'], next: ['dashboard'] },
  groups: { title: 'Study groups', does: 'Groups for studying together.', can: ['open or create a group'], next: ['community'] },
  discussions: { title: 'Discussions', does: 'Questions and answers between students.', can: ['read or start a discussion'], next: ['community'] },
  community: { title: 'Community', does: 'Posts from other students and teachers.', can: ['read and write posts'], next: ['groups'] },
  chats: { title: 'Messages', does: 'Private messages with other people.', can: ['read and write messages'] },
  people: { title: 'People', does: 'Finds other students and teachers.', can: ['send a connection request'], next: ['chats'] },
  leaderboard: { title: 'Leaderboard', does: 'Ranks students by points earned.', can: ['see the ranking'], next: ['tests'] },
  passport: { title: 'Study passport', does: 'A record of the student’s study journey as a passport.', can: ['look through the passport'], next: ['dashboard'] },
  notifications: { title: 'Notifications', does: 'Lists updates and reminders.', can: ['read, archive or mark notifications as read'], next: ['settings'] },
  profile: { title: 'Profile', does: 'The student’s public profile.', can: ['edit the profile'], next: ['settings'] },
  settings: { title: 'Settings', does: 'Profile, exam, plan and billing, notifications, security and policies.', can: ['change the exam or subjects', 'choose notifications', 'manage the plan'], next: ['support'] },
  support: { title: 'Help', does: 'Answers about using Sadhya, and contact with support.', can: ['ask support'] },
  pricing: { title: 'Plans', does: 'Shows the Free and Pro plans.', can: ['compare the plans'] },
  checkout: { title: 'Checkout', does: 'Pays for a plan.', can: ['review the order'], next: ['refunds', 'support'] },
  refer: { title: 'Invite friends', does: 'Gives a link to invite friends.', can: ['copy the invite link'] },
  trash: { title: 'Trash', does: 'Holds deleted items until they are removed for good.', can: ['restore an item'], next: ['documents'] },
  teach: { title: 'Teacher home', does: 'The teacher’s classes, students and earnings.', can: ['create a class', 'see students', 'see earnings'] },
  teach_class: { title: 'Class', does: 'One class: students, resources, assignments, discussion and live sessions.', can: ['add resources or assignments', 'start a live session'], next: ['teach'] },
  landing: { title: 'Sadhya home page', does: 'The public home page: shows the AI tutor, voice, tests and the Student Passport, a diary of a study year.', can: ['look around', 'preview the Student Passport'], next: ['pricing'] },
  other: { title: 'Sadhya', does: 'A page of Sadhya.', can: [], next: ['dashboard'] },
});

export type PageKey = keyof typeof PAGES;
export const PAGE_KEYS = Object.keys(PAGES) as [PageKey, ...PageKey[]];
export const pageKnowledge = (key: PageKey): PageKnowledge => ({ next: [], ...PAGES[key] }) as PageKnowledge;

/** What there is inside, for someone who has not signed up yet. */
export const platformTour = () => (['chat', 'tests', 'documents', 'planner', 'flashcards', 'notebooks', 'podcasts', 'coverage', 'groups', 'passport'] as const).map((k) => `${PAGES[k].title}: ${PAGES[k].does}`);

/** Graded or adaptive work in progress: the companions say nothing at all here. */
export const SILENT_PAGES: ReadonlySet<PageKey> = new Set<PageKey>(['baseline_question', 'test']);
