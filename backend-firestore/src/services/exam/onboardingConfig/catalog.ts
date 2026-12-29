/**
 * Every exam a student can choose at onboarding.
 *
 * Rules for editing:
 *   - Structure and syllabus come from the conducting body. When its document could not be read,
 *     syllabus.status says 'secondary', and `note` says what to double-check.
 *   - A qualifying component is never an ordinary subject: role 'qualifying', not preselected.
 *   - What multiple-choice questions cannot fairly test carries `notAssessed`, in words for the student.
 */
import type { ExamConfiguration, ExamSubject, StructureField, StructureOption, When } from './types';
import * as T from './topics';
import { STET_ART_OF_TEACHING, STET_OTHER_SKILLS, STET_PAPER_1, STET_PAPER_2 } from './stetTopics';

const CHECKED = '2026-12-28';
const LEVELS = ['Easy', 'Medium', 'Hard'];
const MCQ = ['MCQ'];

const COMPETITIVE = {
  showBoardSelection: false, showClassSelection: false, showStreamSelection: false,
  showTargetSelection: true, showLearningPreferences: true,
};

const NEWS = 'Current affairs change every week, so we keep them out of the starting check. You can practise them any time.';
const DESCRIPTIVE = 'This is a written paper. Multiple-choice questions can’t judge it fairly, so the starting check leaves it out.';
const NO_SYLLABUS = 'We don’t hold a checked syllabus for this yet, so the starting check leaves it out.';
const OTHER_LANGUAGE = 'We can’t check questions in this language well enough yet, so the starting check leaves it out.';

const slug = (s: string) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const options = (labels: readonly string[]): StructureOption[] => labels.map((label) => ({ id: slug(label), label }));
const subj = (id: string, name: string, description: string, topics: string[], extra: Partial<ExamSubject> = {}): ExamSubject =>
  ({ id, name, description, topics, ...extra });

// ── School ──────────────────────────────────────────────────────────────────────────────────────

const JUNIOR = ['class-6', 'class-7', 'class-8'];
const SECONDARY = ['class-9', 'class-10'];
const SENIOR = ['class-11', 'class-12'];
const BOARDS = ['CBSE', 'ICSE / ISC', 'State Board', 'IB', 'Cambridge'];

const SCHOOL: ExamConfiguration = {
  examId: 'SCHOOL',
  goal: 'School',
  examName: 'School studies, Class 6 to 12',
  shortName: 'School (Class 6–12)',
  aliases: ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12', 'CBSE', 'ICSE', 'State Board', 'CBSE_10', 'CBSE_12'],
  category: 'school',
  conductingAuthority: 'Your school board',
  educationLevel: 'Class 6 to 12',
  syllabus: {
    version: 'broad-areas-2026', status: 'broad', source: 'NCERT subject areas for Classes 6 to 12', checkedOn: CHECKED,
    note: 'Topics are broad areas shared across boards. Your board’s chapter names and order may differ.',
  },
  structure: {
    fields: [
      { key: 'classLevel', label: 'Which class are you in?', options: ['6', '7', '8', '9', '10', '11', '12'].map((n) => ({ id: `class-${n}`, label: `Class ${n}` })) },
      { key: 'board', label: 'Which board?', options: options(BOARDS) },
      {
        key: 'stream', label: 'Which stream?', when: { classLevel: SENIOR },
        options: [
          { id: 'pcm', label: 'Science with Maths (PCM)' }, { id: 'pcb', label: 'Science with Biology (PCB)' },
          { id: 'pcmb', label: 'Science with both (PCMB)' }, { id: 'commerce', label: 'Commerce' }, { id: 'humanities', label: 'Humanities' },
        ],
      },
    ],
    stages: [],
  },
  subjects: [
    subj('maths-junior', 'Mathematics', 'Numbers, early algebra, shapes and data', T.MIDDLE.maths, { when: { classLevel: JUNIOR } }),
    subj('science-junior', 'Science', 'Living things, materials, motion, light and electricity', T.MIDDLE.science, { when: { classLevel: JUNIOR } }),
    subj('social-junior', 'Social Science', 'History, geography and civics', T.MIDDLE.social, { when: { classLevel: JUNIOR } }),
    subj('maths-secondary', 'Mathematics', 'Algebra, geometry, trigonometry and statistics', T.SECONDARY.maths, { when: { classLevel: SECONDARY } }),
    subj('science-secondary', 'Science', 'Physics, chemistry and biology together', T.SECONDARY.science, { when: { classLevel: SECONDARY } }),
    subj('social-secondary', 'Social Science', 'History, geography, political science and economics', T.SECONDARY.social, { when: { classLevel: SECONDARY } }),
    subj('physics', 'Physics', 'Mechanics to modern physics', T.SENIOR.physics, { when: { classLevel: SENIOR, stream: ['pcm', 'pcb', 'pcmb'] } }),
    subj('chemistry', 'Chemistry', 'Physical, organic and inorganic', T.SENIOR.chemistry, { when: { classLevel: SENIOR, stream: ['pcm', 'pcb', 'pcmb'] } }),
    subj('maths', 'Mathematics', 'Calculus, algebra, vectors and probability', T.SENIOR.maths, { when: { classLevel: SENIOR, stream: ['pcm', 'pcmb'] } }),
    subj('biology', 'Biology', 'Botany and zoology', T.SENIOR.biology, { when: { classLevel: SENIOR, stream: ['pcb', 'pcmb'] } }),
    subj('accountancy', 'Accountancy', 'Ledgers, statements, partnership and company accounts', T.SENIOR.accountancy, { when: { classLevel: SENIOR, stream: ['commerce'] } }),
    subj('business', 'Business Studies', 'Management, finance and marketing', T.SENIOR.business, { when: { classLevel: SENIOR, stream: ['commerce'] } }),
    subj('economics', 'Economics', 'Micro, macro and the Indian economy', T.SENIOR.economics, { when: { classLevel: SENIOR, stream: ['commerce', 'humanities'] } }),
    subj('maths-optional', 'Applied Mathematics', 'For commerce students who take maths', ['Matrices', 'Differentiation and Its Applications', 'Probability', 'Financial Mathematics', 'Linear Programming', 'Index Numbers and Time Series'], { when: { classLevel: SENIOR, stream: ['commerce'] }, preselect: false }),
    subj('history', 'History', 'Early India to the Constitution', T.SENIOR.history, { when: { classLevel: SENIOR, stream: ['humanities'] } }),
    subj('geography', 'Geography', 'Physical, human and Indian geography', T.SENIOR.geography, { when: { classLevel: SENIOR, stream: ['humanities'] } }),
    subj('polity', 'Political Science', 'The Constitution, theory and world politics', T.SENIOR.polity, { when: { classLevel: SENIOR, stream: ['humanities'] } }),
    subj('sociology', 'Sociology', 'Society, institutions and change', T.SENIOR.sociology, { when: { classLevel: SENIOR, stream: ['humanities'] }, preselect: false }),
    subj('psychology', 'Psychology', 'Self, personality, stress and wellbeing', T.SENIOR.psychology, { when: { classLevel: SENIOR, stream: ['humanities'] }, preselect: false }),
    subj('computer', 'Computer Science', 'Python, data structures, networks and SQL', T.SENIOR.computer, { when: { classLevel: SENIOR }, preselect: false }),
    subj('english', 'English', 'Reading, grammar and vocabulary', T.SECONDARY.english),
    subj('hindi', 'Hindi', 'पठन, व्याकरण और शब्द भंडार', T.SECONDARY.hindi, { preselect: false }),
  ],
  onboarding: { showBoardSelection: true, showClassSelection: true, showStreamSelection: true, showTargetSelection: true, showLearningPreferences: true },
  target: { kinds: ['score'], cycleLabel: 'Exam year' },
  assessment: { enabled: true, questionTypes: MCQ, difficultyLevels: LEVELS, bank: 'none' },
};

// ── Engineering and medical ─────────────────────────────────────────────────────────────────────

/** In papers before the NTA's 2024 revision, and nowhere in the 2026 JEE Main or NEET syllabus text. */
const DROPPED = {
  physics: ['Communication systems', 'Transistors'],
  chemistry: ['States of matter', 'Surface chemistry', 's-Block elements', 'Hydrogen', 'Metallurgy', 'Environmental chemistry', 'Chemistry in everyday life'],
  maths: ['Mathematical induction', 'Mathematical reasoning'],
  biology: ['Transport in plants', 'Mineral nutrition', 'Digestion and absorption', 'Sense organs', 'Strategies for enhancement in food production', 'Environmental issues'],
};

const JEE_MAIN: ExamConfiguration = {
  examId: 'JEE_MAIN', goal: 'JEE Main', examName: 'Joint Entrance Examination (Main)', shortName: 'JEE Main', aliases: ['JEE'],
  category: 'engineering-medical', conductingAuthority: 'National Testing Agency (NTA)', educationLevel: 'Class 12, passed or appearing',
  syllabus: { version: '2026', status: 'official', source: 'https://jeemain.nta.nic.in', checkedOn: CHECKED, canonicalSyllabusId: 'syl_jee_main_2026_2026_v1', note: 'Topics follow the NTA 2026 syllabus. Published reports say 2027 is unchanged.' },
  structure: {
    fields: [{
      key: 'paper', label: 'Which paper are you taking?', defaultOption: 'paper-1',
      options: [
        { id: 'paper-1', label: 'Paper 1: B.E. / B.Tech', description: 'Physics, Chemistry and Mathematics' },
        { id: 'paper-2a', label: 'Paper 2A: B.Arch', description: 'Mathematics, Aptitude Test and Drawing Test' },
        { id: 'paper-2b', label: 'Paper 2B: B.Planning', description: 'Mathematics, Aptitude Test and Planning' },
      ],
    }],
    stages: [{
      id: 'main', name: 'Computer-based test', components: [
        { name: 'Mathematics', role: 'scored' },
        { name: 'Physics', role: 'scored', when: { paper: ['paper-1'] } }, { name: 'Chemistry', role: 'scored', when: { paper: ['paper-1'] } },
        { name: 'Aptitude Test', role: 'scored', when: { paper: ['paper-2a', 'paper-2b'] } },
        { name: 'Drawing Test', role: 'scored', when: { paper: ['paper-2a'] } }, { name: 'Planning', role: 'scored', when: { paper: ['paper-2b'] } },
      ],
    }],
  },
  subjects: [
    subj('physics', 'Physics', 'Mechanics, electricity, optics and modern physics', T.NTA_PHYSICS, { when: { paper: ['paper-1'] }, dropped: DROPPED.physics }),
    subj('chemistry', 'Chemistry', 'Physical, organic and inorganic', T.NTA_CHEMISTRY, { when: { paper: ['paper-1'] }, dropped: DROPPED.chemistry }),
    subj('maths', 'Mathematics', 'Algebra, calculus, coordinate geometry and more', T.NTA_MATHS, { dropped: DROPPED.maths }),
    subj('aptitude', 'Aptitude Test', 'Visual reasoning, buildings, materials and 3D perception', ['Awareness of Persons, Buildings and Materials', 'Three Dimensional Perception'], { when: { paper: ['paper-2a', 'paper-2b'] }, notAssessed: 'This part depends on drawings we can’t show fairly yet, so the starting check leaves it out.' }),
    subj('drawing', 'Drawing Test', 'Sketching and composition', [], { when: { paper: ['paper-2a'] }, notAssessed: 'Drawing can’t be checked with multiple-choice questions.' }),
    subj('planning', 'Planning', 'General awareness, social sciences and thinking skills', ['General Awareness', 'Social Sciences', 'Thinking Skills'], { when: { paper: ['paper-2b'] } }),
  ],
  onboarding: COMPETITIVE, target: { kinds: ['percentile', 'score', 'rank'], maxMarks: 300, cycleLabel: 'Exam year' },
  assessment: { enabled: true, questionTypes: MCQ, difficultyLevels: LEVELS, bank: 'jee-main-official' },
};

