import { GeminiProvider } from './ai/gemini.provider';
import { GroqProvider } from './ai/groq.provider';
import { RetrievalService } from './rag/retrieval.service';
import { cacheService } from './cache.service';
import { ChatMessage } from '../types';
import { Telemetry } from '../lib/telemetry';
import { SADHYA_MASTER_KNOWLEDGE } from './knowledge/sadhyaKnowledge';

export interface HelpQueryRequest {
  sessionId: string;
  query: string;
  history?: ChatMessage[];
}

export interface IntentClassification {
  intent: string;
  confidence: number;
  requiresAuth: boolean;
  requiresKnowledge: boolean;
}

export interface FeatureCardItem {
  title: string;
  description: string;
  badge?: string;
  icon?: string;
  actionUrl?: string;
  actionLabel?: string;
}

export interface DeepLinkItem {
  label: string;
  url: string;
  icon?: string;
}

export interface StructuredResponse {
  type: 'text' | 'feature_list' | 'feature_cards' | 'cta' | 'error';
  text?: string;
  keyHighlight?: string;
  features?: string[];
  cards?: { title: string; description: string; icon?: string }[];
  featureCards?: FeatureCardItem[];
  actionChips?: string[];
  deepLinks?: DeepLinkItem[];
  cta?: { label: string; url: string; type: 'primary' | 'secondary' };
  policyLinks?: { title: string; url: string; description?: string }[];
  relatedQuestions?: string[];
}

export interface HelpResponse {
  response: StructuredResponse;
  metadata: {
    intent: string;
    confidence: number;
    sources?: string[];
  };
}

const AUTH_REQUIRED_INTENTS = [
  'PERSONAL_TEST_SCORES',
  'COURSES',
  'ENROLLMENTS',
  'PAYMENTS',
  'SUBSCRIPTIONS',
  'PERSONAL_PERFORMANCE',
  'PRIVATE_MESSAGES',
  'AUTH_REQUIRED'
];

export class HelpService {
  private geminiProvider: GeminiProvider;
  private groqProvider: GroqProvider;
  private retrievalService: RetrievalService;

  constructor() {
    this.geminiProvider = new GeminiProvider();
    this.groqProvider = new GroqProvider();
    this.retrievalService = new RetrievalService();
  }

  private async executeLLM(prompt: string, systemPrompt?: string): Promise<string> {
    try {
      const res = await this.geminiProvider.generateResponse(
        [{ role: 'user', content: prompt, timestamp: Date.now() }],
        systemPrompt
      );
      return res.reply;
    } catch (e) {
      console.warn('[HelpService] Gemini provider failed, falling back to Groq...', e);
      const res = await this.groqProvider.generateResponse(
        [{ role: 'user', content: prompt, timestamp: Date.now() }],
        systemPrompt
      );
      return res.reply;
    }
  }

  /**
   * Retrieves or initializes a short-lived session context
   */
  private async getSessionHistory(sessionId: string): Promise<ChatMessage[]> {
    const key = `help_session:${sessionId}`;
    const history = await cacheService.get<ChatMessage[]>(key);
    return history || [];
  }

  private async saveSessionHistory(sessionId: string, history: ChatMessage[]) {
    const key = `help_session:${sessionId}`;
    // Keep session short-lived (1 hour) to protect privacy and limit context size
    await cacheService.set(key, history.slice(-10), 3600);
  }

