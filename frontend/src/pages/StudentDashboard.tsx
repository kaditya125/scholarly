import React, { useMemo, useState, useEffect, useRef } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { 
  Film,
  Layers,
  Search,
  Mic,
  ArrowUp,
  MessageSquare,
  BookOpen,
  Headphones,
  Lightbulb,
  FileText,
  FileImage,
  Map,
  Image as ImageIcon,
  CheckSquare,
  FileAudio,
  FolderOpen,
  Plus,
  Paperclip,
  Sparkles,
  Brain,
  BrainCircuit,
  Activity,
  Trophy,
  Flame,
  Clock,
  HelpCircle,
  Target,
  Compass,
  ArrowRight,
  Gift,
  X
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { OpenAI, Groq, Nvidia } from '@lobehub/icons';
import { cn } from "../lib/utils";
import { useAuth } from "../lib/AuthContext";
import { celebrationKey, ONBOARDING_COMPLETED_KEY, shouldShowOnboardingCelebration } from "../lib/authFlow";
import { useProfile } from "../hooks/api/useProfile";
import { useUserStats } from "../hooks/api/useUserStats";
import { useLaunchTest } from "../hooks/ai/useLaunchTest";
import { useTheme } from "../lib/ThemeContext";
import { api } from "../lib/api/client";
import { OnboardingChecklist } from "../components/dashboard/OnboardingChecklist";
import QuickLaunchCards from "../components/dashboard/QuickLaunchCards";
import { LearningVelocityWidget } from "../components/dashboard/LearningVelocityWidget";
import { FocusAreasWidget } from "../components/dashboard/FocusAreasWidget";
import { StudentMascot3D, type StudentMascotHandle } from "../components/dashboard/StudentMascot3D";
import { useCompanion } from "../hooks/useCompanion";
import { useDockedCompanion } from "../hooks/useDockedCompanion";
import { useStudentMilestones } from "../hooks/companion/useStudentMilestones";
import { SURPRISE_COUNT } from "../lib/companionGuide";
import { getExamAvatar } from "../lib/examAvatars";
import { getExamDoubts } from "../lib/examDoubts";
import { AvatarThoughtBubble } from "../components/dashboard/AvatarThoughtBubble";
import { OnboardingCelebrationModal } from "../components/dashboard/OnboardingCelebrationModal";
import { AiRecommendedDrills } from "../components/dashboard/AiRecommendedDrills";
import { AchievementsMilestones } from "../components/dashboard/AchievementsMilestones";

const GeminiIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className}>
    <defs>
      <linearGradient id="gemini-grad" x1="15%" y1="15%" x2="85%" y2="85%">
        <stop offset="0%" stopColor="#F95454" />
        <stop offset="50%" stopColor="#4285F4" />
        <stop offset="100%" stopColor="#34A853" />
      </linearGradient>
    </defs>
    <path d="M12 2C12 7.523 16.477 12 22 12C16.477 12 12 16.477 12 22C12 16.477 7.523 12 2 12C7.523 12 12 7.523 12 2Z" fill="url(#gemini-grad)" />
  </svg>
);

const SHORTCUTS = [
  { label: "AI Chat", icon: MessageSquare, path: "/chat" },
  { label: "Study Guide", icon: BookOpen, path: "/chat?type=study-guide" },
  { label: "AI Podcast", icon: Headphones, path: "/podcasts" },
  { label: "Deep Research", icon: Lightbulb, path: "/research" },
  { label: "AI Slides", icon: Layers, path: "/chat?type=slides" },
  { label: "Worksheet", icon: FileText, path: "/chat?type=worksheet" },
  { label: "Mind Map", icon: Map, path: "/chat?type=mindmap" },
  { label: "Flashcards", icon: Layers, path: "/flashcards" },
  { label: "Practice Exam", icon: CheckSquare, path: "/tests" },
  { label: "Meeting Notes", icon: FileAudio, path: "/chat?type=meeting-notes" },
];