const JEE_ADVANCED: ExamConfiguration = {
  examId: 'JEE_ADVANCED', goal: 'JEE Advanced', examName: 'Joint Entrance Examination (Advanced)', shortName: 'JEE Advanced', aliases: [],
  category: 'engineering-medical', conductingAuthority: 'The organising IIT, for the Joint Admission Board', educationLevel: 'Class 12, after qualifying in JEE Main',
  syllabus: { version: '2026-areas', status: 'secondary', source: 'https://jeeadv.ac.in', checkedOn: CHECKED, note: 'Topic areas follow the long-standing JEE Advanced syllabus. Check the organising IIT’s current syllabus for your year.' },
  structure: {
    fields: [],
    stages: [{ id: 'advanced', name: 'Paper 1 and Paper 2, same day', note: 'Both papers are compulsory, and each covers all three subjects.', components: [{ name: 'Physics', role: 'scored' }, { name: 'Chemistry', role: 'scored' }, { name: 'Mathematics', role: 'scored' }] }],
  },
  subjects: [
    subj('physics', 'Physics', 'Multi-concept problems across mechanics, fields and optics', ['General Physics', 'Mechanics', 'Thermal Physics', 'Electricity and Magnetism', 'Electromagnetic Waves', 'Optics', 'Modern Physics']),
    subj('chemistry', 'Chemistry', 'Physical, inorganic and organic, in depth', ['States of Matter', 'Atomic Structure', 'Chemical Bonding', 'Chemical Thermodynamics', 'Chemical and Ionic Equilibrium', 'Electrochemistry', 'Chemical Kinetics', 'Solutions', 'p-Block Elements', 'd-Block Elements', 'Coordination Compounds', 'Hydrocarbons', 'Carbonyl Compounds', 'Amines', 'Biomolecules']),
    subj('maths', 'Mathematics', 'Algebra, calculus, vectors and matrices', ['Sets, Relations and Functions', 'Algebra', 'Matrices', 'Probability and Statistics', 'Trigonometry', 'Analytical Geometry', 'Differential Calculus', 'Integral Calculus', 'Vectors']),
  ],
  onboarding: COMPETITIVE, target: { kinds: ['rank', 'score'], cycleLabel: 'Exam year' },
  assessment: { enabled: true, questionTypes: MCQ, difficultyLevels: LEVELS, bank: 'none', style: 'JEE Advanced questions combine two or more concepts and reward reasoning over recall. Use single-correct questions only.' },
};

const NEET: ExamConfiguration = {
  examId: 'NEET_UG', goal: 'NEET', examName: 'National Eligibility cum Entrance Test (UG)', shortName: 'NEET UG', aliases: ['NEET UG'],
  category: 'engineering-medical', conductingAuthority: 'National Testing Agency (NTA)', educationLevel: 'Class 12 with Physics, Chemistry and Biology',
  syllabus: { version: '2026', status: 'official', source: 'https://neet.nta.nic.in', checkedOn: CHECKED, canonicalSyllabusId: 'syl_neet_ug_2026_2026_v2', note: 'Topics follow the 2026 syllabus. NEET is due to move to a computer-based test in 2027, so check the NTA bulletin for the final pattern.' },
  structure: {
    fields: [],
    stages: [{ id: 'neet', name: 'Single paper', components: [{ name: 'Physics', role: 'scored' }, { name: 'Chemistry', role: 'scored' }, { name: 'Biology (Botany and Zoology)', role: 'scored' }] }],
  },
  subjects: [
    subj('biology', 'Biology', 'Botany and zoology, half of the paper', T.NTA_BIOLOGY, { dropped: DROPPED.biology }),
    subj('physics', 'Physics', 'Mechanics, electricity, optics and modern physics', T.NTA_PHYSICS, { dropped: DROPPED.physics }),
    subj('chemistry', 'Chemistry', 'Physical, organic and inorganic', T.NTA_CHEMISTRY, { dropped: DROPPED.chemistry }),
  ],
  onboarding: COMPETITIVE, target: { kinds: ['score', 'rank'], maxMarks: 720, cycleLabel: 'Exam year' },
  assessment: { enabled: true, questionTypes: MCQ, difficultyLevels: LEVELS, bank: 'neet' },
};

// ── Civil services ──────────────────────────────────────────────────────────────────────────────

/** From the CSE 2026 syllabus stored in exam_syllabi_graphs (syl_upsc_cse_2026_2026_v1). */
const UPSC_OPTIONALS = [
  'Agriculture', 'Animal Husbandry and Veterinary Science', 'Anthropology', 'Botany', 'Chemistry', 'Civil Engineering', 'Commerce and Accountancy',
  'Economics', 'Electrical Engineering', 'Geography', 'Geology', 'History', 'Law', 'Management', 'Mathematics', 'Mechanical Engineering',
  'Medical Science', 'Philosophy', 'Physics', 'Political Science and International Relations', 'Psychology', 'Public Administration',
  'Sociology', 'Statistics', 'Zoology', 'Literature of a language', 'Not decided yet',
];

const UPSC: ExamConfiguration = {
  examId: 'UPSC_CSE', goal: 'UPSC CSE', examName: 'Civil Services Examination', shortName: 'UPSC CSE', aliases: ['UPSC', 'IAS'],
  category: 'civil-services', conductingAuthority: 'Union Public Service Commission (UPSC)', educationLevel: 'Graduate',
  syllabus: { version: '2026', status: 'official', source: 'https://www.upsc.gov.in', checkedOn: CHECKED, canonicalSyllabusId: 'syl_upsc_cse_2026_2026_v1' },
  structure: {
    fields: [
      {
        key: 'stage', label: 'What are you preparing for first?', defaultOption: 'prelims',
        options: [
          { id: 'prelims', label: 'Prelims', description: 'GS Paper I and CSAT, both objective' },
          { id: 'mains', label: 'Mains', description: 'Nine written papers, including your optional' },
          { id: 'both', label: 'Prelims and Mains together' },
        ],
      },
      { key: 'optional', label: 'Your optional subject', help: 'One optional subject, two papers. Choose “Not decided yet” if you’re still thinking.', when: { stage: ['mains', 'both'] }, options: options(UPSC_OPTIONALS) },
    ],
    stages: [
      { id: 'prelims', name: 'Preliminary Examination', when: { stage: ['prelims', 'both'] }, note: 'Screening only. These marks don’t count in the final merit.', components: [{ name: 'General Studies Paper I', role: 'screening', detail: '200 marks' }, { name: 'General Studies Paper II (CSAT)', role: 'qualifying', detail: '200 marks, 33% needed' }] },
      {
        id: 'mains', name: 'Main Examination', when: { stage: ['mains', 'both'] }, components: [
          { name: 'Paper A: Indian language', role: 'qualifying', detail: '300 marks' }, { name: 'Paper B: English', role: 'qualifying', detail: '300 marks' },
          { name: 'Paper I: Essay', role: 'scored', detail: '250 marks' }, { name: 'Papers II to V: General Studies I to IV', role: 'scored', detail: '250 marks each' },
          { name: 'Papers VI and VII: Optional', role: 'scored', detail: '250 marks each' },
        ],
      },
      { id: 'interview', name: 'Personality Test', components: [{ name: 'Interview', role: 'interview', detail: '275 marks' }] },
    ],
  },
  subjects: [
    subj('history', 'History and National Movement', 'GS: ancient to modern India, art and culture', T.GS_HISTORY),
    subj('geography', 'Geography', 'GS: physical, social and economic geography', T.GS_GEOGRAPHY),
    subj('polity', 'Polity and Governance', 'GS: Constitution, institutions and rights', T.GS_POLITY),
    subj('economy', 'Economy and Social Development', 'GS: growth, poverty, inclusion and the social sector', T.GS_ECONOMY),
    subj('environment', 'Environment and Ecology', 'GS: ecology, biodiversity and climate change', T.GS_ENVIRONMENT),
    subj('science', 'General Science', 'GS: everyday science and technology', T.GS_SCIENCE),
    subj('current', 'Current Events', 'National and international events', [], { notAssessed: NEWS }),
    subj('csat', 'CSAT', 'Comprehension, reasoning and basic numeracy. Qualifying, 33% needed', T.APTITUDE_TOPICS, { role: 'qualifying', preselect: false, when: { stage: ['prelims', 'both'] } }),
    subj('ethics', 'Ethics, Integrity and Aptitude', 'Mains GS Paper IV', ['Ethics and Human Interface', 'Attitude', 'Emotional Intelligence', 'Civil Service Values', 'Probity in Governance', 'Case Studies'], { when: { stage: ['mains', 'both'] }, notAssessed: DESCRIPTIVE }),
    subj('essay', 'Essay', 'Mains Paper I', [], { when: { stage: ['mains', 'both'] }, notAssessed: DESCRIPTIVE }),
    subj('optional', 'Optional Subject', 'Mains Papers VI and VII', [], { when: { stage: ['mains', 'both'] }, notAssessed: DESCRIPTIVE }),
    subj('language', 'Language Papers', 'Indian language and English, both qualifying', ['Comprehension', 'Precis Writing', 'Usage and Vocabulary', 'Short Essays', 'Translation'], { role: 'qualifying', preselect: false, when: { stage: ['mains', 'both'] }, notAssessed: DESCRIPTIVE }),
  ],
  onboarding: COMPETITIVE, target: { kinds: ['qualify', 'rank'], cycleLabel: 'Attempt year' },
  assessment: { enabled: true, questionTypes: MCQ, difficultyLevels: LEVELS, bank: 'upsc-mirror', style: 'UPSC Prelims style: conceptual, often statement-based. Avoid facts that change over time.' },
};