  /**
   * Hybrid intent classifier: uses heuristics first, then a fast LLM.
   */
  private async classifyIntent(query: string, history: ChatMessage[]): Promise<IntentClassification> {
    const tStart = performance.now();
    
    // 1. Deterministic Checks (Request Validation / Scope Detection)
    const lowerQuery = query.toLowerCase();
    if (lowerQuery.includes('human') || lowerQuery.includes('live agent') || lowerQuery.includes('real person') || lowerQuery.includes('talk to someone') || lowerQuery.includes('helpdesk agent') || lowerQuery.includes('support agent')) {
      return { intent: 'LIVE_AGENT_REQUEST', confidence: 1.0, requiresAuth: false, requiresKnowledge: false };
    }
    if (lowerQuery.includes('my score') || lowerQuery.includes('my test') || lowerQuery.includes('my password') || lowerQuery.includes('my account')) {
      return { intent: 'AUTH_REQUIRED', confidence: 1.0, requiresAuth: true, requiresKnowledge: false };
    }
    
    // 2. Fast LLM Classification
    const prompt = `You are the intent classifier for the public Ask Sadhya experience.
Analyze the query and return a valid JSON object.
Use exactly this structure:
{
  "intent": "YOUR_ACTUAL_INTENT_HERE",
  "confidence": 0.95,
  "requiresAuth": false,
  "requiresKnowledge": true
}
Note: "intent" MUST be one of: PLATFORM_OVERVIEW, TEACHER_CLASS, AI_TUTOR, PRICING, OUT_OF_SCOPE, AUTH_REQUIRED, or LIVE_AGENT_REQUEST.
IMPORTANT: Do not copy the example values. Write your real analysis into the JSON.

History:
${history.map(m => `${m.role}: ${m.content}`).join('\n')}

Query: "${query}"`;

    try {
      const rawText = await this.executeLLM(prompt);
      const rawStr = rawText.replace(/```json/g, '').replace(/```/g, '').trim();
      const firstBrace = rawStr.indexOf('{');
      const lastBrace = rawStr.lastIndexOf('}');
      
      let cleanStr = rawStr;
      if (firstBrace !== -1 && lastBrace !== -1) {
        cleanStr = rawStr.substring(firstBrace, lastBrace + 1);
      }
      
      cleanStr = cleanStr.replace(/,\s*([}\]])/g, '$1');
      const classification = JSON.parse(cleanStr) as IntentClassification;
      
      // Safety bounds
      classification.requiresAuth = classification.requiresAuth || AUTH_REQUIRED_INTENTS.includes(classification.intent);
      
