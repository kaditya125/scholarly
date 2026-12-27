import {
  MessagesSquare, ClipboardCheck, Headphones, Users,
  Presentation, Sparkles, TrendingUp, Wallet,
  type LucideIcon,
} from 'lucide-react';

/**
 * The public site's product taxonomy.
 */

export interface NavLeaf {
  label: string;
  href: string;
  /** One-line description, shown in the mega panel on wider screens. */
  desc: string;
}

export interface NavGroup {
  title: string;
  icon: LucideIcon;
  links: NavLeaf[];
}

export const PRODUCT_GROUPS: NavGroup[] = [
  {
    title: 'Learn & Understand',
    icon: MessagesSquare,
    links: [
      { label: 'AI Tutor', href: '/chat', desc: 'Cited answers with a visible reasoning trace' },
      { label: 'Live Voice Chat', href: '/chat?mode=voice', desc: 'Real-time spoken AI tutor with voice responses' },
      { label: 'Teacher Classrooms', href: '/for-teachers', desc: 'Classroom workspace currently being prepared' },
      { label: 'Scan & Solve', href: '/chat', desc: 'Photograph a question, solve it step by step' },
      { label: 'Notebooks & Notes', href: '/notebooks', desc: 'Upload PDFs and build your own study workspace' },
    ],
  },
  {
    title: 'Practice & Assess',
    icon: ClipboardCheck,
    links: [
      { label: 'Mock Tests', href: '/tests', desc: 'Topic drills and exam-pattern practice papers' },
      { label: 'Baseline Assessment', href: '/baseline-assessment', desc: 'Adaptive placement check to spot weak areas' },
      { label: 'Study Plan', href: '/planner', desc: 'Exam-specific schedule built around weak topics' },
      { label: 'Analytics', href: '/analytics', desc: 'Where you gain and lose marks' },
    ],
  },
  {
    title: 'Create & Listen',
    icon: Headphones,
    links: [
      { label: 'Podcast Studio', href: '/podcasts', desc: 'Turn any topic into a two-voice explainer' },
      { label: 'Video Lessons', href: '/video-lesson', desc: 'Generated concept walkthroughs' },
      { label: 'Research', href: '/research', desc: 'Deep dives with sources attached' },
      { label: 'NCERT & PYQ Library', href: '/documents', desc: 'Browse indexed NCERT chapters and PYQ papers' },
    ],
  },
  {
    title: 'Community',
    icon: Users,
    links: [
      { label: 'Discussions', href: '/discussions', desc: 'Ask peers, answer others' },
      { label: 'Study Groups', href: '/groups', desc: 'Prepare alongside people on your exam' },
      { label: 'Leaderboard', href: '/leaderboard', desc: 'See where you stand' },
      { label: 'Help & Support', href: '/help', desc: 'FAQs, AI guide and email support' },
      { label: 'Teach on Sadhya', href: '/for-teachers', desc: 'For teachers and institutions' },
    ],
  },
];

/** Dedicated Teacher Product Taxonomy — dynamically shown when browsing /for-teachers */
export const TEACHER_PRODUCT_GROUPS: NavGroup[] = [
  {
    title: 'Teaching Workspace',
    icon: Presentation,
    links: [
      { label: 'Classroom Hub', href: '/teach/classes', desc: 'Draft classes and manage cohorts (approval-gated)' },
      { label: 'Live Classes Status', href: '/for-teachers', desc: 'See what is live today vs being built' },
      { label: 'Doubts', href: '/doubts', desc: 'Track study questions and follow-ups' },
      { label: 'Video Lessons', href: '/video-lesson', desc: 'Draft visual concept explainers' },
    ],
  },
  {
    title: 'AI Teaching Tools',
    icon: Sparkles,
    links: [
      { label: 'AI Assistant', href: '/teach/chat', desc: 'Draft lesson outlines and practice prompts' },
      { label: 'Test Builder', href: '/teach/tests', desc: 'Create practice quizzes and papers' },
      { label: 'Podcasts', href: '/teach/podcasts', desc: 'Generate 2-voice audio review explainers' },
      { label: 'Curriculum Library', href: '/documents', desc: 'Browse indexed NCERT chapters and PYQs' },
    ],
  },
  {
    title: 'Progress & Reports',
    icon: TrendingUp,
    links: [
      { label: 'Student Workspace', href: '/for-teachers', desc: 'Cohort analytics coming after class enrolment ships' },
      { label: 'Baseline Placement', href: '/baseline-assessment', desc: 'See how student diagnostics work' },
      { label: 'Assessment Reports', href: '/baseline-assessment/report', desc: 'Preview baseline report structure' },
    ],
  },
  {
    title: 'Growth & Support',
    icon: Wallet,
    links: [
      { label: 'Earnings (Coming next)', href: '/for-teachers', desc: 'Teacher payouts are planned, not live yet' },
      { label: 'Referrals', href: '/teach/referrals', desc: 'Share Sadhya (7 days Pro reward when eligible)' },
      { label: 'Educator Helpdesk', href: '/help', desc: 'FAQs, AI guide and email support' },
      { label: 'How It Works', href: '/how-it-works', desc: 'Walk through what Sadhya does today' },
    ],
  },
];

/** Top-level items for student context */
export const TOP_LINKS = [
  { label: 'How it works', href: '/how-it-works' },
  { label: 'Pricing', href: '/pricing' },
  { label: 'For teachers', href: '/for-teachers' },
  { label: 'Help', href: '/help' },
  { label: 'About', href: '/about' },
];

/** Top-level items for teacher context (linking back to 'For students') */
export const TEACHER_TOP_LINKS = [
  { label: 'Pricing', href: '/pricing' },
  { label: 'For students', href: '/' },
  { label: 'Help', href: '/help' },
  { label: 'About', href: '/about' },
];