const BPSC: ExamConfiguration = {
  examId: 'BPSC_CCE', goal: 'BPSC', examName: 'BPSC Integrated Combined Competitive Examination', shortName: 'BPSC CCE', aliases: ['BPSC CCE'],
  category: 'civil-services', conductingAuthority: 'Bihar Public Service Commission (BPSC)', educationLevel: 'Graduate',
  syllabus: { version: '72nd-cce', status: 'secondary', source: 'https://bpsc.bihar.gov.in', checkedOn: CHECKED, note: 'Prelims topics agree across published sources for the 72nd CCE. Sources differ on the Mains optional paper, so check the BPSC notice for your cycle.' },
  structure: {
    fields: [{
      key: 'stage', label: 'What are you preparing for first?', defaultOption: 'prelims',
      options: [{ id: 'prelims', label: 'Prelims', description: 'One General Studies paper, 150 questions' }, { id: 'mains', label: 'Mains', description: 'General Hindi, GS I, GS II, Essay and an optional' }, { id: 'both', label: 'Prelims and Mains together' }],
    }],
    stages: [
      { id: 'prelims', name: 'Preliminary Examination', when: { stage: ['prelims', 'both'] }, note: 'Screening only, with negative marking.', components: [{ name: 'General Studies', role: 'screening', detail: '150 questions, 150 marks, 2 hours' }] },
      { id: 'mains', name: 'Main Examination', when: { stage: ['mains', 'both'] }, components: [{ name: 'General Hindi', role: 'qualifying', detail: '100 marks' }, { name: 'General Studies Paper I', role: 'scored', detail: '300 marks' }, { name: 'General Studies Paper II', role: 'scored', detail: '300 marks' }, { name: 'Essay', role: 'scored', detail: '300 marks' }, { name: 'Optional subject', role: 'qualifying', detail: 'Check your cycle’s notice' }] },
      { id: 'interview', name: 'Interview', components: [{ name: 'Interview', role: 'interview', detail: '120 marks' }] },
    ],
  },
  subjects: [
    subj('history', 'History of India and Bihar', 'Including the national movement and Bihar’s part in it', ['Ancient India', 'Medieval India', 'Modern India', 'Indian National Movement', 'History of Bihar', 'Bihar in the Freedom Struggle', 'Art and Culture'], { bankSubjects: ['History'] }),
    subj('geography', 'Geography of India and Bihar', 'Physical, economic and regional, with Bihar’s rivers and regions', ['Physical Geography', 'Geography of India', 'Geography of Bihar', 'Rivers and Drainage', 'Agriculture and Resources', 'World Geography'], { bankSubjects: ['Geography'] }),
    subj('polity-economy', 'Polity and Economy', 'Indian polity, planning, and the economies of India and Bihar', ['Constitution', 'Political System', 'Panchayati Raj', 'Planning and Development', 'Indian Economy', 'Economy of Bihar'], { bankSubjects: ['Indian Polity & Economy'] }),
    subj('science', 'General Science', 'Everyday physics, chemistry and biology', T.GS_SCIENCE, { bankSubjects: ['General Science'] }),
    subj('mental-ability', 'General Mental Ability', 'Reasoning and basic numeracy', ['Number Series', 'Analogy and Classification', 'Coding and Decoding', 'Basic Arithmetic', 'Direction and Ranking', 'Logical Reasoning'], { bankSubjects: ['General Mental Ability'] }),
    subj('current', 'Current Affairs', 'National, international and Bihar news', [], { notAssessed: NEWS }),
    subj('essay', 'Essay', 'Mains paper', [], { when: { stage: ['mains', 'both'] }, notAssessed: DESCRIPTIVE }),
    subj('hindi', 'General Hindi', 'Mains, qualifying', ['Essay', 'Grammar', 'Syntax', 'Summarisation'], { role: 'qualifying', preselect: false, when: { stage: ['mains', 'both'] }, notAssessed: DESCRIPTIVE }),
  ],
  onboarding: COMPETITIVE, target: { kinds: ['qualify', 'rank'], cycleLabel: 'Attempt year' },
  assessment: { enabled: true, questionTypes: MCQ, difficultyLevels: LEVELS, bank: 'official-key', style: 'BPSC Prelims style: direct, factual and Bihar-aware.' },
};

const COMMISSIONS = [
  'Andhra Pradesh (APPSC)', 'Arunachal Pradesh (APPSC)', 'Assam (APSC)', 'Chhattisgarh (CGPSC)', 'Goa (GPSC)', 'Gujarat (GPSC)', 'Haryana (HPSC)', 'Himachal Pradesh (HPPSC)',
  'Jammu and Kashmir (JKPSC)', 'Jharkhand (JPSC)', 'Karnataka (KPSC)', 'Kerala (Kerala PSC)', 'Madhya Pradesh (MPPSC)', 'Maharashtra (MPSC)', 'Manipur (MPSC)',
  'Meghalaya (MPSC)', 'Mizoram (MPSC)', 'Nagaland (NPSC)', 'Odisha (OPSC)', 'Punjab (PPSC)', 'Rajasthan (RPSC)', 'Sikkim (SPSC)', 'Tamil Nadu (TNPSC)',
  'Telangana (TGPSC)', 'Tripura (TPSC)', 'Uttar Pradesh (UPPSC)', 'Uttarakhand (UKPSC)', 'West Bengal (WBPSC)',
];

const STATE_PSC: ExamConfiguration = {
  examId: 'STATE_PSC', goal: 'State PSC', examName: 'State Public Service Commission examinations', shortName: 'State PSC', aliases: ['STATE_PSC'],
  category: 'civil-services', conductingAuthority: 'Your state’s Public Service Commission', educationLevel: 'Graduate',
  syllabus: { version: 'common-gs-areas', status: 'broad', source: 'General Studies areas common to state commissions', checkedOn: CHECKED, note: 'Every state sets its own papers. We cover the General Studies areas they share, not your state’s own history and geography.' },
  structure: {
    fields: [{ key: 'state', label: 'Which state’s commission?', help: 'Preparing for Bihar? Choose BPSC CCE from the exam list instead.', options: options(COMMISSIONS) }],
    stages: [{ id: 'common', name: 'Usual pattern', note: 'Stages, papers and marks differ by state. Check your commission’s notice.', components: [{ name: 'Preliminary Examination', role: 'screening' }, { name: 'Main Examination', role: 'scored' }, { name: 'Interview, where held', role: 'interview' }] }],
  },
  subjects: [
    subj('history', 'History', 'Ancient to modern India and the national movement', T.GS_HISTORY),
    subj('geography', 'Geography', 'Physical, Indian and economic geography', T.GS_GEOGRAPHY),
    subj('polity', 'Polity and Governance', 'Constitution, institutions and local government', T.GS_POLITY),
    subj('economy', 'Economy', 'Development, planning and money', T.GS_ECONOMY),
    subj('science', 'General Science', 'Everyday science and technology', T.GS_SCIENCE),
    subj('environment', 'Environment and Ecology', 'Ecology, biodiversity and climate', T.GS_ENVIRONMENT),
    subj('aptitude', 'Reasoning and Aptitude', 'Reasoning, numeracy and comprehension', T.APTITUDE_TOPICS, { preselect: false }),
    subj('state', 'State-specific General Knowledge', 'Your state’s history, geography and economy', [], { notAssessed: NO_SYLLABUS }),
    subj('current', 'Current Affairs', 'National, international and state news', [], { notAssessed: NEWS }),
  ],
  onboarding: COMPETITIVE, target: { kinds: ['qualify', 'rank'], cycleLabel: 'Attempt year' },
  assessment: { enabled: true, questionTypes: MCQ, difficultyLevels: LEVELS, bank: 'none', style: 'State civil service prelims style: direct General Studies questions. Do not ask about any single state.' },
};

// ── SSC and railways ────────────────────────────────────────────────────────────────────────────

const TIER_FIELD: StructureField = {
  key: 'stage', label: 'Which tier are you preparing for?', defaultOption: 'both',
  options: [{ id: 'tier-1', label: 'Tier I' }, { id: 'tier-2', label: 'Tier II' }, { id: 'both', label: 'Both tiers' }],
};
const TIER1 = ['tier-1', 'both'];
const TIER2 = ['tier-2', 'both'];
const SSC_TIER1 = ['General Intelligence and Reasoning', 'General Awareness', 'Quantitative Aptitude', 'English Comprehension'];

const SSC_CORE: ExamSubject[] = [
  subj('reasoning', 'General Intelligence and Reasoning', 'Verbal reasoning, series, coding and logic', T.SSC_REASONING, { bankSubjects: ['General Intelligence', 'General Intelligence & Reasoning', 'Reasoning'] }),
  subj('awareness', 'General Awareness', 'History, geography, polity, economy and science', T.SSC_AWARENESS, { bankSubjects: ['General Awareness'] }),
  subj('quant', 'Quantitative Aptitude', 'Arithmetic, algebra, geometry and data. Called Mathematical Abilities in Tier II', T.SSC_MATHS, { bankSubjects: ['Quantitative Aptitude'] }),
  subj('english', 'English Comprehension', 'Grammar, vocabulary and reading', T.SSC_ENGLISH, { bankSubjects: ['English', 'English Comprehension', 'English Language'] }),
  subj('computer', 'Computer Knowledge', 'Tier II module. Qualifying, so it doesn’t add to your merit', T.SSC_COMPUTER, { role: 'qualifying', preselect: false, when: { stage: TIER2 } }),
];

const SSC_CGL: ExamConfiguration = {
  examId: 'SSC_CGL', goal: 'SSC CGL', examName: 'SSC Combined Graduate Level Examination', shortName: 'SSC CGL', aliases: ['SSC'],
  category: 'ssc-railways', conductingAuthority: 'Staff Selection Commission (SSC)', educationLevel: 'Graduate',
  syllabus: { version: '2026', status: 'official', source: 'https://ssc.gov.in/api/attachment/uploads/masterData/NoticeBoards/Notice_of_adv_cgl_2026.pdf', checkedOn: CHECKED, canonicalSyllabusId: 'syl_ssc_cgl_2026_2026_v1' },
  structure: {
    fields: [
      TIER_FIELD,
      {
        key: 'postGroup', label: 'Which posts are you aiming for?', help: 'Most posts need Paper I only. Two groups have one extra paper.', defaultOption: 'all-posts', when: { stage: TIER2 },
        options: [
          { id: 'all-posts', label: 'Most posts', description: 'Paper I only' },
          { id: 'statistics', label: 'Junior Statistical Officer or Statistical Investigator', description: 'Paper I and Paper II: Statistics' },
          { id: 'accounts', label: 'Assistant Audit or Accounts Officer', description: 'Paper I and Paper III: Finance and Economics' },
        ],
      },
    ],
    stages: [
      { id: 'tier-1', name: 'Tier I', when: { stage: TIER1 }, note: 'Screening for Tier II.', components: SSC_TIER1.map((name) => ({ name, role: 'screening' as const, detail: '25 questions' })) },
      {
        id: 'tier-2', name: 'Tier II', when: { stage: TIER2 }, components: [
          { name: 'Mathematical Abilities', role: 'scored', detail: '30 questions' }, { name: 'Reasoning and General Intelligence', role: 'scored', detail: '30 questions' },
          { name: 'English Language and Comprehension', role: 'scored', detail: '45 questions' }, { name: 'General Awareness', role: 'scored', detail: '25 questions' },
          { name: 'Computer Knowledge Test', role: 'qualifying', detail: '20 questions' }, { name: 'Data Entry Speed Test', role: 'skill', detail: 'Qualifying' },
          { name: 'Paper II: Statistics', role: 'scored', detail: '100 questions', when: { postGroup: ['statistics'] } },
          { name: 'Paper III: Finance and Economics', role: 'scored', detail: '100 questions', when: { postGroup: ['accounts'] } },
        ],
      },
    ],
  },
  subjects: [
    ...SSC_CORE,
    subj('statistics', 'Statistics', 'Tier II Paper II, for JSO and Statistical Investigator', ['Collection and Presentation of Data', 'Measures of Central Tendency', 'Measures of Dispersion', 'Moments, Skewness and Kurtosis', 'Correlation and Regression', 'Probability Theory', 'Random Variables and Probability Distributions', 'Sampling Theory', 'Statistical Inference', 'Analysis of Variance', 'Time Series Analysis', 'Index Numbers'], { when: { stage: TIER2, postGroup: ['statistics'] } }),
    subj('finance', 'Finance and Economics', 'Tier II Paper III, for Assistant Audit and Accounts Officer', ['Financial Accounting', 'Basic Concepts of Accounting', 'Comptroller and Auditor General', 'Finance Commission', 'Micro Economics', 'Demand and Supply', 'Production and Cost', 'Forms of Market', 'Indian Economy', 'Economic Reforms', 'Money and Banking', 'Information Technology in Governance'], { when: { stage: TIER2, postGroup: ['accounts'] } }),
  ],
  onboarding: COMPETITIVE, target: { kinds: ['qualify', 'score', 'rank'], cycleLabel: 'Exam cycle' },
  assessment: { enabled: true, questionTypes: MCQ, difficultyLevels: LEVELS, bank: 'ssc-transcribed' },
};