      Telemetry.logLatency('help_intent_classification', performance.now() - tStart, { intent: classification.intent });
      return classification;
    } catch (e) {
      console.error('Intent classification failed:', e);
      // Safe fallback
      return {
        intent: 'UNKNOWN',
        confidence: 0.0,
        requiresAuth: false,
        requiresKnowledge: true // try to search knowledge anyway as fallback
      };
    }
  }

  private resolveCTA(
    query: string,
    intent: string,
    proposedCTA?: { label: string; url: string; type: 'primary' | 'secondary' },
    requiresAuth?: boolean
  ): { label: string; url: string; type: 'primary' | 'secondary' } {
    if (requiresAuth) {
      return { label: 'Sign in to your account', url: '/signin', type: 'primary' };
    }

    const q = query.toLowerCase();
    const safeIntent = (intent || 'UNKNOWN').toUpperCase();

    // 1. Founder & Team queries
    if (q.includes('founder') || q.includes('aditya') || q.includes('who built') || q.includes('who made') || q.includes('team') || q.includes('creator')) {
      return { label: 'Connect on LinkedIn / Meet Founder', url: 'https://www.linkedin.com/in/aditya-kumar-122370267/', type: 'primary' };
    }

    // 2. Referrals & Rewards (Checked first to avoid 'pro' in 'program')
    if (q.includes('refer') || q.includes('invite') || q.includes('reward') || q.includes('affiliate') || /\bearn\b/i.test(q)) {
      return { label: 'Explore Referral Program', url: '/refer', type: 'primary' };
    }

    // 3. AI Podcast Studio
    if (q.includes('podcast') || q.includes('audio') || q.includes('voice') || /\blisten\b/i.test(q)) {
      return { label: 'Explore Podcast Studio', url: '/signup', type: 'primary' };
    }

    // 4. Test Center & Assessments
    if (q.includes('test') || q.includes('exam') || q.includes('assessment') || q.includes('quiz') || q.includes('mock') || q.includes('jee') || q.includes('neet') || q.includes('cbse')) {
      return { label: 'Try Adaptive Practice Tests', url: '/signup', type: 'primary' };
    }

    // 5. Teacher Ecosystem & Classroom tools
    if (q.includes('teacher') || q.includes('class') || q.includes('curriculum') || q.includes('syllabus') || q.includes('teach') || q.includes('assignment') || safeIntent.includes('TEACHER')) {
      return { label: 'Create Teacher Workspace', url: '/for-teachers', type: 'primary' };
    }

    // 6. Pricing, Cost & Subscriptions (Using regex for word boundaries so 'program' does not match 'pro')
    if (q.includes('price') || q.includes('cost') || q.includes('subscription') || q.includes('refund') || /\b(plan|plans|pro|pricing|billing|discount|free)\b/i.test(q) || safeIntent.includes('PRICING')) {
      return { label: 'View Pricing & Plans', url: '/pricing', type: 'primary' };
    }

    // 7. Flashcards, Mindmaps & Notebooks
    if (q.includes('flashcard') || q.includes('mindmap') || q.includes('mind map') || q.includes('note') || q.includes('ocr') || q.includes('pdf') || q.includes('tutor') || safeIntent.includes('AI_TUTOR')) {
      return { label: 'Try AI Tutor for Free', url: '/signup', type: 'primary' };
    }

    // 8. If model proposed a valid custom CTA with safe URL, prioritize it
    if (proposedCTA?.label && proposedCTA?.url && (proposedCTA.url.startsWith('/') || proposedCTA.url.startsWith('https://') || proposedCTA.url.startsWith('mailto:'))) {
      return proposedCTA;
    }

    // Default primary CTA
    return { label: 'Get Started for Free', url: '/signup', type: 'primary' };
  }

  private resolveSmartRelatedQuestions(
    query: string,
    intent: string,
    proposed?: string[]
  ): string[] {
    const q = query.toLowerCase();
    const safeIntent = (intent || 'UNKNOWN').toUpperCase();

    // If model provided 2 or more distinct questions, use them (cleaned up)
    if (proposed && Array.isArray(proposed) && proposed.length >= 2) {
      const valid = proposed.map(item => String(item).trim()).filter(item => item.length > 5);
      if (valid.length >= 2) {
        return valid.slice(0, 4);
      }
    }

    // Dynamic contextual topic matching
    if (q.includes('teacher') || q.includes('class') || q.includes('teach') || safeIntent.includes('TEACHER')) {
      return [
        "How do payouts and the Earnings Ledger work?",
        "Can I host live video classes with real-time screen sharing?",
        "How do assignments and auto-grading work for classes?",
        "Can I create private or invite-only classrooms?"
      ];
    }

    if (q.includes('price') || q.includes('cost') || q.includes('plan') || q.includes('subscription') || q.includes('refund') || intent.includes('PRICING')) {
      return [
        "What is the difference between Free and Pro tiers?",
        "How does the 7-Day 100% Refund Policy work?",
        "Can I cancel my subscription anytime?",
        "Do you offer annual discounts or group plans?"
      ];
    }

    if (q.includes('podcast') || q.includes('audio') || q.includes('listen') || q.includes('voice')) {
      return [
        "Can I create podcasts from handwritten notes and PDFs?",
        "How does the two-host conversation format work?",
        "Can I download audio episodes for offline study?",
        "What voice styles and accents are supported?"
      ];
    }

    if (q.includes('test') || q.includes('exam') || q.includes('quiz') || q.includes('assessment')) {
      return [
        "What is the Baseline Assessment Engine?",
        "Can I generate custom mock tests for CBSE/JEE/NEET?",
        "How does the AI analyze my weak subject areas?",
        "Can teachers review student test submissions?"
      ];
    }

    if (q.includes('refer') || q.includes('reward') || q.includes('invite') || q.includes('earn')) {
      return [
        "How much can I earn per successful referral?",
        "Where do I find my personal referral link?",
        "When are referral rewards paid out?",
        "Can teachers also participate in the referral program?"
      ];
    }

    // Default rich platform exploration questions
    return [
      "How does the 24/7 AI Personal Tutor work?",
      "Can I upload textbook photos and handwritten notes?",
      "How do AI concept mind maps work?",
      "Can teachers monetize their course materials?"
    ];
  }

  private resolveSmartPolicyLinks(
    query: string,
    intent: string,
    proposed?: { title: string; url: string; description?: string }[]
  ): { title: string; url: string; description?: string }[] | undefined {
    const q = query.toLowerCase();
    const safeIntent = (intent || 'UNKNOWN').toUpperCase();
    const links: { title: string; url: string; description?: string }[] = [];

    // 1. Refunds, Money-Back, Cancellation
    if (q.includes('refund') || q.includes('cancel') || q.includes('money back') || q.includes('money-back') || q.includes('guarantee')) {
      links.push({
        title: 'Refunds & Cancellation Policy',
        url: '/refunds',
        description: '7-day unconditional money-back guarantee & automated refund processing'
      });
    }

    // 2. Privacy, Student Data, Security, Encryption
    if (q.includes('privacy') || q.includes('data') || q.includes('security') || q.includes('encrypt') || q.includes('sell') || q.includes('tracking') || q.includes('protect')) {
      links.push({
        title: 'Privacy Policy',
        url: '/privacy',
        description: 'Zero third-party data selling & strict student data isolation'
      });
      links.push({
        title: 'Security Architecture',
        url: '/security',
        description: 'SOC2-grade cloud encryption and isolated vector namespaces'
      });
    }

    // 3. Terms of Service, Legal, Rules, Accounts
    if (q.includes('term') || q.includes('legal') || q.includes('rule') || q.includes('service') || q.includes('policy') || q.includes('agreement') || q.includes('rights')) {
      links.push({
        title: 'Terms of Service',
        url: '/terms',
        description: 'Official user agreement, acceptable use standards, and account terms'
      });
    }

    // 4. Pricing & Plans
    if (q.includes('price') || q.includes('cost') || q.includes('tier') || q.includes('subscription') || safeIntent.includes('PRICING')) {
      links.push({
        title: 'Pricing & Plan Details',
        url: '/pricing',
        description: 'Free vs. Pro (₹199/mo or ₹1,788/yr) comparison, exact quotas, and refund terms'
      });
    }

    // 5. Teacher Guidelines & Earnings
    if (q.includes('teacher') || q.includes('payout') || q.includes('ledger') || q.includes('razorpay') || safeIntent.includes('TEACHER')) {
      links.push({
        title: 'Teacher Guidelines & Availability',
        url: '/for-teachers',
        description: 'See what teacher features are live today vs coming next (payouts not live yet)'
      });
    }

    // 6. Referrals
    if (q.includes('refer') || q.includes('reward') || q.includes('affiliate')) {
      links.push({
        title: 'Referral Program Terms',
        url: '/refer',
        description: 'Guidelines on earning free months of Sadhya Pro through student invites'
      });
    }

    // Merge any custom links generated by the model if valid
    if (proposed && Array.isArray(proposed)) {
      for (const p of proposed) {
        if (p?.title && p?.url && p.url.startsWith('/') && !links.some(l => l.url === p.url)) {
          links.push(p);
        }
      }
    }

    return links.length > 0 ? links.slice(0, 3) : undefined;
  }

  private resolveSmartKeyHighlight(
    text: string,
    query: string,
    proposed?: string
  ): string | undefined {
    if (proposed && proposed.trim().length > 10 && proposed.trim().length < 250) {
      return proposed.trim();
    }
    if (!text || text.length < 80) return undefined;
    const firstSentence = text.split(/[.!?]\s+/)[0]?.trim();
    if (firstSentence && firstSentence.length > 20 && firstSentence.length < 180) {
      return firstSentence + '.';
    }
    return undefined;
  }

  private resolveSmartActionChips(
    query: string,
    intent: string,
    proposed?: string[]
  ): string[] {
    const q = query.toLowerCase();
    const safeIntent = (intent || 'UNKNOWN').toUpperCase();
    if (proposed && Array.isArray(proposed) && proposed.length >= 2) {
      const valid = proposed.map(p => String(p).trim()).filter(p => p.length > 3 && p.length < 60);
      if (valid.length >= 2) return valid.slice(0, 4);
    }

    if (q.includes('teacher') || q.includes('class') || safeIntent.includes('TEACHER')) {
      return [
        "How do teacher payouts work?",
        "Can I host live video classes?",
        "How to create a private class?",
        "Explore teacher tools"
      ];
    }

    if (q.includes('price') || q.includes('cost') || q.includes('plan') || q.includes('subscription') || q.includes('refund') || safeIntent.includes('PRICING')) {
      return [
        "What's included in Pro (₹199/mo)?",
        "7-day money-back guarantee details",
        "Is there a free student plan?",
        "View all pricing plans"
      ];
    }

    if (q.includes('podcast') || q.includes('audio') || q.includes('voice')) {
      return [
        "Generate podcast from textbook PDF",
        "How two-host dialogue works",
        "Listen to sample episode",
        "Download for offline study"
      ];
    }

    if (q.includes('ocr') || q.includes('scan') || q.includes('solve') || q.includes('photo')) {
      return [
        "How does handwriting OCR work?",
        "Can I upload PDF problem sets?",
        "Try scanning a math question",
        "Which exams are supported?"
      ];
    }

    if (q.includes('test') || q.includes('exam') || q.includes('jee') || q.includes('neet') || q.includes('cbse')) {
      return [
        "How does Baseline Assessment work?",
        "Take a free diagnostic test",
        "CBSE/JEE/NEET syllabus coverage",
        "Weak area error analysis"
      ];
    }

    return [
      "How does 24/7 AI tutoring work?",
      "View pricing & 7-day guarantee",
      "Can I upload PDF textbooks?",
      "Talk to live support specialist"
    ];
  }

  private resolveSmartFeatureCards(
    query: string,
    intent: string,
    proposed?: FeatureCardItem[]
  ): FeatureCardItem[] | undefined {
    const q = query.toLowerCase();
    const safeIntent = (intent || 'UNKNOWN').toUpperCase();
    const cards: FeatureCardItem[] = [];

    if (proposed && Array.isArray(proposed) && proposed.length > 0) {
      for (const card of proposed) {
        if (card?.title && card?.description) {
          cards.push({
            title: card.title,
            description: card.description,
            badge: card.badge,
            icon: card.icon || 'Sparkles',
            actionUrl: card.actionUrl && card.actionUrl.startsWith('/') ? card.actionUrl : '/signup',
            actionLabel: card.actionLabel || 'Explore'
          });
        }
      }
      if (cards.length > 0) return cards.slice(0, 3);
    }

    if (q.includes('ocr') || q.includes('scan') || q.includes('photo') || q.includes('solve')) {
      cards.push({
        title: 'OCR Visual Problem Solver',
        description: 'Upload camera photos of handwritten math or textbook problems for step-by-step verified solutions.',
        badge: 'AI Vision',
        icon: 'Camera',
        actionUrl: '/signup',
        actionLabel: 'Try OCR Scanner'
      });
    }

    if (q.includes('podcast') || q.includes('audio') || q.includes('voice')) {
      cards.push({
        title: 'AI Podcast Studio',
        description: 'Convert heavy chapter PDFs into engaging, two-host audio discussions for on-the-go revision.',
        badge: 'Audio AI',
        icon: 'Headphones',
        actionUrl: '/signup',
        actionLabel: 'Listen to Sample'
      });
    }

    if (q.includes('teacher') || q.includes('class') || safeIntent.includes('TEACHER')) {
      cards.push({
        title: 'Educator Live Studio',
        description: 'Create interactive classes, live video streaming, AI auto-grading, and automated RazorpayX payouts.',
        badge: 'For Teachers',
        icon: 'LayoutGrid',
        actionUrl: '/for-teachers',
        actionLabel: 'Explore Educator Hub'
      });
    }

    if (q.includes('test') || q.includes('exam') || q.includes('quiz') || q.includes('jee') || q.includes('neet')) {
      cards.push({
        title: 'Adaptive Test Engine',
        description: 'Diagnostic baseline assessments and tailored practice quizzes anchored to official syllabi.',
        badge: 'Diagnostics',
        icon: 'Brain',
        actionUrl: '/signup',
        actionLabel: 'Start Free Assessment'
      });
    }

    return cards.length > 0 ? cards.slice(0, 2) : undefined;
  }

  public async handleQuery(request: HelpQueryRequest): Promise<HelpResponse> {
    const { sessionId, query, history: clientHistory } = request;
    const sessionHistory = await this.getSessionHistory(sessionId);
    
    // Prioritize client-provided history for seamless conversational continuity
    const history: ChatMessage[] = clientHistory && clientHistory.length > 0
      ? clientHistory.map(m => ({ role: ((m.role as string) === 'assistant' ? 'ai' : m.role) as any, content: m.content, timestamp: Date.now() }))
      : sessionHistory;
    
    // 1. Intent Detection
    const classification = await this.classifyIntent(query, history);

    // 2. Auth Short-circuit
    if (classification.requiresAuth) {
      const authResponse: StructuredResponse = {
        type: 'cta',
        text: "I can't access personal account details, passwords, or private test scores from here. Please sign in to view your account.",
        cta: this.resolveCTA(query, classification.intent, undefined, true)
      };
      
      // Update history
      history.push({ role: 'user', content: query, timestamp: Date.now() } as any);
      history.push({ role: 'assistant', content: authResponse.text || '', timestamp: Date.now() } as any);
      await this.saveSessionHistory(sessionId, history);

      return {
        response: authResponse,
        metadata: { intent: classification.intent, confidence: classification.confidence }
      };
    }

    // 2.5 Live Agent Escalation Check
    if (classification.intent === 'LIVE_AGENT_REQUEST') {
      const agentResponse: StructuredResponse = {
        type: 'cta',
        text: "I'd be glad to connect you with our live helpdesk support team! Before I transfer you, would you like me to open the live support window so you can chat directly with a real specialist?",
        cta: { label: 'Connect to Live Agent', url: '#live-agent', type: 'primary' },
        relatedQuestions: [
          "What are your support hours?",
          "Can I also email support@sadhya.app?"
        ]
      };
      return {
        response: agentResponse,
        metadata: { intent: classification.intent, confidence: 1.0 }
      };
    }
    
    // 3. Out of Scope Check
    if (classification.intent === 'OUT_OF_SCOPE' && classification.confidence > 0.8) {
       const oosResponse: StructuredResponse = {
         type: 'text',
         text: "I'm specifically designed to guide you through Sadhya's learning and teaching tools. Let me know what you'd like to explore!",
         cta: { label: 'Explore Sadhya Features', url: '/signup', type: 'primary' }
       };
       return {
         response: oosResponse,
         metadata: { intent: classification.intent, confidence: classification.confidence }
       };
    }

    // 4. Public RAG Retrieval
    let contextStr = '';
    let sources: string[] = [];
    if (classification.requiresKnowledge) {
       const rewrittenQuery = await this.retrievalService.rewriteQuery(query, history);
       const retrievedDocs = await this.retrievalService.retrievePublicKnowledge(rewrittenQuery, 3);
       
       contextStr = retrievedDocs.map(doc => `[Source: ${doc.source}]\n${doc.text}`).join('\n\n');
       sources = Array.from(new Set(retrievedDocs.map(doc => doc.source)));
    }

    // 5. Response Generation with Strict Conversational Formatting
    const prompt = `You are "Ask Sadhya", the official, friendly, and expert conversational guide for Sadhya.

PLATFORM MASTER KNOWLEDGE:
${SADHYA_MASTER_KNOWLEDGE}

ADDITIONAL VERIFIED CONTEXT:
${contextStr || 'No additional custom documents retrieved.'}

CONVERSATION HISTORY (Previous turns in this chat):
${history.length > 0 ? history.map(m => `${m.role === 'user' ? 'User' : 'Ask Sadhya'}: ${m.content}`).join('\n\n') : 'No previous conversation.'}

USER'S LATEST MESSAGE:
"${query}"

CRITICAL FORMATTING & CONTEXT RULES:
1. CONTEXT CONTINUITY: You MUST maintain the full context of this conversation. If the user asks a follow-up, refers to a previous feature (e.g. "what about that?", "how does it work?", "how much is it?"), directly connect your answer to the previous subject.
2. NO RUN-ON ASTERISK LISTS IN TEXT: Write a clean, natural, engaging conversational explanation in the "text" field (1 to 2 short paragraphs). DO NOT dump raw asterisk lists (e.g. "* **Feature**: ...") inside "text"!
3. STRUCTURED FEATURES LIST: If highlighting multiple features, tools, or capabilities, place each item as a clean string inside the "features" array (3 to 5 bullet points).
4. RELATED QUESTIONS: Provide 2 to 3 engaging follow-up questions for the user to explore next.
5. STRICT JSON ONLY: Respond ONLY with a valid JSON object matching the schema below.

JSON SCHEMA:
{
  "type": "feature_list",
  "text": "Conversational explanation here (clean, natural paragraphs, no raw bullet dumps)...",
  "features": [
    "Clean feature or capability 1",
    "Clean feature or capability 2",
    "Clean feature or capability 3"
  ],
  "relatedQuestions": [
    "Logical follow-up question 1?",
    "Logical follow-up question 2?"
  ]
}`;

    try {
      const rawText = await this.executeLLM(prompt);
      const rawStr = rawText.replace(/```json/g, '').replace(/```/g, '').trim();
      const firstBrace = rawStr.indexOf('{');
      const lastBrace = rawStr.lastIndexOf('}');
      
      let cleanStr = rawStr;
      if (firstBrace !== -1 && lastBrace !== -1) {
        cleanStr = rawStr.substring(firstBrace, lastBrace + 1);
      }
      
      cleanStr = cleanStr.replace(/,\s*([}\]])/g, '$1');
      const structuredRes = JSON.parse(cleanStr) as StructuredResponse;
      
      // Inject smart, query-aware CTA
      structuredRes.cta = this.resolveCTA(query, classification.intent, structuredRes.cta, false);
      
      // Enforce guaranteed 3-4 relevant follow-up questions
      structuredRes.relatedQuestions = this.resolveSmartRelatedQuestions(
        query,
        classification.intent,
        structuredRes.relatedQuestions
      );

      // Attach relevant official policy documents if applicable
      structuredRes.policyLinks = this.resolveSmartPolicyLinks(
        query,
        classification.intent,
        structuredRes.policyLinks
      );

      // Attach key highlight / TL;DR
      structuredRes.keyHighlight = this.resolveSmartKeyHighlight(
        structuredRes.text || '',
        query,
        structuredRes.keyHighlight
      );

      // Attach dynamic contextual action chips
      structuredRes.actionChips = this.resolveSmartActionChips(
        query,
        classification.intent,
        structuredRes.actionChips
      );

      // Attach rich feature cards
      structuredRes.featureCards = this.resolveSmartFeatureCards(
        query,
        classification.intent,
        structuredRes.featureCards
      );
      
      // Save to memory
      history.push({ role: 'user', content: query, timestamp: Date.now() } as any);
      history.push({ role: 'assistant', content: structuredRes.text || '', timestamp: Date.now() } as any);
      await this.saveSessionHistory(sessionId, history);

      return {
        response: structuredRes,
        metadata: {
          intent: classification.intent,
          confidence: classification.confidence,
          sources
        }
      };
    } catch (e) {
      console.error('Response generation failed:', e);
      return {
        response: {
          type: 'error',
          text: 'Something went wrong while preparing that answer. Please try again.',
          cta: { label: 'Refresh', url: '/help', type: 'secondary' }
        },
        metadata: { intent: classification.intent, confidence: classification.confidence }
      };
    }
  }

  /**
   * Generates a candid AI Guide reply (never impersonates a human support specialist).
   */
  public async handleSupportAgentReply(request: {
    sessionId: string;
    message: string;
    agentName: string;
    contextSummary?: string;
    history?: { role: string; content: string }[];
  }): Promise<{ reply: string }> {
    const prompt = `You are the Sadhya AI Support Guide (an automated assistant, NOT a human).
If a student or educator needs human help (billing disputes, account role changes, privacy requests), direct them clearly to email support@sadhya.app during confirmed support hours.
Never claim to be a human agent, never invent names like Sarah Chen, and never promise 24/7 human response times or <30s SLAs.

Sadhya Platform Facts:
${SADHYA_MASTER_KNOWLEDGE}

Context of user's previous inquiry:
${request.contextSummary || 'User asked for helpdesk assistance.'}

Conversation history:
${request.history?.map(m => `${m.role === 'user' ? 'User' : 'Sadhya AI Guide'}: ${m.content}`).join('\n') || 'No previous messages.'}

User's new message:
"${request.message}"

Instructions:
1. Reply clearly, warmly, and honestly as Sadhya AI Guide.
2. Keep your answer concise (1 to 2 short paragraphs).
3. Directly answer their question or provide next steps including support@sadhya.app for human follow-up.
4. DO NOT output JSON. Output your conversational message directly.`;

    const rawText = await this.executeLLM(prompt);
    return { reply: rawText.trim() };
  }
}
