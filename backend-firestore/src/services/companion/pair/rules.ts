import type { Intent, PairLine, RespondRequest, Speaker } from './contract';
import { pageKnowledge } from './pages';
import type { PairFacts } from './facts';

/**
 * What the companions say without a model: when it is switched off, slow, over its budget, or wrote
 * something that did not pass the checks. Fixed sentences around measured facts, so always true.
 */
export interface RuleReply { intent: Intent; lines: PairLine[]; actionId: string | null; topic?: string }

const line = (who: Speaker, text: string, emotion: PairLine['emotion'], gesture?: PairLine['gesture']): PairLine => ({ who, text, emotion, ...(gesture ? { gesture } : {}) });

export function progressReply(facts: PairFacts, hi: boolean): RuleReply {
  if (!facts.practice) {
    return { intent: 'progress', actionId: 'open_report', lines: [line('male', hi ? 'Aapke results abhi load nahi ho rahe. Thodi der mein phir poochhiye, ya Report khol kar dekhiye.' : 'Your results aren’t loading right now. Ask me again in a bit, or open your Report.', 'thinking', 'Thinking')] };
  }
  const { testsTaken, lastAccuracy } = facts.practice;
  const weak = facts.weak[0];
  const strong = facts.strong[0];
  if (!testsTaken && !weak && !strong) {
    return { intent: 'progress', actionId: 'open_tests', lines: [line('male', hi ? 'Abhi itne jawab nahi hain ki progress bata sakoon. Ek chhota practice set de dijiye, phir saaf dikhega.' : 'There aren’t enough answers yet to show progress. Do one short practice set and we’ll have something real to look at.', 'encouraging', 'Explain')] };
  }
  const parts: string[] = [];
  if (testsTaken && lastAccuracy !== null) parts.push(hi ? `Pichhle test mein ${lastAccuracy}% sahi the.` : `You got ${lastAccuracy}% right in your last test.`);
  if (strong) parts.push(hi ? `${strong.topic} achha chal raha hai: ${strong.accuracy}%.` : `${strong.topic} is going well at ${strong.accuracy}%.`);
  if (weak) parts.push(hi ? `Sabse zyada kaam ${weak.topic} par hai: ${weak.answered} sawaalon mein ${weak.accuracy}%.` : `${weak.topic} needs the most work: ${weak.accuracy}% over ${weak.answered} questions.`);
  return { intent: 'progress', actionId: weak ? 'practise_topic' : 'open_report', topic: weak?.topic, lines: [line('male', parts.join(' '), 'focused', 'Explain')] };
}

export function adviceReply(facts: PairFacts, hi: boolean): RuleReply {
  const plan = facts.plan;
  if (plan && plan.tasksToday > plan.doneToday && plan.next) {
    return { intent: 'study_advice', actionId: 'open_planner', lines: [line('male', hi ? `Aaj ke plan mein agla kaam hai: ${plan.next}. Pehle wahi karte hain.` : `Next on today’s plan: ${plan.next}. Start with that.`, 'focused', 'Explain')] };
  }
  const weak = facts.weak[0];
  if (weak) return { intent: 'study_advice', actionId: 'practise_topic', topic: weak.topic, lines: [line('male', hi ? `${weak.topic} se shuru kijiye. Wahan ${weak.accuracy}% sahi hue hain, aur 10 sawaal kaafi honge.` : `Start with ${weak.topic}. You’re at ${weak.accuracy}% there, and 10 questions is enough for now.`, 'encouraging', 'Explain')] };
  if (!facts.goal) return { intent: 'study_advice', actionId: 'open_settings', lines: [line('male', hi ? 'Pehle apna exam chun lijiye. Uske baad sahi topic batana aasaan hoga.' : 'Choose your exam first. Then I can point you to the right topic.', 'encouraging', 'Explain')] };
  if (facts.suggestions[0]) return { intent: 'study_advice', actionId: 'suggestion_1_1', lines: [line('male', hi ? `${facts.goal} ke liye ek chhota set achha rahega. Neeche se shuru kar sakte hain.` : `A short set for ${facts.goal} is a good next step. You can start it below.`, 'encouraging', 'Explain')] };
  return { intent: 'study_advice', actionId: 'open_tests', lines: [line('male', hi ? 'Ek chhota practice set lagaiye. Usse pata chalega ki aage kya padhna hai.' : 'Do a short practice set. It will show what to study next.', 'encouraging', 'Explain')] };
}