const SSC_CHSL: ExamConfiguration = {
  examId: 'SSC_CHSL', goal: 'SSC CHSL', examName: 'SSC Combined Higher Secondary Level Examination', shortName: 'SSC CHSL', aliases: [],
  category: 'ssc-railways', conductingAuthority: 'Staff Selection Commission (SSC)', educationLevel: 'Class 12',
  syllabus: { version: '2026', status: 'official', source: 'https://ssc.gov.in/home/notice-board', checkedOn: CHECKED, canonicalSyllabusId: 'syl_ssc_chsl_2026_2026_v1' },
  structure: {
    fields: [TIER_FIELD],
    stages: [
      { id: 'tier-1', name: 'Tier I', when: { stage: TIER1 }, components: ['General Intelligence', 'General Awareness', 'Quantitative Aptitude', 'English Language'].map((name) => ({ name, role: 'screening' as const })) },
      { id: 'tier-2', name: 'Tier II', when: { stage: TIER2 }, components: [{ name: 'Mathematical Abilities', role: 'scored' }, { name: 'Reasoning and General Intelligence', role: 'scored' }, { name: 'English Language and Comprehension', role: 'scored' }, { name: 'General Awareness', role: 'scored' }, { name: 'Computer Knowledge Test', role: 'qualifying' }, { name: 'Skill Test or Typing Test', role: 'skill', detail: 'Qualifying, depends on the post' }] },
    ],
  },
  subjects: SSC_CORE,
  onboarding: COMPETITIVE, target: { kinds: ['qualify', 'score', 'rank'], cycleLabel: 'Exam cycle' },
  assessment: { enabled: true, questionTypes: MCQ, difficultyLevels: LEVELS, bank: 'ssc-transcribed' },
};

const RRB_NTPC: ExamConfiguration = {
  examId: 'RRB_NTPC', goal: 'RRB NTPC', examName: 'RRB Non-Technical Popular Categories', shortName: 'RRB NTPC', aliases: ['Railway NTPC'],
  category: 'ssc-railways', conductingAuthority: 'Railway Recruitment Boards (RRB)', educationLevel: 'Class 12 or graduate, by post',
  syllabus: { version: 'cen-2025-pattern', status: 'secondary', source: 'https://www.rrbcdg.gov.in', checkedOn: CHECKED, note: 'The pattern agrees across published sources, but we couldn’t read the RRB notice itself. Check your notice for the final counts.' },
  structure: {
    fields: [
      { key: 'level', label: 'Which posts?', options: [{ id: 'graduate', label: 'Graduate posts' }, { id: 'undergraduate', label: 'Undergraduate (12th pass) posts' }] },
      { key: 'stage', label: 'Which test are you preparing for?', defaultOption: 'both', options: [{ id: 'cbt-1', label: 'CBT 1' }, { id: 'cbt-2', label: 'CBT 2' }, { id: 'both', label: 'Both' }] },
    ],
    stages: [
      { id: 'cbt-1', name: 'CBT 1', when: { stage: ['cbt-1', 'both'] }, components: [{ name: 'General Awareness', role: 'screening', detail: '40 questions' }, { name: 'Mathematics', role: 'screening', detail: '30 questions' }, { name: 'General Intelligence and Reasoning', role: 'screening', detail: '30 questions' }] },
      { id: 'cbt-2', name: 'CBT 2', when: { stage: ['cbt-2', 'both'] }, components: [{ name: 'General Awareness', role: 'scored', detail: '50 questions' }, { name: 'Mathematics', role: 'scored', detail: '35 questions' }, { name: 'General Intelligence and Reasoning', role: 'scored', detail: '35 questions' }] },
      { id: 'skill', name: 'Typing or aptitude test', note: 'Only for some posts.', components: [{ name: 'Typing Skill Test or Computer Based Aptitude Test', role: 'skill' }] },
    ],
  },
  subjects: [
    subj('maths', 'Mathematics', 'Arithmetic, algebra, geometry and elementary statistics', ['Number System', 'Decimals and Fractions', 'LCM and HCF', 'Ratio and Proportion', 'Percentages', 'Mensuration', 'Time and Work', 'Time and Distance', 'Simple and Compound Interest', 'Profit and Loss', 'Elementary Algebra', 'Geometry and Trigonometry', 'Elementary Statistics']),
    subj('reasoning', 'General Intelligence and Reasoning', 'Analogies, series, coding, puzzles and statements', ['Analogies', 'Number and Alphabetical Series', 'Coding and Decoding', 'Mathematical Operations', 'Relationships', 'Syllogism', 'Venn Diagrams', 'Puzzles', 'Statement and Conclusion', 'Decision Making']),
    subj('awareness', 'General Awareness', 'History, geography, polity, economy and general science', ['Indian History and Freedom Struggle', 'Geography', 'Indian Polity and Governance', 'Indian Economy', 'General Science', 'Art and Culture', 'Computer Basics', 'Transport Systems in India']),
  ],
  onboarding: COMPETITIVE, target: { kinds: ['qualify', 'score'], cycleLabel: 'Exam cycle' },
  assessment: { enabled: true, questionTypes: MCQ, difficultyLevels: LEVELS, bank: 'none', style: 'RRB NTPC style: short, direct questions at Class 10 to 12 level.' },
};

// ── Banking ─────────────────────────────────────────────────────────────────────────────────────

const BANK_STAGE: StructureField = {
  key: 'stage', label: 'What are you preparing for first?', defaultOption: 'both',
  options: [{ id: 'prelims', label: 'Prelims' }, { id: 'mains', label: 'Mains' }, { id: 'both', label: 'Prelims and Mains together' }],
};
const PRE = ['prelims', 'both'];
const MAIN = ['mains', 'both'];

const IBPS_PO: ExamConfiguration = {
  examId: 'IBPS_PO', goal: 'IBPS PO', examName: 'IBPS Probationary Officer / Management Trainee (CRP PO/MT)', shortName: 'IBPS PO', aliases: ['Banking PO'],
  category: 'banking', conductingAuthority: 'Institute of Banking Personnel Selection (IBPS)', educationLevel: 'Graduate',
  syllabus: { version: '2026', status: 'official', source: 'https://www.ibps.in', checkedOn: CHECKED, canonicalSyllabusId: 'syl_ibps_po_2026_2026_v2', note: 'IBPS publishes sections and marks, not a topic list. Topics here are the areas its papers usually cover.' },
  structure: {
    fields: [BANK_STAGE],
    stages: [
      { id: 'prelims', name: 'Preliminary Examination', when: { stage: PRE }, components: [{ name: 'English Language', role: 'screening', detail: '30 questions, 30 marks' }, { name: 'Quantitative Aptitude', role: 'screening', detail: '35 questions, 30 marks' }, { name: 'Reasoning Ability', role: 'screening', detail: '35 questions, 40 marks' }] },
      { id: 'mains', name: 'Main Examination', when: { stage: MAIN }, components: [{ name: 'Reasoning', role: 'scored', detail: '40 questions, 60 marks' }, { name: 'General, Economy, Banking, Digital and Financial Awareness', role: 'scored', detail: '50 questions, 60 marks' }, { name: 'English Language', role: 'scored', detail: '40 questions, 20 marks' }, { name: 'Data Analysis and Interpretation', role: 'scored', detail: '40 questions, 60 marks' }, { name: 'Descriptive Paper: Essay and Comprehension', role: 'scored', detail: '2 questions, 25 marks' }] },
      { id: 'interview', name: 'Personality Test and Interview', note: 'The Personality Test is compulsory but doesn’t carry marks.', components: [{ name: 'Interview', role: 'interview' }] },
    ],
  },
  subjects: [
    subj('english', 'English Language', 'Reading, grammar and vocabulary', T.BANK_ENGLISH),
    subj('quant', 'Quantitative Aptitude', 'Prelims section: speed arithmetic, series and data', T.BANK_QUANT, { when: { stage: PRE } }),
    subj('reasoning', 'Reasoning Ability', 'Puzzles, seating, syllogism and logic', T.BANK_REASONING),
    subj('data', 'Data Analysis and Interpretation', 'Mains section: charts, caselets and comparisons', T.BANK_DI, { when: { stage: MAIN } }),
    subj('awareness', 'General, Economy and Banking Awareness', 'Mains section, including digital and financial awareness', T.BANK_AWARENESS, { when: { stage: MAIN } }),
    subj('descriptive', 'Descriptive Paper', 'Mains essay and comprehension, in English', [], { when: { stage: MAIN }, notAssessed: DESCRIPTIVE }),
  ],
  onboarding: COMPETITIVE, target: { kinds: ['qualify', 'score'], cycleLabel: 'Exam cycle' },
  assessment: { enabled: true, questionTypes: MCQ, difficultyLevels: LEVELS, bank: 'none', style: 'Bank PO style. State every condition a puzzle needs so exactly one answer follows. Avoid rates and figures that change over time.' },
};