const MODELS = [
  { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash', icon: GeminiIcon, badge: 'Fastest' },
  { id: 'gemini-2.5-pro', name: 'Gemini 2.5 Pro', icon: GeminiIcon, badge: 'Deep Reasoning' },
  { id: 'llama-3.3-70b-versatile', name: 'Llama 3.3 70B', icon: Groq, badge: 'Groq Speed' },
  { id: 'nvidia/nemotron-4-340b-instruct', name: 'Nemotron 340B', icon: Nvidia.Color, badge: 'NVIDIA' },
  { id: 'openai/gpt-oss-120b', name: 'GPT OSS 120B', icon: OpenAI, badge: 'OpenAI' },
];



function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good Morning';
  if (h < 17) return 'Good Afternoon';
  return 'Good Evening';
}

export default function StudentDashboard() {
  const { theme } = useTheme();
  const isDarkMode = theme === 'dark';
  const [isModelSelectorOpen, setIsModelSelectorOpen] = useState(false);
  const [selectedModel, setSelectedModel] = useState(MODELS[0]);
  const [prompt, setPrompt] = useState("");
  
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { profile, updateProfile } = useProfile();
  const { stats } = useUserStats();
  const launch = useLaunchTest();
  const mascotRef = useRef<StudentMascotHandle | null>(null);
  const mascotSlotRef = useRef<HTMLDivElement | null>(null);
  const mascotBoxRef = useRef<HTMLDivElement | null>(null);
  const lastThinkRef = useRef(0);
  const companion = useCompanion(user?.uid, mascotRef, mascotSlotRef);
  useStudentMilestones(user?.uid, stats?.gamification?.studyStreakDays, stats?.gamification?.badges);
  const dock = useDockedCompanion(mascotSlotRef, mascotBoxRef, mascotRef);
  const lastExplainRef = useRef(0);
  const lastEmptyAskRef = useRef(0);

  // React to genuine task completion events emitted elsewhere in the app
  useEffect(() => {
    const onTaskDone = () => mascotRef.current?.playCelebrate();
    window.addEventListener('sadhya:task-completed', onTaskDone);
    return () => window.removeEventListener('sadhya:task-completed', onTaskDone);
  }, []);


  // First-time onboarding celebration state
  const [showCelebration, setShowCelebration] = useState(false);

  // Check if first-time onboarding celebration should appear
  useEffect(() => {
    if (!user?.uid) return;

    // Manual test override via query param ?celebrate=1
    if (searchParams.get('celebrate') === '1') {
      setShowCelebration(true);
      return;
    }

    const localKey = celebrationKey(user.uid);
    const hasCelebratedLocal = localStorage.getItem(localKey) === 'true';
    const hasCelebratedProfile = profile?.hasCelebratedOnboarding === true;
    const justOnboarded = sessionStorage.getItem(ONBOARDING_COMPLETED_KEY) === 'true';

    if (shouldShowOnboardingCelebration({
      justOnboarded,
      hasCelebratedLocal,
      hasCelebratedProfile,
    })) {
      setShowCelebration(true);
    }
  }, [user?.uid, profile?.hasCelebratedOnboarding, searchParams]);

  const handleCelebrationClose = () => {
    setShowCelebration(false);
    mascotRef.current?.playCelebrate();
    if (!user?.uid) return;
    // Persist so the welcome shows once per student, across devices (profile) and reloads (local).
    localStorage.setItem(celebrationKey(user.uid), 'true');
    sessionStorage.removeItem(ONBOARDING_COMPLETED_KEY);
    updateProfile({ hasCelebratedOnboarding: true }).catch(() => {});
  };

  const firstName = useMemo(() => {
    return (user?.displayName || '').trim().split(' ')[0] || 'Scholar';
  }, [user?.displayName]);

  const targetExam = profile?.targetExam || 'Competitive Exams';
  // Exam-specific professional avatar shown in the greeting; falls back to a generic student
  // avatar when the goal has no dedicated one (College, Other, Olympiads, etc. — see examAvatars.ts).
  const examAvatar = useMemo(() => getExamAvatar(profile?.targetExam || profile?.goal), [profile?.targetExam, profile?.goal]);
  const examDoubts = useMemo(() => getExamDoubts(profile?.targetExam || profile?.goal), [profile?.targetExam, profile?.goal]);


  const [recentSessions, setRecentSessions] = useState<any[]>([]);
  useEffect(() => {
    if (!user?.uid) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await api.get(`/chat/sessions?userId=${user.uid}`);
        if (!cancelled) setRecentSessions(Array.isArray(res.data) ? res.data : []);
      } catch {
        if (!cancelled) setRecentSessions([]);
      }
    })();
    return () => { cancelled = true; };
  }, [user?.uid]);

  const latestSession = recentSessions.length > 0 ? recentSessions[0] : null;

  // Real assessment readiness & level
  const realReadiness = (typeof stats?.examReadiness === 'number' && stats.examReadiness > 0)
    ? Math.round(stats.examReadiness)
    : (typeof stats?.averageAccuracy === 'number' && stats.averageAccuracy > 0)
    ? Math.round(stats.averageAccuracy)
    : null;

  const realPrepLevel = realReadiness != null
    ? (realReadiness >= 75 ? 'Advanced Mastery' : realReadiness >= 45 ? 'Intermediate' : 'Foundation Level')
    : (stats?.totalTestsAttempted && stats.totalTestsAttempted > 0)
    ? `${stats.totalTestsAttempted} Test${stats.totalTestsAttempted > 1 ? 's' : ''} Practiced`
    : null;

  // The starting check's level, for the exam it was taken for. It is not a readiness score.
  const baseline = profile?.baselineSummary;
  const baselineLevel = baseline?.assessedLevel && (!profile?.examId || baseline.examId === profile.examId)
    ? { foundation: 'Building foundations', developing: 'Developing', strong: 'Strong' }[baseline.assessedLevel]
    : null;

  const handleGlobalChatSubmit = () => {
    if (prompt.trim()) {
      navigate(`/chat?prompt=${encodeURIComponent(prompt.trim())}&model=${selectedModel.id}`);
      return;
    }
    // Nothing typed: a puzzled shrug, then a head shake if it is sent empty again
    const now = Date.now();
    if (now - lastEmptyAskRef.current < 10000) companion.reply(['Shake_No'], 'Nope, still empty! Type anything, even one word.');
    else companion.reply(['Confused_Shrug'], 'You didn’t type anything! What shall we solve?', 'surprised');
    lastEmptyAskRef.current = now;
  };

  const handleGlobalChatKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      handleGlobalChatSubmit();
    }
  };

  return (
    <div className={cn(
      "w-full h-full overflow-y-auto custom-scrollbar font-sans transition-colors duration-300",
      isDarkMode ? "bg-[#131315] text-slate-100" : "bg-[#fafbfc] text-slate-900"
    )}>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">

        {/* 1. Header & Welcome Section */}
        <motion.div 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          // Top padding reserves room for the avatar's thought bubble so it never overlaps the header.
          className="flex items-center gap-0 sm:gap-1 relative pt-[78px] sm:pt-[84px]"
        >
          {/* Animated 3D student companion (preserves exact hero slot & static fallback) */}
          <div
            ref={mascotSlotRef}
            className={cn(
              "shrink-0 relative mr-1 sm:mr-2 self-start sm:self-center w-[126px] h-[152px] sm:w-[190px] sm:h-[222px] md:w-[214px] md:h-[248px]",
              dock.place !== "header" ? "z-40" : "z-10"
            )}
          >
            {/* Once the header scrolls away the companion walks off, fades out and comes along in the corner, to keep helping */}
            <div
              ref={mascotBoxRef}
              data-companion-place={dock.place}
              className={dock.isDocked ? "fixed bottom-3 right-3 sm:bottom-5 sm:right-6 z-40" : dock.place === "crossing" ? "relative pointer-events-none" : "relative"}
            >
              {dock.place !== "crossing" && <AvatarThoughtBubble
                doubts={examDoubts}
                speech={companion.speech}
                speechOnly={dock.isDocked}
                align={dock.isDocked ? "right" : "left"}
                isDarkMode={isDarkMode}
                onAsk={(q) => navigate(`/chat?prompt=${encodeURIComponent(q)}&model=${selectedModel.id}`)}
                onSpeechAction={companion.onSpeechAction}
                onInterest={() => {
                  const now = Date.now();
                  if (now - lastExplainRef.current < 12000) return;
                  lastExplainRef.current = now;
                  mascotRef.current?.playReaction(['Explain'], { afterCurrent: true });
                }}
                className={cn("absolute bottom-full mb-3 z-20", dock.isDocked ? "right-0" : "left-[38%]")}
              />}
              <StudentMascot3D
                ref={mascotRef}
                isDarkMode={isDarkMode}
                fallbackSrc={examAvatar.src}
                fallbackAlt={examAvatar.alt}
                onReady={companion.onReady}
                onTouch={companion.onTouch}
                onSpin={companion.onSpin}
                showSwitcher={dock.place === "header"}
                inCorner={dock.isDocked}
                isCrossing={dock.place === "crossing"}
                className={dock.isDocked ? "w-[92px] h-[110px] sm:w-[132px] sm:h-[158px]" : "w-[126px] h-[152px] sm:w-[190px] sm:h-[222px] md:w-[214px] md:h-[248px]"}
              />
              {dock.isDocked && (
                <button
                  type="button"
                  onClick={dock.dismiss}
                  aria-label="Hide companion"
                  title="Hide companion"
                  className={cn(
                    "absolute -right-2 top-0 w-6 h-6 rounded-full border flex items-center justify-center cursor-pointer transition-colors",
                    isDarkMode ? "bg-[#1c1c1f] border-white/15 text-slate-300 hover:text-white" : "bg-white border-slate-200 text-slate-500 hover:text-slate-900"
                  )}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Right Content Stack: Badge, Heading, Briefing line (100% aligned with Pic 3) */}
          <div className="space-y-1.5 sm:space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <div className={cn(
                "inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-[12px] font-medium border transition-colors shadow-2xs",
                isDarkMode
                  ? "bg-white/[0.04] border-white/10 text-slate-200"
                  : "bg-white border-slate-200/90 text-slate-700"
              )}>
                <span className="w-1.5 h-1.5 rounded-full bg-[#6ca855] dark:bg-[#c8e558] animate-pulse" />
                <span>Preparing for <strong className="font-semibold text-slate-900 dark:text-white">{targetExam}{profile?.targetYear ? ` ${profile.targetYear}` : ''}</strong></span>
              </div>
              <Link
                to="/passport"
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11.5px] font-semibold border transition-all",
                  isDarkMode
                    ? "bg-[#2f4389]/35 border-[#7391e0]/35 text-[#dce4ff] hover:bg-[#2f4389]/55 hover:border-[#c8e558]/50"
                    : "bg-[#2f4389]/10 border-[#2f4389]/25 text-[#223578] hover:bg-[#2f4389]/15"
                )}
              >
                <Sparkles className="w-3 h-3 text-[#6ca855] dark:text-[#c8e558]" />
                <span>2026 Study Passport</span>
                <ArrowRight className="w-3 h-3" />
              </Link>
              <button
                type="button"
                onClick={companion.hintSurprise}
                data-guide="surprises"
                title="Get a hint for the next surprise"
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11.5px] font-medium border transition-colors cursor-pointer",
                  isDarkMode
                    ? "bg-white/[0.04] border-white/10 text-slate-200 hover:border-[#c8e558]/50"
                    : "bg-white border-slate-200/90 text-slate-700 hover:border-[#6ca855]/60"
                )}
              >
                <Gift className="w-3 h-3 text-[#6ca855] dark:text-[#c8e558]" />
                <span>Surprises <span className="font-semibold tabular-nums">{companion.found.length}/{SURPRISE_COUNT}</span></span>
              </button>
            </div>

            <h1 className="text-[24px] sm:text-[34px] font-semibold tracking-[-0.035em] leading-[1.1] text-slate-900 dark:text-white">
              {getGreeting()},{' '}
              <span className="text-[#6ca855] dark:text-[#c8e558]">
                {firstName}
              </span>
            </h1>

          {/* Sleek Minimalist Briefing Line (100% Real Live Data) */}
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05, duration: 0.25 }}
            // Phones: one item per line so nothing is squeezed beside the mascot; wraps inline from sm.
            className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-x-3 gap-y-1 sm:gap-y-1.5 pt-0.5 text-[13px] sm:text-[13.5px] text-slate-500 dark:text-gray-400 font-normal leading-relaxed antialiased min-w-0"
          >
            {latestSession ? (
              <div className="flex items-center gap-1.5 min-w-0 max-w-full">
                <span className="shrink-0">Recently worked on</span>
                <Link
                  to={`/chat?session=${latestSession.sessionId}`}
                  className="font-medium text-slate-900 dark:text-white hover:text-[#6ca855] dark:hover:text-[#c8e558] hover:underline inline-flex items-center gap-1 transition-colors min-w-0"
                >
                  <span className="truncate sm:max-w-[340px]">{latestSession.title || (latestSession.topicType ? `${latestSession.topicType} session` : 'Study Session')}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#6ca855] dark:text-[#c8e558] shrink-0 inline" />
                </Link>
              </div>
            ) : (
              <span>Ready for today&rsquo;s <strong className="font-semibold text-slate-800 dark:text-slate-200">{targetExam}</strong> preparation session</span>
            )}

            <span className="text-slate-300 dark:text-gray-700 hidden sm:inline">•</span>

            <div data-guide="readiness" className="flex flex-wrap items-center gap-x-1.5 min-w-0">
              <span>Preparation:</span>
              {realReadiness != null ? (
                <>
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {realPrepLevel || (realReadiness >= 75 ? 'Advanced' : realReadiness >= 45 ? 'Intermediate' : 'Foundation')}
                  </span>
                  <span className="text-slate-400 dark:text-gray-500 font-normal">
                    ({realReadiness}% Readiness)
                  </span>
                </>
              ) : baselineLevel ? (
                <Link to="/baseline-assessment/report" className="font-medium text-slate-800 dark:text-slate-200 hover:underline">
                  {baselineLevel} <span className="font-normal text-slate-500 dark:text-gray-400">from your starting check</span>
                </Link>
              ) : (
                <Link
                  to="/baseline-assessment"
                  className="text-slate-700 dark:text-slate-300 hover:text-[#6ca855] dark:hover:text-[#c8e558] hover:underline inline-flex items-center gap-1"
                >
                  <span>Not checked yet</span>
                  <span className="text-[12px] text-[#6ca855] dark:text-[#c8e558] font-semibold">(Take the starting check &rarr;)</span>
                </Link>
              )}
            </div>

            {stats?.gamification?.studyStreakDays && stats.gamification.studyStreakDays > 0 ? (
              <>
                <span className="text-slate-300 dark:text-gray-700 hidden md:inline">•</span>
                <span data-guide="streak" className="inline-flex items-center gap-1 text-slate-700 dark:text-gray-300 font-medium">
                  🔥 {stats.gamification.studyStreakDays}-day streak
                </span>
              </>
            ) : null}
          </motion.div>
        </div>
      </motion.div>

        {/* 2. Onboarding Checklist (Hides when 5/5 done) */}
        <OnboardingChecklist onStepHint={companion.onStepHint} />

        {/* 3. Global AI Omnibar (Prompt & Command Input) */}
        <motion.div 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05, duration: 0.3 }}
          className="relative z-30"
        >
          <div data-guide="ask" className={cn(
            "w-full rounded-2xl pl-4 pr-2 py-2 flex items-center gap-3 border transition-all duration-200 shadow-2xs",
            isDarkMode 
              ? "bg-[#161619] border-white/[0.08] focus-within:border-[#c8e558]/40 focus-within:ring-2 focus-within:ring-[#c8e558]/10" 
              : "bg-white border-slate-200/90 focus-within:border-[#6ca855]/50 focus-within:ring-2 focus-within:ring-[#6ca855]/10"
          )}>
            <Sparkles className="w-4 h-4 text-[#6ca855] dark:text-[#c8e558] shrink-0" />
            
            <input 
              type="text" 
              value={prompt}
              onChange={(e) => {
                if (!prompt && e.target.value) companion.reply(['Thinking'], 'Ooh, a question! Press Enter and we’ll solve it.', 'happy');
                setPrompt(e.target.value);
              }}
              onFocus={() => {
                const now = Date.now();
                if (now - lastThinkRef.current > 6000) {
                  lastThinkRef.current = now;
                  mascotRef.current?.playThinking();
                }
              }}
              onKeyDown={handleGlobalChatKeyDown}
              placeholder="Ask Sadhya AI: Solve homework, generate notes, explain concepts, build practice tests..." 
              className={cn(
                "flex-1 bg-transparent border-none outline-none text-[13.5px] font-normal h-9 px-1 min-w-0 tracking-tight",
                isDarkMode ? "text-white placeholder:text-gray-500" : "text-slate-900 placeholder:text-slate-400"
              )}
            />

            <div className="flex items-center gap-2 shrink-0 relative">
              {/* Model Selector Pill */}
              <div className="relative" data-guide="model">
                <button 
                  type="button"
                  onClick={() => setIsModelSelectorOpen(!isModelSelectorOpen)}
                  className={cn(
                    "flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12px] font-medium border transition-colors cursor-pointer",
                    isDarkMode 
                      ? "bg-white/[0.04] hover:bg-white/[0.08] border-white/10 text-slate-200" 
                      : "bg-slate-50 hover:bg-slate-100 border-slate-200/80 text-slate-700"
                  )}
                >
                  <selectedModel.icon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{selectedModel.name}</span>
                </button>

                {/* Model Selector Dropdown */}
                <AnimatePresence>
                  {isModelSelectorOpen && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setIsModelSelectorOpen(false)} />
                      <motion.div 
                        initial={{ opacity: 0, y: 8, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 8, scale: 0.96 }}
                        transition={{ duration: 0.15 }}
                        className={cn(
                          "absolute top-full right-0 mt-2 z-50 w-64 rounded-2xl border shadow-xl overflow-hidden py-1.5 backdrop-blur-xl",
                          isDarkMode 
                            ? "bg-[#1f1f24] border-white/10 shadow-black/60" 
                            : "bg-white border-slate-200/90 shadow-slate-200/50"
                        )}
                      >
                        <div className="px-3 py-1">
                          <h4 className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1">
                            Select AI Engine
                          </h4>
                          <div className="space-y-0.5">
                            {MODELS.map((model) => (
                              <button 
                                key={model.id}
                                onClick={() => {
                                  setSelectedModel(model);
                                  setIsModelSelectorOpen(false);
                                  companion.reply(['Nod_Yes'], `${model.name}? Good choice!`, 'happy');
                                }}
                                className={cn(
                                  "w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer text-[12px]",
                                  selectedModel.id === model.id 
                                    ? (isDarkMode ? "bg-white/10 text-[#c8e558] font-semibold" : "bg-slate-100 text-slate-900 font-semibold")
                                    : "hover:bg-slate-50 dark:hover:bg-white/5 text-slate-700 dark:text-slate-300"
                                )}
                              >
                                <div className="flex items-center gap-2">
                                  <model.icon className="w-3.5 h-3.5" />
                                  <span>{model.name}</span>
                                </div>
                                <span className="text-[10px] opacity-60">{model.badge}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      </motion.div>
                    </>
                  )}
                </AnimatePresence>
              </div>

              {/* Submit CTA */}
              <button 
                onClick={handleGlobalChatSubmit} 
                className={cn(
                  "w-9 h-9 rounded-xl flex items-center justify-center transition-all cursor-pointer shadow-xs active:scale-95",
                  isDarkMode 
                    ? "bg-[#c8e558] hover:bg-[#bcd94c] text-slate-900" 
                    : "bg-slate-900 hover:bg-slate-800 text-white"
                )}
                aria-label="Send prompt"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
            </div>
          </div>
        </motion.div>

        {/* 4. Quick Launch Cards (4 Grid) */}
        <QuickLaunchCards isDarkMode={isDarkMode} />

        {/* 5. Study Tools & Content Shortcuts */}
        <motion.div 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15, duration: 0.3 }}
          className="space-y-3.5"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-semibold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#6ca855] dark:text-[#c8e558]" />
              Study Tools &amp; Actions
            </h2>
          </div>

          <div className="flex flex-wrap gap-2">
            {SHORTCUTS.map((shortcut, idx) => (
              <button 
                key={idx} 
                data-guide={shortcut.path.startsWith('/chat?type=') ? shortcut.path.slice('/chat?type='.length) : shortcut.path}
                onClick={() => navigate(shortcut.path)}
                className={cn(
                  "flex items-center gap-2 px-3.5 py-2 rounded-xl border text-[12.5px] font-medium transition-all cursor-pointer shadow-2xs group",
                  isDarkMode 
                    ? "bg-[#161619] border-white/[0.08] text-slate-300 hover:bg-white/[0.05] hover:text-white hover:border-white/20" 
                    : "bg-white border-slate-200/90 text-slate-700 hover:bg-slate-50 hover:text-slate-900 hover:border-slate-300"
                )}
              >
                <shortcut.icon className="w-4 h-4 text-slate-400 dark:text-gray-500 group-hover:text-[#6ca855] dark:group-hover:text-[#c8e558] transition-colors" />
                <span>{shortcut.label}</span>
              </button>
            ))}
          </div>
        </motion.div>

        {/* 6. Activity & Learning Velocity Widget (Interactive Month Calendar) */}
        <motion.div 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.3 }}
        >
          <div data-guide="activity">
            <LearningVelocityWidget />
          </div>
        </motion.div>

        {/* 6b. Focus Areas — evidence-graded from MasteryEngine + quiz history, distinct from the
             heuristic recommendations below: nothing here appears without enough graded evidence. */}
        <div data-guide="focus" className="empty:hidden">
          <FocusAreasWidget />
        </div>

        {/* 7. AI-Recommended Tests (Dynamic & Adaptive to Student Course & Subjects) */}
        <motion.div 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25, duration: 0.3 }}
        >
          <div data-guide="drills">
            <AiRecommendedDrills />
          </div>
        </motion.div>

        {/* 8. Recent Achievements & Milestones (Live Telemetry & Activity Tracking) */}
        <motion.div 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3, duration: 0.3 }}
        >
          <div data-guide="achievements">
            <AchievementsMilestones />
          </div>
        </motion.div>

      </div>

      {/* 9. First-Time User Onboarding Celebration Modal */}
      <OnboardingCelebrationModal
        isOpen={showCelebration}
        userName={firstName}
        examName={profile?.targetExam || profile?.goal || undefined}
        onClose={handleCelebrationClose}
      />
    </div>
  );
}
