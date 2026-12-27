import { QuestionFigures, OptionFigure } from '../components/tests/QuestionFigure';
import { useState, useEffect, useRef, useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Clock, Info, CheckSquare, List, BookmarkPlus, Bookmark, ChevronRight, ChevronLeft, Target, Moon, Sun, Bot, X, Send, Loader2, Play } from "lucide-react";
import { motion } from "motion/react";
import { cn } from "../lib/utils";
import { useTheme } from "../lib/ThemeContext";
import { quizApi, StoredQuizQuestion } from "../lib/api/quiz";
import { API_BASE_URL } from "../lib/api/client";
import { useAuth } from "../lib/AuthContext";

export default function TestEngine() {
  const location = useLocation();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const { user, loading: authLoading } = useAuth();
  const isDarkMode = theme === 'dark';

  const searchParams = new URLSearchParams(location.search);
  const mockTestId = (location.state?.mockTestId as string | undefined) || searchParams.get('mockTestId') || undefined;
  const topicParam = (location.state?.topic as string | undefined) || searchParams.get('topic') || (searchParams.get('slug') ? `${searchParams.get('slug')?.replace(/-/g, ' ').toUpperCase()} Practice Exam` : undefined);
  const subjectParam = (location.state?.subject as string | undefined) || searchParams.get('subject') || undefined;
  const testMode = (location.state?.testMode as string | undefined) || undefined;
  const notebookId = (location.state?.notebookId as string | undefined) || searchParams.get('notebookId') || undefined;
  const notebookTitle = (location.state?.notebookTitle as string | undefined) || searchParams.get('notebookTitle') || undefined;
  const count = (location.state?.count as number | undefined) || (searchParams.get('count') ? parseInt(searchParams.get('count')!, 10) : 10);
  const mode = (location.state?.mode as string | undefined) || searchParams.get('mode') || 'exam';
  // Real syllabus identity + exam, and the weak-area-drill source-mix flag, when the launcher
  // (a weak-area recommendation card) has them — see useLaunchTest.ts.
  const syllabusNodeId = (location.state?.syllabusNodeId as string | undefined) || searchParams.get('syllabusNodeId') || undefined;
  const examId = (location.state?.examId as string | undefined) || searchParams.get('examId') || undefined;
  const isWeakAreaDrill = Boolean(location.state?.isWeakAreaDrill) || searchParams.get('isWeakAreaDrill') === 'true';
  const resumeAttemptId = location.state?.resumeAttemptId as string | undefined;
  const testTitle = topicParam || notebookTitle || 'AI Mock Practice Exam';
  const isStudyMode = mode === 'study';

  // ── Quiz generation state ─────────────────────────────────────────────────
  const [mockQuestions, setMockQuestions] = useState<StoredQuizQuestion[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const attemptIdRef = useRef<string | null>(null);
  // Every generate call persists a new in-progress attempt server-side, so a request must be
  // started at most once per navigation (+ explicit retry). Effect re-runs — StrictMode's double
  // mount, a user/auth object refresh — re-attach to the in-flight promise instead of firing a
  // second one. Without this, one visit could leave several orphaned attempts behind.
  const inflightRef = useRef<{ key: string; promise: Promise<{ attemptId: string; questions: Pick<StoredQuizQuestion, 'id' | 'text' | 'topic' | 'options' | 'figure'>[]; durationMinutes?: number }> } | null>(null);
  // Timer is anchored to the attempt, not the page: its end time is stored per attempt id so a
  // refresh resumes the same clock, and it only starts once the questions are actually shown.
  // Previously one global sessionStorage key held a single 30-minute end time shared by every
  // test, so a 60-minute paper got 30 minutes and a leftover end time bled into the next test.
  const endAtRef = useRef<number | null>(null);
  const durationSecRef = useRef(30 * 60);

  const retryGeneration = () => {
    setRetryKey((k) => k + 1);
  };

  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      setIsLoading(false);
      return;
    }

    let cancelled = false;

    const showQuestions = (attemptId: string, questions: Pick<StoredQuizQuestion, 'id' | 'text' | 'topic' | 'options' | 'figure'>[], durationMinutes?: number) => {
      attemptIdRef.current = attemptId;
      setActiveAttemptId(attemptId);
      try {
        const savedIdx = sessionStorage.getItem(`testEngine_currentQIndex::${attemptId}`);
        setCurrentQIndex(savedIdx ? parseInt(savedIdx, 10) : 0);
        const savedAns = sessionStorage.getItem(`testEngine_answers::${attemptId}`);
        setAnswers(savedAns ? JSON.parse(savedAns) : {});
        const savedMarked = sessionStorage.getItem(`testEngine_marked::${attemptId}`);
        setMarkedForReview(savedMarked ? new Set(JSON.parse(savedMarked)) : new Set());
        const savedBookmarked = sessionStorage.getItem(`testEngine_bookmarked::${attemptId}`);
        setBookmarked(savedBookmarked ? new Set(JSON.parse(savedBookmarked)) : new Set());
      } catch {
        setCurrentQIndex(0);
        setAnswers({});
        setMarkedForReview(new Set());
        setBookmarked(new Set());
      }
      const durationSec = Math.max(1, Math.round((durationMinutes || 30) * 60));
      const timerKey = `testEngine_endAt::${attemptId}`;
      const saved = Number(sessionStorage.getItem(timerKey));
      const endAt = saved > 0 ? saved : Date.now() + durationSec * 1000;
      sessionStorage.setItem(timerKey, String(endAt));
      durationSecRef.current = durationSec;
      endAtRef.current = endAt;
      setTimeLeft(Math.max(0, Math.round((endAt - Date.now()) / 1000)));
      // Answer keys are masked server-side for in-progress attempts; fill dummies so the
      // full question type renders.
      setMockQuestions(questions.map((q) => ({ ...q, correctAnswerIndex: -1, explanation: '' })));
      setIsLoading(false);
    };

    // ── Resume: reload the exact persisted attempt rather than generating a new one ──
    if (resumeAttemptId) {
      // Already showing this attempt (we just generated it and pinned its id into history).
      if (attemptIdRef.current === resumeAttemptId) return;
      setIsLoading(true);
      setGenerateError(null);
      quizApi.getAttempt(resumeAttemptId)
        .then((attempt) => {
          if (cancelled) return;
          if (attempt.status === 'completed') {
            navigate('/report', { replace: true, state: { attemptId: attempt.id } });
            return;
          }
          showQuestions(attempt.id, attempt.questions, attempt.durationMinutes);
        })
        .catch((err) => {
          if (cancelled) return;
          console.error('[TestEngine] resume failed:', err);
          setGenerateError(err?.response?.data?.error || err?.message || 'Could not load this test. Please try again.');
          setIsLoading(false);
        });
      return () => { cancelled = true; };
    }

    const key = `${location.key}:${retryKey}`;
    if (!inflightRef.current || inflightRef.current.key !== key) {
      setIsLoading(true);
      setGenerateError(null);
      const promise = mockTestId
        // ── Branch A: a stored mock test (e.g. the SSC free mocks). Starts an attempt from the
        // test's own stored questions — never regenerates them from its title. ──
        ? quizApi.startMockTest(mockTestId, { mode: mode as any })
        // ── Branch B: AI-generated quiz (default path) ──
        : quizApi.generate({
            // No hardcoded fallback topic: the backend's weak-areas default only triggers when
            // topic is genuinely absent.
            topic: topicParam,
            subject: subjectParam,
            testMode: testMode as any,
            notebookId,
            notebookTitle,
            count,
            mode: mode as any,
            syllabusNodeId,
            examId,
            isWeakAreaDrill,
          });
      inflightRef.current = { key, promise };
    }

    inflightRef.current.promise
      .then((result) => {
        if (cancelled) return;
        showQuestions(result.attemptId, result.questions, result.durationMinutes);
        // Pin the new attempt into this history entry so a refresh or back/forward resumes it
        // instead of generating yet another attempt.
        navigate(`${location.pathname}${location.search}`, {
          replace: true,
          state: { ...(location.state || {}), resumeAttemptId: result.attemptId },
        });
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('[TestEngine] quiz generation failed:', err);
        setGenerateError(
          err?.response?.data?.error || err?.message || 'Failed to generate quiz questions. Please try again.'
        );
        setIsLoading(false);
      });

    return () => { cancelled = true; };
  }, [user, authLoading, retryKey, resumeAttemptId, mockTestId, topicParam, notebookId, notebookTitle, count, mode]);



  const [currentQIndex, setCurrentQIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [markedForReview, setMarkedForReview] = useState<Set<string>>(() => new Set());
  const [bookmarked, setBookmarked] = useState<Set<string>>(() => new Set());
  const [activeAttemptId, setActiveAttemptId] = useState<string | null>(null);
  // Set from the attempt's duration once its questions load (see showQuestions).
  const [timeLeft, setTimeLeft] = useState(30 * 60);
  const [isPaletteOpen, setIsPaletteOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : false
  );
  const [markingScheme, setMarkingScheme] = useState<{ positive: number; negative: number }>(() => {
    const hint = `${topicParam || ''} ${mockTestId || ''}`.toLowerCase();
    if (/\b(neet|jee|cuet)\b/.test(hint)) return { positive: 4, negative: 1 };
    if (/\bssc\b/.test(hint)) return { positive: 2, negative: 0.5 };
    return { positive: 1, negative: 0.25 };
  });
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [isAiHelperOpen, setIsAiHelperOpen] = useState(false);
  const [showWarning, setShowWarning] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const studentName = user?.displayName || user?.email?.split('@')[0] || 'Scholar';

  // Derive remaining time from the attempt's end timestamp rather than decrementing, so a
  // throttled background tab can't drift. Idle until a test is loaded.
  useEffect(() => {
    const timer = setInterval(() => {
      if (endAtRef.current == null) return;
      setTimeLeft(Math.max(0, Math.round((endAtRef.current - Date.now()) / 1000)));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const warnedRef = useRef(false);
  useEffect(() => {
    if (endAtRef.current != null && timeLeft <= 5 * 60 && timeLeft > 0 && !warnedRef.current) {
      warnedRef.current = true;
      setShowWarning(true);
      setTimeout(() => setShowWarning(false), 5000);
    }
  }, [timeLeft]);

  useEffect(() => {
    if (!activeAttemptId) return;
    sessionStorage.setItem(`testEngine_currentQIndex::${activeAttemptId}`, currentQIndex.toString());
  }, [activeAttemptId, currentQIndex]);

  useEffect(() => {
    if (!activeAttemptId) return;
    sessionStorage.setItem(`testEngine_answers::${activeAttemptId}`, JSON.stringify(answers));
  }, [activeAttemptId, answers]);

  useEffect(() => {
    if (!activeAttemptId) return;
    sessionStorage.setItem(`testEngine_marked::${activeAttemptId}`, JSON.stringify(Array.from(markedForReview)));
  }, [activeAttemptId, markedForReview]);

  useEffect(() => {
    if (!activeAttemptId) return;
    sessionStorage.setItem(`testEngine_bookmarked::${activeAttemptId}`, JSON.stringify(Array.from(bookmarked)));
  }, [activeAttemptId, bookmarked]);

  const handleSubmit = useCallback(async () => {
    setIsSubmitting(true);
    const idToClear = attemptIdRef.current || activeAttemptId;
    if (idToClear) {
      sessionStorage.removeItem(`testEngine_currentQIndex::${idToClear}`);
      sessionStorage.removeItem(`testEngine_answers::${idToClear}`);
      sessionStorage.removeItem(`testEngine_marked::${idToClear}`);
      sessionStorage.removeItem(`testEngine_bookmarked::${idToClear}`);
      sessionStorage.removeItem(`testEngine_endAt::${idToClear}`);
    }

    const timeSpentSeconds = Math.max(1, durationSecRef.current - timeLeft);

    try {
      const attemptId = attemptIdRef.current;
      if (attemptId) {
        // Server-side scoring — returns the full attempt with correctAnswerIndex + explanation.
        const result = await quizApi.submitAttempt(attemptId, { answers, timeSpentSeconds });
        navigate("/report", {
          state: {
            attemptId,
            score: result.correctCount ?? 0,
            total: result.totalQuestions,
            answers,
            timeSpentSeconds,
            questions: result.questions, // full question objects with answers revealed
            topicBreakdown: result.topicBreakdown,
            accuracy: result.accuracy,
            feedback: result.feedback,
          }
        });
        return;
      }
    } catch (err) {
      console.warn("Quiz submission failed, falling back to client scoring:", err);
    }

    // Client-side fallback (no attemptId or server error)
    let score = 0;
    mockQuestions.forEach(q => {
      if (answers[q.id] === q.correctAnswerIndex) score++;
    });
    navigate("/report", {
      state: { score, total: mockQuestions.length, answers, timeSpentSeconds, questions: mockQuestions }
    });
  }, [timeLeft, answers, mockQuestions, navigate]);

  const autoSubmittedRef = useRef(false);
  useEffect(() => {
    // Only a loaded test can time out; guard against double-submitting on re-render.
    if (timeLeft === 0 && endAtRef.current != null && !autoSubmittedRef.current) {
      autoSubmittedRef.current = true;
      handleSubmit();
    }
  }, [timeLeft, handleSubmit]);

  // Prevent accidental exits
  useEffect(() => {
    const blockExit = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', blockExit);
    return () => window.removeEventListener('beforeunload', blockExit);
  }, []);

  if (!user && !authLoading) {
    return (
      <div className="w-full h-screen flex flex-col items-center justify-center bg-[#fafbfc] dark:bg-[#0b0b0c] text-slate-500 font-sans p-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-indigo-500/10 dark:bg-indigo-400/10 flex items-center justify-center mb-5 border border-indigo-500/20 text-indigo-600 dark:text-indigo-400 shadow-2xs">
          <Target className="w-8 h-8" />
        </div>
        <h2 className="text-[22px] font-semibold text-slate-900 dark:text-white mb-2">
          Start Your Practice Assessment
        </h2>
        <p className="text-[14.5px] max-w-md mb-6 text-slate-600 dark:text-gray-300">
          Sign in or create a free Sadhya account to take the <span className="font-semibold text-slate-900 dark:text-white">{testTitle}</span> with AI diagnostic scoring, detailed step explanations, and performance tracking.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={() => navigate('/signup', { state: { from: location, intent: testTitle } })}
            className="px-6 py-2.5 bg-[#c8e558] hover:bg-[#bcd94c] text-slate-900 rounded-xl text-[14px] font-semibold transition-all shadow-xs cursor-pointer active:scale-98"
          >
            Create Free Account
          </button>
          <button
            onClick={() => navigate('/signin', { state: { from: location, intent: testTitle } })}
            className="px-6 py-2.5 border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 text-slate-800 dark:text-gray-200 rounded-xl text-[14px] font-medium transition-all cursor-pointer"
          >
            Sign In
          </button>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="w-full h-screen flex flex-col items-center justify-center bg-[#fafbfc] dark:bg-[#0b0b0c] font-sans p-6 text-center">
        <Loader2 className="w-9 h-9 animate-spin text-[#8ba32b] dark:text-[#c8e558] mb-4" />
        <h3 className="text-[17px] font-semibold text-slate-900 dark:text-white mb-1">Generating Calibrated Assessment</h3>
        <p className="text-[14px] text-slate-500 dark:text-gray-400 font-medium max-w-sm">
          Gemini AI is formulating exam-aligned questions for <span className="text-slate-800 dark:text-gray-200">{testTitle}</span>...
        </p>
      </div>
    );
  }

  if (generateError) {
    return (
      <div className="w-full h-screen flex flex-col items-center justify-center bg-[#fafbfc] dark:bg-[#0b0b0c] text-slate-500 font-sans p-6 text-center">
        <div className="w-14 h-14 rounded-2xl bg-rose-500/10 flex items-center justify-center mb-4 border border-rose-500/20 text-rose-500">
          <Info className="w-7 h-7" />
        </div>
        <h2 className="text-[19px] font-semibold text-slate-900 dark:text-white mb-1.5">Couldn't Generate Practice Questions</h2>
        <p className="text-[14px] max-w-sm mb-6 text-slate-600 dark:text-gray-400">{generateError}</p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={retryGeneration}
            className="px-5 py-2.5 bg-[#c8e558] hover:bg-[#bcd94c] text-slate-900 rounded-xl text-[13.5px] font-semibold transition-all shadow-xs cursor-pointer active:scale-98"
          >
            Retry Generation
          </button>
          <button
            onClick={() => navigate('/tests')}
            className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 dark:bg-white/5 dark:hover:bg-white/10 dark:text-gray-200 rounded-xl text-[13.5px] font-semibold transition-all cursor-pointer"
          >
            Go to Test Center
          </button>
        </div>
      </div>
    );
  }

  if (!mockQuestions || mockQuestions.length === 0) {
    return (
      <div className="w-full h-screen flex flex-col items-center justify-center bg-[#fafbfc] dark:bg-[#0b0b0c] text-slate-500 font-sans p-6 text-center">
        <h2 className="text-[18px] font-semibold text-slate-900 dark:text-white mb-1.5">No Active Practice Test</h2>
        <p className="text-[13.5px] max-w-sm mb-4">Please return to the Test Center to start or generate a mock test.</p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={retryGeneration}
            className="px-5 py-2.5 bg-[#c8e558] hover:bg-[#bcd94c] text-slate-900 rounded-xl text-[13px] font-semibold transition-all shadow-xs"
          >
            Generate Test Now
          </button>
          <button
            onClick={() => navigate('/tests')}
            className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-[13px] font-semibold transition-all shadow-xs"
          >
            Go to Test Center
          </button>
        </div>
      </div>
    );
  }


  const currentQ = mockQuestions[currentQIndex] || mockQuestions[0];

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const handleOptionSelect = (optionIndex: number) => {
    setAnswers(prev => ({ ...prev, [currentQ.id]: optionIndex }));
  };

  const handleNext = () => {
    if (currentQIndex < mockQuestions.length - 1) {
      setCurrentQIndex(currentQIndex + 1);
    }
  };

  const handlePrev = () => {
    if (currentQIndex > 0) {
      setCurrentQIndex(currentQIndex - 1);
    }
  };

  const toggleReview = () => {
    setMarkedForReview(prev => {
      const newMap = new Set(prev);
      if (newMap.has(currentQ.id)) newMap.delete(currentQ.id);
      else newMap.add(currentQ.id);
      return newMap;
    });
  };

  const toggleBookmark = () => {
    setBookmarked(prev => {
      const newMap = new Set(prev);
      if (newMap.has(currentQ.id)) newMap.delete(currentQ.id);
      else newMap.add(currentQ.id);
      return newMap;
    });
  };

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className={cn("fixed inset-0 z-50 flex flex-col font-sans transition-colors duration-300", isDarkMode ? "bg-[#0b0b0c] text-slate-100" : "bg-[#fafbfc] text-slate-900")}
    >
      {/* 5-minute Warning Toast */}
      {showWarning && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[100] animate-in fade-in slide-in-from-top-4 duration-300">
          <div className="bg-rose-600 text-white px-5 py-2.5 rounded-xl shadow-lg text-[13px] font-semibold flex items-center gap-2.5">
            <Clock className="w-4 h-4" />
            Warning: Only 5 minutes remaining in this test!
          </div>
        </div>
      )}

      {/* Header - Modern Minimal CBT Style */}
      <header className={cn(
        "h-16 border-b flex items-center justify-between px-4 sm:px-6 shrink-0 relative transition-colors duration-300",
        isDarkMode ? "bg-[#111113] border-white/10" : "bg-white border-slate-200/80"
      )}>
        {/* Progress Bar Top */}
        <div className="absolute bottom-0 left-0 h-0.5 bg-slate-100 dark:bg-white/5 w-full overflow-hidden z-10">
          <div 
            className="h-full bg-[#c8e558] transition-all duration-300 ease-out" 
            style={{ width: `${(Object.keys(answers).length / mockQuestions.length) * 100}%` }}
          />
        </div>

        <div className="flex items-center gap-3 min-w-0">
          <button 
            className="md:hidden p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-white/5"
            onClick={() => setIsPaletteOpen(!isPaletteOpen)}
            aria-label="Toggle Question Palette"
          >
            <List className="w-4.5 h-4.5" />
          </button>
          
          <div className="w-8 h-8 rounded-lg bg-slate-900 dark:bg-white flex items-center justify-center text-[#c8e558] dark:text-slate-900 shrink-0 shadow-2xs">
            <Target className="w-4 h-4" />
          </div>

          <div className="min-w-0">
            <div className="font-semibold text-[14.5px] text-slate-900 dark:text-white truncate">
              {testTitle}
            </div>
            <div className="text-[11.5px] text-slate-400 dark:text-slate-500 font-medium truncate">
              Candidate: {studentName} • {isStudyMode ? 'Interactive Study' : 'Timed Assessment'}
            </div>
          </div>
        </div>
        
        <div className="flex items-center gap-3">
          {/* Timer Capsule */}
          <div className={cn(
            "flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-mono text-[13px] font-semibold border",
            timeLeft < 300 
              ? "bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-400" 
              : "bg-slate-100 dark:bg-white/[0.04] border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200"
          )}>
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            <span>{formatTime(timeLeft)}</span>
          </div>

          <button 
            onClick={toggleTheme}
            className="p-2 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
            title="Toggle theme"
          >
            {isDarkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button 
            onClick={() => setShowSubmitModal(true)}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white dark:bg-[#c8e558] dark:hover:bg-[#bcd94c] dark:text-slate-900 rounded-xl text-[12.5px] font-semibold transition-all shadow-xs active:scale-98 cursor-pointer"
          >
            Submit Test
          </button>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Main Question Area */}
        <div className={cn(
          "flex-1 flex flex-col overflow-y-auto m-4 sm:m-6 rounded-2xl border shadow-xs relative transition-colors duration-300",
          isDarkMode ? "bg-[#111113] border-white/10" : "bg-white border-slate-200/90"
        )}>
          
          {/* Question Sub-header */}
          <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-white/5 flex justify-between items-center bg-slate-50/50 dark:bg-white/[0.02] rounded-t-2xl">
            <div className="flex items-center gap-3">
              <span className="text-[13.5px] font-semibold text-slate-900 dark:text-white">
                Question {currentQIndex + 1} of {mockQuestions.length}
              </span>
              <button 
                onClick={toggleBookmark}
                className={cn(
                  "flex items-center justify-center p-1.5 rounded-lg border transition-all cursor-pointer shadow-2xs",
                  bookmarked.has(currentQ.id)
                    ? "bg-amber-500/10 border-amber-500/30 text-amber-500"
                    : "bg-white dark:bg-white/5 border-slate-200/80 dark:border-white/10 text-slate-400 hover:text-slate-600"
                )}
                title="Bookmark question"
              >
                <Bookmark className={cn("w-3.5 h-3.5", bookmarked.has(currentQ.id) && "fill-current")} />
              </button>
            </div>
            <div className="flex items-center gap-3 text-[12px] font-medium text-slate-500 dark:text-slate-400">
              <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1">+{markingScheme.positive} Mark{markingScheme.positive === 1 ? '' : 's'}</span>
              <span>-{markingScheme.negative} Mark{markingScheme.negative === 1 ? '' : 's'}</span>
            </div>
          </div>
          
          {/* Question Stem & Options */}
          <div className="p-6 sm:p-8 flex-1 overflow-y-auto">
            <div className="max-w-3xl mx-auto">
              <h2 className="text-[16px] sm:text-[17px] font-medium leading-relaxed text-slate-900 dark:text-slate-100 mb-6">
                {currentQ.text}
              </h2>
              <QuestionFigures figure={currentQ.figure} />
              
              <div className="space-y-3">
                {currentQ.options.map((opt, i) => {
                  const isSelected = answers[currentQ.id] === i;
                  return (
                    <button
                      key={i}
                      onClick={() => handleOptionSelect(i)}
                      className={cn(
                        "w-full text-left p-3.5 sm:p-4 rounded-xl border text-[14px] transition-all flex items-start gap-3.5 cursor-pointer",
                        isSelected 
                          ? "border-[#8ba32b] dark:border-[#c8e558] bg-[#c8e558]/10 text-slate-900 dark:text-white font-medium shadow-2xs"
                          : "border-slate-200/80 dark:border-white/10 bg-white dark:bg-white/[0.02] text-slate-700 dark:text-slate-300 hover:bg-slate-50/80 dark:hover:bg-white/[0.04]"
                      )}
                    >
                      <div className={cn(
                        "w-5 h-5 rounded-full border flex-shrink-0 flex items-center justify-center mt-0.5 text-[11px] font-bold transition-colors",
                        isSelected 
                          ? "border-slate-900 bg-slate-900 text-white dark:border-[#c8e558] dark:bg-[#c8e558] dark:text-slate-900" 
                          : "border-slate-300 dark:border-white/20 text-slate-500"
                      )}>
                        {String.fromCharCode(65 + i)}
                      </div>
                      <span className="leading-relaxed inline-flex items-center gap-3">{opt}<OptionFigure figure={currentQ.figure} index={i} /></span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Action Bar Bottom */}
          <div className="p-4 border-t border-slate-100 dark:border-white/5 flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-50/50 dark:bg-white/[0.02] rounded-b-2xl">
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button 
                onClick={toggleReview}
                className={cn(
                  "px-3 py-2 rounded-xl text-[12.5px] font-semibold border transition-all cursor-pointer shadow-2xs",
                  markedForReview.has(currentQ.id) 
                    ? "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/30" 
                    : "bg-white dark:bg-white/5 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-white/10 hover:bg-slate-50"
                )}
              >
                <BookmarkPlus className="w-3.5 h-3.5 inline mr-1" />
                {markedForReview.has(currentQ.id) ? 'Marked for Review' : 'Mark for Review'}
              </button>
              
              {answers[currentQ.id] !== undefined && (
                <button 
                  onClick={() => {
                    setAnswers(prev => {
                      const newAns = { ...prev };
                      delete newAns[currentQ.id];
                      return newAns;
                    });
                  }}
                  className="px-3 py-2 rounded-xl text-[12px] font-medium text-slate-500 hover:text-slate-800 dark:hover:text-white transition-colors"
                >
                  Clear Selection
                </button>
              )}
            </div>
            
            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              <button 
                onClick={handlePrev}
                disabled={currentQIndex === 0}
                className="px-4 py-2 rounded-xl text-[12.5px] font-semibold border border-slate-200/80 dark:border-white/10 bg-white dark:bg-white/5 text-slate-700 dark:text-slate-300 hover:bg-slate-50 disabled:opacity-40 cursor-pointer shadow-2xs transition-all"
              >
                <ChevronLeft className="w-3.5 h-3.5 inline mr-1" /> Previous
              </button>
              
              <button 
                onClick={currentQIndex === mockQuestions.length - 1 ? () => setShowSubmitModal(true) : handleNext}
                className="px-5 py-2 rounded-xl text-[12.5px] font-semibold bg-slate-900 hover:bg-slate-800 text-white dark:bg-[#c8e558] dark:hover:bg-[#bcd94c] dark:text-slate-900 transition-all shadow-xs cursor-pointer active:scale-98"
              >
                {currentQIndex === mockQuestions.length - 1 ? 'Review & Submit' : 'Next Question'}
                {currentQIndex !== mockQuestions.length - 1 && <ChevronRight className="w-3.5 h-3.5 inline ml-1" />}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile backdrop when question palette drawer is open */}
        {isPaletteOpen && (
          <div
            onClick={() => setIsPaletteOpen(false)}
            aria-hidden="true"
            className="fixed inset-0 top-16 z-30 bg-black/40 md:hidden"
          />
        )}

        {/* Right Question Palette Drawer */}
        <div className={cn(
          "transition-all duration-300 shrink-0 z-40 bg-white dark:bg-[#111113] fixed md:relative right-0 bottom-0 top-16 md:top-auto h-[calc(100vh-4rem)] md:h-auto border-l border-slate-200/80 dark:border-white/10 shadow-xl md:shadow-none flex flex-col",
          isPaletteOpen ? "w-[300px] translate-x-0" : "w-[300px] md:w-0 translate-x-full md:translate-x-0 overflow-hidden"
        )}>
          {/* Palette Status Overview */}
          <div className="p-5 border-b border-slate-100 dark:border-white/5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[13px] font-semibold text-slate-900 dark:text-white">Question Palette</span>
              <button onClick={() => setIsPaletteOpen(false)} className="md:hidden text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            
            <div className="grid grid-cols-2 gap-2 text-[11px] font-medium text-slate-600 dark:text-slate-400">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#c8e558]" />
                <span>Answered ({Object.keys(answers).length})</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-purple-500" />
                <span>Marked ({markedForReview.size})</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                <span>Bookmarked ({bookmarked.size})</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-white/20" />
                <span>Unattempted ({mockQuestions.length - Object.keys(answers).length})</span>
              </div>
            </div>
          </div>

          {/* Palette Grid Buttons */}
          <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
            <div className="grid grid-cols-5 gap-2">
              {mockQuestions.map((_, i) => {
                const qId = mockQuestions[i].id;
                const isAnswered = answers[qId] !== undefined;
                const isMarked = markedForReview.has(qId);
                const isBookmarked = bookmarked.has(qId);
                const isActive = currentQIndex === i;
                
                let bgClasses = isDarkMode ? "bg-white/[0.04] text-slate-400 border border-white/10" : "bg-slate-50 text-slate-600 border border-slate-200/80";
                if (isAnswered && !isMarked) bgClasses = isDarkMode ? "bg-[#c8e558]/20 border-[#c8e558]/50 text-[#c8e558] font-bold" : "bg-emerald-50 border-emerald-300 text-emerald-700 font-bold";
                if (isMarked) bgClasses = isDarkMode ? "bg-purple-500/20 border-purple-500/50 text-purple-400 font-bold" : "bg-purple-50 border-purple-300 text-purple-700 font-bold";
                
                return (
                  <button
                    key={i}
                    onClick={() => setCurrentQIndex(i)}
                    className={cn(
                      "w-full aspect-square rounded-xl flex items-center justify-center text-[12px] font-semibold transition-all cursor-pointer relative shadow-2xs",
                      bgClasses,
                      isActive && "ring-2 ring-slate-900 dark:ring-[#c8e558] ring-offset-2 ring-offset-white dark:ring-offset-[#111113]"
                    )}
                  >
                    {isBookmarked && (
                      <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-amber-400" />
                    )}
                    {i + 1}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Submit Confirmation Modal */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#141416] border border-slate-200/90 dark:border-white/10 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="p-6 border-b border-slate-100 dark:border-white/5">
              <h3 className="text-[17px] font-semibold text-slate-900 dark:text-white">Submit Practice Assessment</h3>
              <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-1">Review your question attempt breakdown before final scoring.</p>
            </div>
            
            <div className="p-6 space-y-3">
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10">
                <span className="text-[13px] font-medium text-slate-700 dark:text-slate-300">Total Questions</span>
                <span className="text-[14px] font-bold text-slate-900 dark:text-white">{mockQuestions.length}</span>
              </div>
              
              <div className="flex items-center justify-between p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                <span className="text-[13px] font-medium">Answered Questions</span>
                <span className="text-[14px] font-bold">{Object.keys(answers).length}</span>
              </div>
              
              <div className="flex items-center justify-between p-3 rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-700 dark:text-purple-300">
                <span className="text-[13px] font-medium">Marked for Review</span>
                <span className="text-[14px] font-bold">{markedForReview.size}</span>
              </div>
              
              <div className="flex items-center justify-between p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-300">
                <span className="text-[13px] font-medium">Unattempted</span>
                <span className="text-[14px] font-bold">{mockQuestions.length - Object.keys(answers).length}</span>
              </div>
            </div>
            
            <div className="p-5 border-t border-slate-100 dark:border-white/5 flex items-center gap-3 bg-slate-50/50 dark:bg-white/[0.02]">
              <button 
                onClick={() => setShowSubmitModal(false)}
                className="flex-1 py-2.5 border border-slate-200/90 dark:border-white/10 rounded-xl text-[13px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 transition-all cursor-pointer shadow-2xs"
              >
                Back to Test
              </button>
              <button 
                onClick={handleSubmit}
                disabled={isSubmitting}
                className="flex-1 py-2.5 bg-slate-900 hover:bg-slate-800 text-white dark:bg-[#c8e558] dark:hover:bg-[#bcd94c] dark:text-slate-900 rounded-xl text-[13px] font-semibold transition-all shadow-xs cursor-pointer active:scale-98"
              >
                {isSubmitting ? "Scoring..." : "Confirm & Submit"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Ask AI Button (Study Mode Only) */}
      {!isAiHelperOpen && isStudyMode && (
        <button
          onClick={() => setIsAiHelperOpen(true)}
          className="fixed bottom-6 right-6 z-40 bg-slate-900 text-[#c8e558] dark:bg-white dark:text-slate-900 rounded-full p-3.5 shadow-xl flex items-center justify-center cursor-pointer transition-transform hover:scale-105"
          title="Ask AI for Conceptual Help"
        >
          <Bot className="w-5 h-5" />
        </button>
      )}

      {/* Ask AI Contextual Modal */}
      {isAiHelperOpen && isStudyMode && (
        <div className="fixed bottom-6 right-6 w-80 md:w-[350px] border border-slate-200/90 dark:border-white/10 rounded-2xl shadow-2xl z-[100] overflow-hidden flex flex-col bg-white dark:bg-[#141416]">
          <div className="p-3.5 bg-slate-900 text-white flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bot className="w-4 h-4 text-[#c8e558]" />
              <span className="font-semibold text-[13px]">AI Concept Assistant</span>
            </div>
            <button onClick={() => setIsAiHelperOpen(false)} className="text-white/70 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 h-[220px] overflow-y-auto space-y-3 text-[13px] bg-slate-50/50 dark:bg-white/[0.02]">
            <div className="p-3 rounded-xl bg-white dark:bg-[#1e1e20] border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200">
              Need assistance with Question {currentQIndex + 1}? I can give you a guiding hint without spoiling the correct answer.
            </div>
          </div>

          <div className="p-3 border-t border-slate-100 dark:border-white/5 bg-white dark:bg-[#141416]">
            <form className="relative flex items-center" onSubmit={(e) => e.preventDefault()}>
              <input 
                type="text" 
                placeholder="Ask for a concept hint..." 
                className="w-full rounded-xl pl-3.5 pr-10 py-2 text-[13px] outline-none border border-slate-200/80 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-slate-900 dark:text-white"
              />
              <button type="submit" className="absolute right-2 w-7 h-7 rounded-lg bg-slate-900 text-white dark:bg-[#c8e558] dark:text-slate-900 flex items-center justify-center">
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>
      )}
    </motion.div>
  );
}