const SBI_PO: ExamConfiguration = {
  examId: 'SBI_PO', goal: 'SBI PO', examName: 'SBI Probationary Officer', shortName: 'SBI PO', aliases: [],
  category: 'banking', conductingAuthority: 'State Bank of India (SBI)', educationLevel: 'Graduate',
  syllabus: { version: '2026-pattern', status: 'secondary', source: 'https://sbi.bank.in/web/careers', checkedOn: CHECKED, note: 'The 2026 pattern comes from published summaries, because SBI’s own notice couldn’t be opened. SBI doesn’t publish a topic list.' },
  structure: {
    fields: [BANK_STAGE],
    stages: [
      { id: 'prelims', name: 'Phase I: Preliminary Examination', when: { stage: PRE }, components: [{ name: 'English Language', role: 'screening', detail: '40 questions' }, { name: 'Quantitative Aptitude', role: 'screening', detail: '30 questions' }, { name: 'Reasoning Ability', role: 'screening', detail: '30 questions' }] },
      { id: 'mains', name: 'Phase II: Main Examination', when: { stage: MAIN }, components: [{ name: 'Reasoning and Computer Aptitude', role: 'scored', detail: '40 questions, 60 marks' }, { name: 'Data Analysis and Interpretation', role: 'scored', detail: '30 questions, 60 marks' }, { name: 'General, Economy and Banking Awareness', role: 'scored', detail: '60 questions, 60 marks' }, { name: 'English Language', role: 'scored', detail: '40 questions, 20 marks' }, { name: 'Descriptive Paper', role: 'scored', detail: 'Email, report or precis, and situation analysis' }] },
      { id: 'phase-3', name: 'Phase III', components: [{ name: 'Psychometric Test', role: 'qualifying' }, { name: 'Group Exercise and Interview', role: 'interview' }] },
    ],
  },
  subjects: [
    subj('english', 'English Language', 'Reading, grammar and vocabulary', T.BANK_ENGLISH),
    subj('quant', 'Quantitative Aptitude', 'Prelims section: speed arithmetic, series and data', T.BANK_QUANT, { when: { stage: PRE } }),
    subj('reasoning', 'Reasoning Ability', 'Puzzles, seating, syllogism and logic', T.BANK_REASONING),
    subj('computer', 'Computer Aptitude', 'Tested with Reasoning in Mains', ['Computer Fundamentals', 'Number Systems', 'Logic Gates', 'Networking and Internet', 'Software and Security'], { when: { stage: MAIN } }),
    subj('data', 'Data Analysis and Interpretation', 'Mains section: charts, caselets and comparisons', T.BANK_DI, { when: { stage: MAIN } }),
    subj('awareness', 'General, Economy and Banking Awareness', 'Mains section, the most questions of any', T.BANK_AWARENESS, { when: { stage: MAIN } }),
    subj('descriptive', 'Descriptive Paper', 'Mains writing test, in English', [], { when: { stage: MAIN }, notAssessed: DESCRIPTIVE }),
  ],
  onboarding: COMPETITIVE, target: { kinds: ['qualify', 'score'], cycleLabel: 'Exam cycle' },
  assessment: { enabled: true, questionTypes: MCQ, difficultyLevels: LEVELS, bank: 'none', style: 'Bank PO style. State every condition a puzzle needs so exactly one answer follows. Avoid rates and figures that change over time.' },
};

const RBI_GRADE_B: ExamConfiguration = {
  examId: 'RBI_GRADE_B', goal: 'RBI Grade B', examName: 'RBI Officers in Grade B (Direct Recruitment), General', shortName: 'RBI Grade B', aliases: [],
  category: 'banking', conductingAuthority: 'Reserve Bank of India (RBI)', educationLevel: 'Graduate',
  syllabus: { version: '2026-pattern', status: 'secondary', source: 'https://opportunities.rbi.org.in', checkedOn: CHECKED, note: 'RBI’s own page confirms the Phase II papers. Other details come from published summaries, so check the notice for your year. This covers the General cadre, not DEPR or DSIM.' },
  structure: {
    fields: [{ ...BANK_STAGE, options: [{ id: 'prelims', label: 'Phase I' }, { id: 'mains', label: 'Phase II' }, { id: 'both', label: 'Both phases' }] }],
    stages: [
      { id: 'phase-1', name: 'Phase I', when: { stage: PRE }, note: 'Qualifying for Phase II.', components: ['General Awareness', 'Quantitative Aptitude', 'English Language', 'Reasoning'].map((name) => ({ name, role: 'screening' as const })) },
      { id: 'phase-2', name: 'Phase II', when: { stage: MAIN }, components: [{ name: 'Paper I: Economic and Social Issues', role: 'scored' }, { name: 'Paper II: English (Writing Skills)', role: 'scored' }, { name: 'Paper III: General Finance and Management', role: 'scored' }] },
      { id: 'interview', name: 'Interview', components: [{ name: 'Interview', role: 'interview', detail: '75 marks' }] },
    ],
  },
  subjects: [
    subj('awareness', 'General Awareness', 'Phase I: banking, economy and static knowledge', T.BANK_AWARENESS, { when: { stage: PRE } }),
    subj('quant', 'Quantitative Aptitude', 'Phase I: arithmetic, series and data', T.BANK_QUANT, { when: { stage: PRE } }),
    subj('reasoning', 'Reasoning', 'Phase I: puzzles, seating and logic', T.BANK_REASONING, { when: { stage: PRE } }),
    subj('english', 'English Language', 'Phase I: reading, grammar and vocabulary', T.BANK_ENGLISH, { when: { stage: PRE } }),
    subj('esi', 'Economic and Social Issues', 'Phase II Paper I', ['Growth and Development', 'Measurement of Growth', 'Poverty Alleviation and Employment', 'Sustainable Development', 'Economic Reforms', 'Globalisation and Balance of Payments', 'International Institutions', 'Social Structure in India'], { when: { stage: MAIN } }),
    subj('finance', 'Finance and Management', 'Phase II Paper III', ['Financial System and Regulators', 'Financial Markets', 'Risk Management in Banking', 'Basics of Derivatives', 'Financial Inclusion', 'Corporate Governance', 'Management Principles', 'Leadership and Motivation', 'Communication'], { when: { stage: MAIN } }),
    subj('writing', 'English (Writing Skills)', 'Phase II Paper II', [], { when: { stage: MAIN }, notAssessed: DESCRIPTIVE }),
  ],
  onboarding: COMPETITIVE, target: { kinds: ['qualify', 'score'], cycleLabel: 'Exam cycle' },
  assessment: { enabled: true, questionTypes: MCQ, difficultyLevels: LEVELS, bank: 'none', style: 'RBI Grade B style: conceptual. Avoid rates and figures that change over time.' },
};

// ── Teaching ────────────────────────────────────────────────────────────────────────────────────

const CTET_LANGUAGES = [
  'English', 'Hindi', 'Assamese', 'Bengali', 'Bodo', 'Dogri', 'Garo', 'Gujarati', 'Kannada', 'Kashmiri', 'Khasi', 'Konkani', 'Maithili', 'Malayalam', 'Manipuri',
  'Marathi', 'Mizo', 'Nepali', 'Odia', 'Punjabi', 'Sanskrit', 'Santhali', 'Tamil', 'Telugu', 'Tibetan', 'Urdu',
];
const P1 = ['paper-1', 'both'];
const P2 = ['paper-2', 'both'];
const otherThanEnglishHindi = (list: readonly string[]) => list.map(slug).filter((l) => l !== 'english' && l !== 'hindi');

const CTET: ExamConfiguration = {
  examId: 'CTET', goal: 'CTET', examName: 'Central Teacher Eligibility Test', shortName: 'CTET', aliases: ['CTET / STET'],
  category: 'teaching', conductingAuthority: 'Central Board of Secondary Education (CBSE)', educationLevel: 'Teacher training qualification',
  syllabus: { version: '2026-september', status: 'official', source: 'https://ctet.nic.in/information-bulletin/', checkedOn: CHECKED },
  structure: {
    fields: [
      { key: 'paper', label: 'Which paper are you taking?', options: [{ id: 'paper-1', label: 'Paper I', description: 'To teach Classes 1 to 5' }, { id: 'paper-2', label: 'Paper II', description: 'To teach Classes 6 to 8' }, { id: 'both', label: 'Both papers' }] },
      { key: 'group', label: 'Your Paper II subject group', when: { paper: P2 }, options: [{ id: 'maths-science', label: 'Mathematics and Science' }, { id: 'social', label: 'Social Studies / Social Science' }] },
      { key: 'language1', label: 'Language I', help: 'Language I and Language II must be different.', options: options(CTET_LANGUAGES) },
      { key: 'language2', label: 'Language II', options: options(CTET_LANGUAGES) },
    ],
    stages: [
      { id: 'paper-1', name: 'Paper I: Classes 1 to 5', when: { paper: P1 }, note: '150 questions, 150 marks, two and a half hours.', components: ['Child Development and Pedagogy', 'Mathematics', 'Environmental Studies', 'Language I', 'Language II'].map((name) => ({ name, role: 'scored' as const, detail: '30 questions' })) },
      {
        id: 'paper-2', name: 'Paper II: Classes 6 to 8', when: { paper: P2 }, note: '150 questions, 150 marks, two and a half hours.', components: [
          { name: 'Child Development and Pedagogy', role: 'scored', detail: '30 questions' }, { name: 'Mathematics and Science', role: 'scored', detail: '60 questions', when: { group: ['maths-science'] } },
          { name: 'Social Studies / Social Science', role: 'scored', detail: '60 questions', when: { group: ['social'] } }, { name: 'Language I', role: 'scored', detail: '30 questions' }, { name: 'Language II', role: 'scored', detail: '30 questions' },
        ],
      },
    ],
  },
  subjects: [
    subj('cdp', 'Child Development and Pedagogy', 'How children grow, learn and are assessed', T.CTET_CDP),
    subj('maths-1', 'Mathematics (Paper I)', 'Primary maths content and how to teach it', ['Geometry and Shapes', 'Numbers', 'Addition and Subtraction', 'Multiplication and Division', 'Measurement, Weight, Time and Volume', 'Data Handling', 'Patterns', 'Money', 'Pedagogy of Mathematics'], { when: { paper: P1 } }),
    subj('evs', 'Environmental Studies', 'Family, food, shelter, water, travel and EVS teaching', ['Family and Friends', 'Food', 'Shelter', 'Water', 'Travel', 'Things We Make and Do', 'Pedagogy of EVS'], { when: { paper: P1 } }),
    subj('maths-2', 'Mathematics (Paper II)', 'Upper-primary maths and how to teach it', ['Number System', 'Algebra', 'Ratio and Proportion', 'Geometry', 'Mensuration', 'Data Handling', 'Pedagogy of Mathematics'], { when: { paper: P2, group: ['maths-science'] } }),
    subj('science', 'Science', 'Upper-primary science and how to teach it', ['Food', 'Materials', 'The World of the Living', 'Moving Things, People and Ideas', 'How Things Work', 'Natural Phenomena', 'Natural Resources', 'Pedagogy of Science'], { when: { paper: P2, group: ['maths-science'] } }),
    subj('social', 'Social Studies / Social Science', 'History, geography, civics and how to teach them', ['History', 'Geography', 'Social and Political Life', 'Pedagogy of Social Science'], { when: { paper: P2, group: ['social'] } }),
    subj('language1-english', 'Language I: English', 'Comprehension and language teaching', T.LANGUAGE_PEDAGOGY, { when: { language1: ['english'] } }),
    subj('language1-hindi', 'Language I: Hindi', 'Comprehension and language teaching', T.LANGUAGE_PEDAGOGY, { when: { language1: ['hindi'] } }),
    subj('language1-other', 'Language I', 'Comprehension and language teaching', T.LANGUAGE_PEDAGOGY, { when: { language1: otherThanEnglishHindi(CTET_LANGUAGES) }, notAssessed: OTHER_LANGUAGE }),
    subj('language2-english', 'Language II: English', 'Comprehension and language teaching', T.LANGUAGE_PEDAGOGY, { when: { language2: ['english'] } }),
    subj('language2-hindi', 'Language II: Hindi', 'Comprehension and language teaching', T.LANGUAGE_PEDAGOGY, { when: { language2: ['hindi'] } }),
    subj('language2-other', 'Language II', 'Comprehension and language teaching', T.LANGUAGE_PEDAGOGY, { when: { language2: otherThanEnglishHindi(CTET_LANGUAGES) }, notAssessed: OTHER_LANGUAGE }),
  ],
  onboarding: COMPETITIVE, target: { kinds: ['qualify', 'score'], maxMarks: 150, cycleLabel: 'Exam year' },
  assessment: { enabled: true, questionTypes: MCQ, difficultyLevels: LEVELS, bank: 'official-key', style: 'CTET style: about half the questions test classroom understanding rather than recall. Exactly one option must be clearly best.' },
};