const ASKS = {
  progress: /\b(progress|kaisa chal|how am i|how.?m i|report|score|result|weak|kamzor|strong|performance|accuracy)\b/i,
  advice: /\b(kya (?:padh|kar)\w*|what (?:should|do) i|what next|aage kya|aaj|today|next step|kahan se|where (?:should|do) i start|suggest|plan)\b/i,
  page: /\b(yahan|yaha|is page|iss page|this page|here|kaise use|how does this|kya hai ye|ye kya)\b/i,
  practice: /\b(practi[sc]e|sawaal lag|questions? (?:do|de|lag)|quiz|mock|test (?:do|de|lag|start))\b/i,
};

export function ruleReply(req: RespondRequest, question: string | null, facts: PairFacts, visitor = false): RuleReply | null {
  const hi = req.lang === 'hi';
  if (question === null && req.trigger.type === 'event') {
    const { event, data } = req.trigger;
    switch (event) {
      case 'test_result': {
        const a = data.accuracy === undefined ? null : Math.round(data.accuracy);
        const good = a !== null && a >= 70;
        const said = a === null ? '' : `${a}%. `;
        return {
          intent: 'explain_result', actionId: req.page === 'report' ? 'open_tests' : 'open_report',
          lines: good
            ? [line('female', hi ? `${said}Yeh aapki mehnat hai, sach mein badhiya!` : `${said}That’s your own work, nicely done!`, 'celebrating', 'Celebrate'), line('male', hi ? 'Ab galat wale sawaal ek baar dekh lijiye, wahin se aage badhenge.' : 'Now look through the ones you missed. That’s where the next gain is.', 'proud', 'Nod_Yes')]
            : [line('male', hi ? `${said}Report mein dekhiye kaun se topic mein galti hui. Usi se agla kaam tay hoga.` : `${said}See which topics cost you in the report. That decides what to do next.`, 'encouraging', 'Explain')],
        };
      }
      case 'baseline_result':
        return { intent: 'explain_result', actionId: 'open_plan', lines: [line('male', hi ? 'Yeh aapka shuruaati point hai, pass ya fail nahi. Pehle woh topic dekhiye jo report sabse upar rakhti hai.' : 'This is your starting point, not a pass or fail. Begin with the topic your report puts first.', 'focused', 'Explain')] };
      case 'struggling':
        return { intent: 'encourage', actionId: 'suggestion_1_1', lines: [line('female', hi ? 'Pichhle tests tough rahe. Aaj ek hi topic, chhota set, bina jaldi ke.' : 'The last tests were tough ones. Today, one topic, a short set, no hurry.', 'encouraging', 'Thumbs_Up')] };
      case 'returned':
        return { ...adviceReply(facts, hi), intent: 'encourage' };
      case 'weak_topic':
        return adviceReply(facts, hi);
      default:
        // The browser has its own fixed words for these
        return null;
    }
  }
  const q = question ?? '';
  if (ASKS.page.test(q)) {
    const page = pageKnowledge(req.page);
    const text = hi
      ? `Yeh ${page.title} hai. ${page.can.length ? `Yahan aap yeh kar sakte hain: ${page.can.join(', ')}.` : ''}`
      : `This is ${page.title}. ${page.does}${page.can.length ? ` You can ${page.can.join(', ')}.` : ''}`;
    return { intent: 'page_help', actionId: null, lines: [line('male', text.trim(), 'happy', 'Explain')] };
  }
  if (visitor) return { intent: 'cannot_help', actionId: 'open_signup', lines: [line('male', hi ? 'Iska jawab abhi yahan nahi mil paya. Thodi der mein phir poochhiye, ya neeche help se baat kijiye.' : 'There’s no answer to that here right now. Try again in a bit, or use the help button below.', 'thinking')] };
  if (ASKS.progress.test(q)) return progressReply(facts, hi);
  if (ASKS.advice.test(q) || ASKS.practice.test(q)) return adviceReply(facts, hi);
  return {
    intent: 'cannot_help', actionId: 'ask_tutor',
    lines: [line('male', hi ? 'Iska jawab abhi yahan theek se nahi mil paya. Aapka sawaal tutor ke paas khol sakte hain.' : 'There’s no proper answer to that here right now. You can open the question with the tutor.', 'thinking', 'Thinking')],
  };
}