/** Subjects a teaching exam offers. A null topic list means no checked syllabus is held. */
type TeachingSubject = [label: string, description: string, topics: string[] | null, notAssessed?: string];
const teachingSubjects = (field: string, level: When, list: TeachingSubject[], prefix: string): ExamSubject[] =>
  list.map(([label, description, topics, notAssessed = topics ? undefined : NO_SYLLABUS]) => subj(`${prefix}-${slug(label)}`, label, description, topics ?? [], {
    when: { ...level, [field]: [slug(label)] }, ...(notAssessed ? { notAssessed } : {}),
  }));

const SECONDARY_TEACHING: TeachingSubject[] = [
  ['Mathematics', 'Your teaching subject', T.SECONDARY.maths], ['Science', 'Your teaching subject', T.SECONDARY.science], ['Social Science', 'Your teaching subject', T.SECONDARY.social],
  ['English', 'Your teaching subject', T.SENIOR.english], ['Hindi', 'Your teaching subject', T.SECONDARY.hindi], ['Sanskrit', 'Your teaching subject', T.SECONDARY.sanskrit],
  ['Urdu', 'Your teaching subject', null], ['Bengali', 'Your teaching subject', null], ['Maithili', 'Your teaching subject', null], ['Arabic', 'Your teaching subject', null], ['Persian', 'Your teaching subject', null],
  ['Physical Education', 'Your teaching subject', null], ['Music', 'Your teaching subject', null], ['Fine Arts', 'Your teaching subject', null], ['Dance', 'Your teaching subject', null],
];
const SENIOR_TEACHING: TeachingSubject[] = [
  ['Physics', 'Your teaching subject', T.SENIOR.physics], ['Chemistry', 'Your teaching subject', T.SENIOR.chemistry], ['Mathematics', 'Your teaching subject', T.SENIOR.maths],
  ['Botany', 'Your teaching subject', T.SENIOR.botany], ['Zoology', 'Your teaching subject', T.SENIOR.zoology], ['History', 'Your teaching subject', T.SENIOR.history],
  ['Political Science', 'Your teaching subject', T.SENIOR.polity], ['Geography', 'Your teaching subject', T.SENIOR.geography], ['Economics', 'Your teaching subject', T.SENIOR.economics],
  ['Sociology', 'Your teaching subject', T.SENIOR.sociology], ['Psychology', 'Your teaching subject', T.SENIOR.psychology], ['Philosophy', 'Your teaching subject', T.SENIOR.philosophy],
  ['Home Science', 'Your teaching subject', T.SENIOR.homescience], ['Computer Science', 'Your teaching subject', T.SENIOR.computer], ['Accountancy', 'Your teaching subject', T.SENIOR.accountancy],
  ['Business Studies', 'Your teaching subject', T.SENIOR.business], ['Entrepreneurship', 'Your teaching subject', null], ['English', 'Your teaching subject', T.SENIOR.english], ['Hindi', 'Your teaching subject', T.SECONDARY.hindi],
  ['Sanskrit', 'Your teaching subject', T.SECONDARY.sanskrit], ['Urdu', 'Your teaching subject', null], ['Bengali', 'Your teaching subject', null], ['Maithili', 'Your teaching subject', null], ['Bhojpuri', 'Your teaching subject', null],
  ['Magahi', 'Your teaching subject', null], ['Pali', 'Your teaching subject', null], ['Prakrit', 'Your teaching subject', null], ['Arabic', 'Your teaching subject', null], ['Persian', 'Your teaching subject', null],
  ['Music', 'Your teaching subject', null], ['Agriculture', 'Your teaching subject', null],
];
const MIDDLE_TEACHING: TeachingSubject[] = [
  ['Mathematics and Science', 'Your teaching subject', [...T.MIDDLE.maths, ...T.MIDDLE.science]], ['Social Science', 'Your teaching subject', T.MIDDLE.social], ['English', 'Your teaching subject', T.SENIOR.english],
  ['Hindi', 'Your teaching subject', T.SECONDARY.hindi], ['Sanskrit', 'Your teaching subject', T.SECONDARY.sanskrit], ['Urdu', 'Your teaching subject', null],
];
const labelsOf = (list: TeachingSubject[]) => list.map(([l]) => l);

/** Labels keep the ids that saved profiles already use, so "Bengali" and not BSEB's "Bangla". */
const stetSubjects = (list: Array<[label: string, topics: string[], notAssessed?: string]>): TeachingSubject[] => list.map(([l, topics, no]) => [l, 'Your subject, 100 of the 150 questions', topics, no]);
const STET_1 = stetSubjects([
  ['Mathematics', STET_PAPER_1.maths], ['Science', STET_PAPER_1.science], ['Social Science', STET_PAPER_1.social], ['English', STET_PAPER_1.english], ['Hindi', STET_PAPER_1.hindi], ['Sanskrit', STET_PAPER_1.sanskrit], ['Urdu', STET_PAPER_1.urdu, OTHER_LANGUAGE],
  ['Bengali', STET_PAPER_1.bangla, OTHER_LANGUAGE], ['Maithili', STET_PAPER_1.maithili, OTHER_LANGUAGE], ['Bhojpuri', STET_PAPER_1.bhojpuri, OTHER_LANGUAGE], ['Arabic', STET_PAPER_1.arabic, OTHER_LANGUAGE], ['Persian', STET_PAPER_1.persian, OTHER_LANGUAGE],
  ['Physical Education', STET_PAPER_1.pe], ['Music', STET_PAPER_1.music], ['Fine Arts', STET_PAPER_1.arts], ['Dance', STET_PAPER_1.dance],
]);
const STET_2 = stetSubjects([
  ['Computer Science', STET_PAPER_2.computer], ['Physics', STET_PAPER_2.physics], ['Chemistry', STET_PAPER_2.chemistry], ['Mathematics', STET_PAPER_2.maths], ['Botany', STET_PAPER_2.botany], ['Zoology', STET_PAPER_2.zoology], ['History', STET_PAPER_2.history], ['Political Science', STET_PAPER_2.polity],
  ['Geography', STET_PAPER_2.geography], ['Economics', STET_PAPER_2.economics], ['Sociology', STET_PAPER_2.sociology], ['Psychology', STET_PAPER_2.psychology], ['Philosophy', STET_PAPER_2.philosophy], ['Home Science', STET_PAPER_2.homescience], ['Commerce', STET_PAPER_2.commerce],
  ['Agriculture', STET_PAPER_2.agriculture], ['English', STET_PAPER_2.english], ['Hindi', STET_PAPER_2.hindi], ['Sanskrit', STET_PAPER_2.sanskrit], ['Urdu', STET_PAPER_2.urdu, OTHER_LANGUAGE], ['Bengali', STET_PAPER_2.bangla, OTHER_LANGUAGE], ['Maithili', STET_PAPER_2.maithili, OTHER_LANGUAGE],
  ['Bhojpuri', STET_PAPER_2.bhojpuri, OTHER_LANGUAGE], ['Magahi', STET_PAPER_2.magahi, OTHER_LANGUAGE], ['Pali', STET_PAPER_2.pali, OTHER_LANGUAGE], ['Prakrit', STET_PAPER_2.prakrit, OTHER_LANGUAGE], ['Arabic', STET_PAPER_2.arabic, OTHER_LANGUAGE], ['Persian', STET_PAPER_2.persian, OTHER_LANGUAGE],
  ['Music', STET_PAPER_2.music],
]);

const BIHAR_STET: ExamConfiguration = {
  examId: 'BIHAR_STET', goal: 'Bihar STET', examName: 'Bihar Secondary Teacher Eligibility Test', shortName: 'Bihar STET', aliases: ['STET'],
  category: 'teaching', conductingAuthority: 'Bihar School Examination Board (BSEB)', educationLevel: 'Graduate or postgraduate with B.Ed.',
  syllabus: { version: 'stet-2026-pr-183', status: 'secondary', source: 'BSEB notice PR 183/2026 (pattern) and STET 2023 subject syllabi (topics)', checkedOn: '2026-12-29', note: 'The pattern comes from BSEB’s notice for STET 2026. Topics come from BSEB’s 2023 syllabus for each subject, which we read from a coaching site’s copies.' },
  structure: {
    fields: [
      { key: 'paper', label: 'Which paper are you taking?', options: [{ id: 'paper-1', label: 'Paper 1', description: 'To teach Classes 9 and 10' }, { id: 'paper-2', label: 'Paper 2', description: 'To teach Classes 11 and 12' }] },
      { key: 'subject1', label: 'Your subject', when: { paper: ['paper-1'] }, options: options(labelsOf(STET_1)) },
      { key: 'subject2', label: 'Your subject', when: { paper: ['paper-2'] }, options: options(labelsOf(STET_2)) },
    ],
    stages: [{
      id: 'stet', name: 'Computer-based test', note: '150 questions, 150 marks, 2 hours 30 minutes. No marks are lost for a wrong answer. To qualify: General 50%, BC 45.5%, EBC 42.5%, and 40% for SC, ST, women and disabled candidates.',
      components: [{ name: 'Your subject', role: 'scored', detail: '100 questions' }, { name: 'Art of Teaching', role: 'scored', detail: '30 questions' }, { name: 'Other Skills', role: 'scored', detail: '20 questions' }],
    }],
  },
  subjects: [
    ...teachingSubjects('subject1', { paper: ['paper-1'] }, STET_1, 'secondary'),
    ...teachingSubjects('subject2', { paper: ['paper-2'] }, STET_2, 'senior'),
    subj('teaching', 'Art of Teaching', 'Teaching methods, planning and assessment', STET_ART_OF_TEACHING),
    subj('skills', 'Other Skills', 'General knowledge, environment, maths and logic', STET_OTHER_SKILLS),
  ],
  onboarding: COMPETITIVE, target: { kinds: ['qualify', 'score'], maxMarks: 150, cycleLabel: 'Exam year' },
  assessment: { enabled: true, questionTypes: MCQ, difficultyLevels: LEVELS, bank: 'stet-provisional', style: 'Bihar STET style: short, direct questions with four options, at graduate level for Paper 1 and honours level for Paper 2.' },
};

const TRE_GS = ['Elementary Mathematics', 'General Awareness', 'General Science', 'Indian National Movement', 'Geography'];
const TRE_SUBJECT_LEVELS = ['class-6-8', 'class-9-10', 'class-11-12'];
/** Advertisement 15/2026 has no Agriculture paper. Past Computer Science papers follow SCERT's C++ syllabus and go past it, so it has its own topics. */
const TRE_SENIOR: TeachingSubject[] = SENIOR_TEACHING.filter(([l]) => l !== 'Agriculture')
  .map(([l, d, topics]) => [l, d, l === 'Computer Science' ? T.TRE_COMPUTER : topics]);

const BIHAR_TRE: ExamConfiguration = {
  examId: 'BPSC_TRE', goal: 'Bihar TRE', examName: 'Bihar School Teacher Recruitment Examination (TRE 4.0)', shortName: 'Bihar TRE', aliases: ['TRE Bihar', 'Bihar TRE PRT', 'Bihar TRE TGT', 'Bihar TRE PGT', 'BPSC TRE'],
  category: 'teaching', conductingAuthority: 'Bihar Public Service Commission (BPSC)', educationLevel: 'Teacher training plus CTET, BTET or STET',
  syllabus: { version: 'tre-4.0-advt-15-2026', status: 'official', source: 'https://bpsc.bihar.gov.in (Advertisement 15/2026)', checkedOn: '2026-12-29', note: 'From the BPSC advertisement of 22 September 2026, which replaced 14/2026 and has no Prelims. BPSC lists no subject topics. It links them to SCERT and NCERT books, at the level of the qualification needed.' },
  structure: {
    fields: [
      { key: 'level', label: 'Which classes do you want to teach?', options: [{ id: 'class-1-5', label: 'Classes 1 to 5', description: 'Primary, no separate subject paper' }, { id: 'class-6-8', label: 'Classes 6 to 8', description: 'Middle school' }, { id: 'class-9-10', label: 'Classes 9 and 10', description: 'Secondary' }, { id: 'class-11-12', label: 'Classes 11 and 12', description: 'Higher secondary' }] },
      { key: 'subjectMiddle', label: 'Your subject', when: { level: ['class-6-8'] }, options: options(labelsOf(MIDDLE_TEACHING)) },
      { key: 'subjectSecondary', label: 'Your subject', when: { level: ['class-9-10'] }, options: options(labelsOf(SECONDARY_TEACHING)) },
      { key: 'subjectSenior', label: 'Your subject', when: { level: ['class-11-12'] }, options: options(labelsOf(TRE_SENIOR)) },
    ],
    stages: [
      {
        id: 'written', name: 'Written Examination', note: 'One objective paper: 150 questions, 150 marks, 2 hours 30 minutes. A wrong answer or a blank loses one-third of a mark. Mark option E to skip.', components: [
          { name: 'Part I: Language', role: 'qualifying', detail: '30 questions, 30% needed' },
          { name: 'Part II: General Studies', role: 'scored', detail: '120 questions', when: { level: ['class-1-5'] } },
          { name: 'Part II: General Studies', role: 'scored', detail: '40 questions', when: { level: TRE_SUBJECT_LEVELS } },
          { name: 'Part III: Your subject', role: 'scored', detail: '80 questions', when: { level: TRE_SUBJECT_LEVELS } },
        ],
      },
    ],
  },
  subjects: [
    ...teachingSubjects('subjectMiddle', { level: ['class-6-8'] }, MIDDLE_TEACHING, 'middle'),
    ...teachingSubjects('subjectSecondary', { level: ['class-9-10'] }, SECONDARY_TEACHING, 'secondary'),
    ...teachingSubjects('subjectSenior', { level: ['class-11-12'] }, TRE_SENIOR, 'senior'),
    subj('gs-primary', 'General Studies', 'The main scoring part for Classes 1 to 5', ['Elementary Mathematics', 'Mental Ability', 'General Awareness', 'General Science', 'Social Science', 'Indian National Movement', 'Geography and Environment'], { when: { level: ['class-1-5'] } }),
    subj('gs-mains', 'General Studies', 'Part II of the paper', TRE_GS, { when: { level: TRE_SUBJECT_LEVELS } }),
    subj('language', 'Language', 'English with Hindi, Urdu or Bangla. Qualifying, 30% needed', ['English Grammar', 'English Vocabulary', 'Hindi Grammar', 'Hindi Vocabulary'], { role: 'qualifying', preselect: false }),
  ],
  onboarding: COMPETITIVE, target: { kinds: ['qualify', 'score'], maxMarks: 150, cycleLabel: 'Exam cycle' },
  assessment: { enabled: true, questionTypes: MCQ, difficultyLevels: LEVELS, bank: 'official-key' },
};

const NET_SUBJECTS = [
  'Commerce', 'Computer Science and Applications', 'Economics', 'Education', 'English', 'Environmental Sciences', 'Geography', 'Hindi', 'History', 'Home Science', 'Law',
  'Library and Information Science', 'Management', 'Mass Communication and Journalism', 'Philosophy', 'Physical Education', 'Political Science', 'Psychology', 'Public Administration', 'Sanskrit', 'Social Work', 'Sociology', 'Urdu', 'Another subject',
];
const UGC_NET: ExamConfiguration = {
  examId: 'UGC_NET', goal: 'UGC NET', examName: 'UGC National Eligibility Test', shortName: 'UGC NET', aliases: ['NET'],
  category: 'teaching', conductingAuthority: 'National Testing Agency (NTA), for the UGC', educationLevel: 'Postgraduate',
  syllabus: { version: 'paper-1-ten-units', status: 'secondary', source: 'https://www.ugcnetonline.in/syllabus-new.php', checkedOn: CHECKED, note: 'Paper 1 follows its ten published units. We don’t hold a checked Paper 2 syllabus yet.' },
  structure: {
    fields: [{ key: 'paper2', label: 'Your Paper 2 subject', help: 'Not listed? Choose “Another subject”.', options: options(NET_SUBJECTS) }],
    stages: [{ id: 'net', name: 'Computer-based test', components: [{ name: 'Paper 1: Teaching and Research Aptitude', role: 'scored', detail: '50 questions, 100 marks' }, { name: 'Paper 2: Your subject', role: 'scored', detail: '100 questions, 200 marks' }] }],
  },
  subjects: [
    subj('paper-1', 'Paper 1: Teaching and Research Aptitude', 'Common to every UGC NET subject', ['Teaching Aptitude', 'Research Aptitude', 'Comprehension', 'Communication', 'Mathematical Reasoning and Aptitude', 'Logical Reasoning', 'Data Interpretation', 'Information and Communication Technology', 'People, Development and Environment', 'Higher Education System']),
    subj('paper-2', 'Paper 2: Your subject', 'The subject you chose', [], { notAssessed: NO_SYLLABUS }),
  ],
  onboarding: COMPETITIVE, target: { kinds: ['qualify', 'percentile'], cycleLabel: 'Exam cycle' },
  assessment: { enabled: true, questionTypes: MCQ, difficultyLevels: LEVELS, bank: 'none' },
};

// ── University ──────────────────────────────────────────────────────────────────────────────────

const CUET_LANGUAGES = ['Assamese', 'Bengali', 'Gujarati', 'Kannada', 'Malayalam', 'Marathi', 'Odia', 'Punjabi', 'Tamil', 'Telugu', 'Urdu'];
const cuet = (id: string, name: string, topics: string[] | null, description = 'Domain subject') =>
  subj(id, name, description, topics ?? [], { preselect: false, ...(topics ? {} : { notAssessed: NO_SYLLABUS }) });

const CUET: ExamConfiguration = {
  examId: 'CUET', goal: 'CUET', examName: 'Common University Entrance Test (UG)', shortName: 'CUET UG', aliases: ['CUET UG'],
  category: 'university', conductingAuthority: 'National Testing Agency (NTA)', educationLevel: 'Class 12, passed or appearing',
  syllabus: { version: '2026', status: 'official', source: 'https://cuet.nta.nic.in', checkedOn: CHECKED, note: 'Subjects follow the 2026 bulletins. Topics are Class 12 NCERT areas. Your university decides which subjects each course needs.' },
  structure: { fields: [], stages: [{ id: 'cuet', name: 'Computer-based test', note: 'Up to 5 tests of your choice, 50 questions each, all compulsory.', components: [{ name: 'Languages', role: 'scored' }, { name: 'Domain subjects', role: 'scored' }, { name: 'General Aptitude Test', role: 'scored' }] }] },
  maxSubjects: 5,
  subjects: [
    cuet('english', 'English', T.SENIOR.english, 'Language'), cuet('hindi', 'Hindi', T.SECONDARY.hindi, 'Language'),
    ...CUET_LANGUAGES.map((l) => subj(`lang-${slug(l)}`, l, 'Language', [], { preselect: false, notAssessed: OTHER_LANGUAGE })),
    cuet('gat', 'General Aptitude Test', ['General Knowledge', 'General Mental Ability', 'Numerical Ability', 'Quantitative Reasoning', 'Logical and Analytical Reasoning'], 'Needed by some courses'),
    cuet('physics', 'Physics', T.SENIOR.physics), cuet('chemistry', 'Chemistry', T.SENIOR.chemistry), cuet('maths', 'Mathematics / Applied Mathematics', T.SENIOR.maths), cuet('biology', 'Biology / Biotechnology / Biochemistry', T.SENIOR.biology),
    cuet('accountancy', 'Accountancy / Book Keeping', T.SENIOR.accountancy), cuet('business', 'Business Studies', T.SENIOR.business), cuet('economics', 'Economics / Business Economics', T.SENIOR.economics),
    cuet('history', 'History', T.SENIOR.history), cuet('geography', 'Geography / Geology', T.SENIOR.geography), cuet('polity', 'Political Science', T.SENIOR.polity), cuet('sociology', 'Sociology', T.SENIOR.sociology), cuet('psychology', 'Psychology', T.SENIOR.psychology),
    cuet('computer', 'Computer Science / Informatics Practices', T.SENIOR.computer), cuet('environment', 'Environmental Science', T.SENIOR.environment), cuet('home-science', 'Home Science', T.SENIOR.homescience),
    cuet('agriculture', 'Agriculture', null), cuet('anthropology', 'Anthropology', null), cuet('fine-arts', 'Fine Arts / Visual Arts', null), cuet('knowledge', 'Knowledge Tradition and Practices in India', null), cuet('mass-media', 'Mass Media / Mass Communication', null),
    cuet('performing-arts', 'Performing Arts', null), cuet('physical-education', 'Physical Education', null), cuet('sanskrit', 'Sanskrit', T.SECONDARY.sanskrit),
  ],
  onboarding: COMPETITIVE, target: { kinds: ['score', 'percentile'], cycleLabel: 'Exam year' },
  assessment: { enabled: true, questionTypes: MCQ, difficultyLevels: LEVELS, bank: 'none' },
};

/** Codes from gate2027.iitm.ac.in/exam_papers_and_syllabus. */
const GATE_PAPERS: Array<[string, string]> = [
  ['AE', 'Aerospace Engineering'], ['AG', 'Agricultural Engineering'], ['AR', 'Architecture and Planning'], ['BM', 'Biomedical Engineering'], ['BT', 'Biotechnology'], ['CE', 'Civil Engineering'],
  ['CH', 'Chemical Engineering'], ['CS', 'Computer Science and Information Technology'], ['CY', 'Chemistry'], ['DA', 'Data Science and Artificial Intelligence'], ['EC', 'Electronics and Communication Engineering'],
  ['EE', 'Electrical Engineering'], ['ES', 'Environmental Science and Engineering'], ['EY', 'Ecology and Evolution'], ['GE', 'Geomatics Engineering'], ['GG', 'Geology and Geophysics'], ['IN', 'Instrumentation Engineering'],
  ['MA', 'Mathematics'], ['ME', 'Mechanical Engineering'], ['MN', 'Mining Engineering'], ['MT', 'Metallurgical Engineering'], ['NM', 'Naval Architecture and Marine Engineering'], ['PE', 'Petroleum Engineering'], ['PH', 'Physics'],
  ['PI', 'Production and Industrial Engineering'], ['RA', 'Robotics and Automation'], ['ST', 'Statistics'], ['XE', 'Engineering Sciences'], ['XH', 'Humanities and Social Sciences'], ['XL', 'Life Sciences'],
];
const GATE_CORE: Record<string, string[]> = {
  CS: ['Digital Logic', 'Computer Organization and Architecture', 'Programming and Data Structures', 'Algorithms', 'Theory of Computation', 'Compiler Design', 'Operating System', 'Databases', 'Computer Networks'],
  ME: ['Engineering Mechanics', 'Strength of Materials', 'Theory of Machines and Vibrations', 'Machine Design', 'Fluid Mechanics', 'Heat Transfer', 'Thermodynamics', 'Manufacturing Engineering', 'Industrial Engineering'],
  EE: ['Electric Circuits', 'Electromagnetic Fields', 'Signals and Systems', 'Electrical Machines', 'Power Systems', 'Control Systems', 'Electrical Measurements', 'Analog and Digital Electronics', 'Power Electronics'],
  EC: ['Networks, Signals and Systems', 'Electronic Devices', 'Analog Circuits', 'Digital Circuits', 'Control Systems', 'Communications', 'Electromagnetics'],
  CE: ['Structural Engineering', 'Geotechnical Engineering', 'Water Resources Engineering', 'Environmental Engineering', 'Transportation Engineering', 'Geomatics Engineering'],
};
const GATE_HELD = Object.keys(GATE_CORE).map((c) => c.toLowerCase());
const GATE: ExamConfiguration = {
  examId: 'GATE', goal: 'GATE', examName: 'Graduate Aptitude Test in Engineering', shortName: 'GATE', aliases: ['GATE CS', 'GATE_CS'],
  category: 'university', conductingAuthority: 'IIT Madras, for GATE 2027', educationLevel: 'Third-year undergraduate or higher',
  syllabus: { version: '2027', status: 'official', source: 'https://gate2027.iitm.ac.in/exam_papers_and_syllabus', checkedOn: CHECKED, note: 'Papers and General Aptitude come from GATE 2027. Core subject areas for CS, ME, EE, EC and CE follow the long-standing section names, so check your paper’s 2027 syllabus.' },
  structure: {
    fields: [{ key: 'paper', label: 'Which paper are you taking?', options: GATE_PAPERS.map(([code, name]) => ({ id: code.toLowerCase(), label: `${name} (${code})` })) }],
    stages: [{ id: 'gate', name: 'Computer-based test', note: '100 marks in total.', components: [{ name: 'General Aptitude', role: 'scored', detail: '15 marks' }, { name: 'Your paper’s syllabus', role: 'scored', detail: '85 marks' }] }],
  },
  subjects: [
    subj('aptitude', 'General Aptitude', 'Common to all 30 papers', ['Verbal Aptitude', 'Quantitative Aptitude', 'Analytical Aptitude', 'Spatial Aptitude']),
    subj('maths', 'Engineering Mathematics', 'Part of your paper’s syllabus', ['Linear Algebra', 'Calculus', 'Probability and Statistics'], { when: { paper: GATE_HELD } }),
    ...Object.entries(GATE_CORE).map(([code, topics]) => subj(`core-${code.toLowerCase()}`, `${GATE_PAPERS.find(([c]) => c === code)![1]} core`, 'The core subjects of your paper', topics, { when: { paper: [code.toLowerCase()] } })),
    subj('core-other', 'Your paper’s core subjects', 'The rest of your paper', [], { when: { paper: GATE_PAPERS.map(([c]) => c.toLowerCase()).filter((c) => !GATE_HELD.includes(c)) }, notAssessed: NO_SYLLABUS }),
  ],
  onboarding: COMPETITIVE, target: { kinds: ['rank', 'score', 'qualify'], maxMarks: 100, cycleLabel: 'Exam year' },
  assessment: { enabled: true, questionTypes: MCQ, difficultyLevels: LEVELS, bank: 'none' },
};

// ── Other ───────────────────────────────────────────────────────────────────────────────────────

const OLYMPIADS: ExamConfiguration = {
  examId: 'OLYMPIADS', goal: 'Olympiads', examName: 'Science and Mathematics Olympiads', shortName: 'Olympiads', aliases: [],
  category: 'other', conductingAuthority: 'Depends on the Olympiad', educationLevel: 'Class 6 to 12',
  syllabus: { version: 'broad-areas', status: 'broad', source: 'School subject areas at Olympiad depth', checkedOn: CHECKED, note: 'Each Olympiad sets its own syllabus. We cover the areas they share.' },
  structure: {
    fields: [
      { key: 'level', label: 'Which classes are you in?', options: [{ id: 'junior', label: 'Class 6 to 8' }, { id: 'secondary', label: 'Class 9 or 10' }, { id: 'senior', label: 'Class 11 or 12' }] },
    ],
    stages: [],
  },
  subjects: [
    subj('maths-junior', 'Mathematics', 'Number sense, shapes and logic', T.MIDDLE.maths, { when: { level: ['junior'] } }), subj('science-junior', 'Science', 'Class 6 to 8 science, in depth', T.MIDDLE.science, { when: { level: ['junior'] } }),
    subj('maths', 'Mathematics', 'Algebra, number theory, geometry and combinatorics', ['Algebra', 'Number Theory', 'Geometry', 'Combinatorics'], { when: { level: ['secondary', 'senior'] } }), subj('science', 'Science', 'Class 9 and 10 science, in depth', T.SECONDARY.science, { when: { level: ['secondary'] } }),
    subj('physics', 'Physics', 'Class 11 and 12 physics, in depth', T.SENIOR.physics, { when: { level: ['senior'] }, preselect: false }), subj('chemistry', 'Chemistry', 'Class 11 and 12 chemistry, in depth', T.SENIOR.chemistry, { when: { level: ['senior'] }, preselect: false }), subj('biology', 'Biology', 'Class 11 and 12 biology, in depth', T.SENIOR.biology, { when: { level: ['senior'] }, preselect: false }),
  ],
  onboarding: COMPETITIVE, target: { kinds: ['qualify', 'rank'], cycleLabel: 'Year' },
  assessment: { enabled: true, questionTypes: MCQ, difficultyLevels: LEVELS, bank: 'none' },
};

const FOUNDATION: ExamConfiguration = {
  examId: 'FOUNDATION', goal: 'Foundation', examName: 'Foundation for JEE and NEET', shortName: 'Foundation (Class 8–10)', aliases: [],
  category: 'other', conductingAuthority: 'Early preparation, not a single exam', educationLevel: 'Class 8 to 10',
  syllabus: { version: 'broad-areas', status: 'broad', source: 'NCERT subject areas for Classes 8 to 10', checkedOn: CHECKED, note: 'Topics are the school areas that JEE and NEET later build on.' },
  structure: { fields: [{ key: 'classLevel', label: 'Which class are you in?', options: ['8', '9', '10'].map((n) => ({ id: `class-${n}`, label: `Class ${n}` })) }], stages: [] },
  subjects: [
    subj('maths-junior', 'Mathematics', 'Numbers, early algebra and shapes', T.MIDDLE.maths, { when: { classLevel: ['class-8'] } }), subj('science-junior', 'Science', 'Class 8 science', T.MIDDLE.science, { when: { classLevel: ['class-8'] } }),
    subj('maths', 'Mathematics', 'Algebra, geometry and trigonometry', T.SECONDARY.maths, { when: { classLevel: SECONDARY } }), subj('science', 'Science', 'Physics, chemistry and biology basics', T.SECONDARY.science, { when: { classLevel: SECONDARY } }),
    subj('ability', 'Mental Ability', 'Patterns, logic and puzzles', ['Number Series', 'Analogy and Classification', 'Coding and Decoding', 'Logical Reasoning']),
  ],
  onboarding: { ...COMPETITIVE, showClassSelection: true }, target: { kinds: ['score'], cycleLabel: 'Year' },
  assessment: { enabled: true, questionTypes: MCQ, difficultyLevels: LEVELS, bank: 'none' },
};

const NO_BASELINE = 'We don’t hold a syllabus for this, so a starting check would be guesswork. Your tutor, notes and practice tools all work without it.';
const open = (examId: string, goal: string, examName: string, aliases: string[], educationLevel: string): ExamConfiguration => ({
  examId, goal, examName, shortName: goal, aliases, category: 'other', conductingAuthority: '', educationLevel,
  syllabus: { version: 'none', status: 'broad', source: '', checkedOn: CHECKED, note: NO_BASELINE },
  structure: { fields: [], stages: [] }, subjects: [],
  onboarding: { ...COMPETITIVE, showTargetSelection: false }, target: { kinds: [], cycleLabel: 'Year' },
  assessment: { enabled: false, reason: NO_BASELINE, questionTypes: [], difficultyLevels: [], bank: 'none' },
});

export const EXAM_CONFIGURATIONS: readonly ExamConfiguration[] = [
  SCHOOL, JEE_MAIN, JEE_ADVANCED, NEET, UPSC, BPSC, STATE_PSC, SSC_CGL, SSC_CHSL, RRB_NTPC, IBPS_PO, SBI_PO, RBI_GRADE_B,
  CTET, BIHAR_STET, BIHAR_TRE, UGC_NET, CUET, GATE, OLYMPIADS, FOUNDATION,
  open('COLLEGE', 'College', 'College or university course', [], 'Undergraduate or postgraduate'),
  open('OTHER', 'Other', 'Something else', [], 'Any'),
];

export const EXAM_CATEGORIES: ReadonlyArray<{ id: ExamConfiguration['category']; label: string }> = [
  { id: 'school', label: 'School' }, { id: 'engineering-medical', label: 'Engineering and medical' }, { id: 'civil-services', label: 'Civil services' },
  { id: 'ssc-railways', label: 'SSC and railways' }, { id: 'banking', label: 'Banking' }, { id: 'teaching', label: 'Teaching' },
  { id: 'university', label: 'University entrance and GATE' }, { id: 'other', label: 'Other' },
];
