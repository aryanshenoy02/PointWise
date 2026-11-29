/**
 * PointFlow AI Reasoner (ES Module)
 *
 * Heuristic-based local reasoning engine for analyzing web page elements
 * against a user's goal and recommending the best next action.
 *
 * Pure JavaScript — zero external dependencies.
 */

const STOP_WORDS = new Set([
  'i', 'me', 'my', 'myself', 'we', 'our', 'ours', 'ourselves',
  'you', 'your', 'yours', 'yourself', 'he', 'him', 'his', 'she', 'her', 'hers',
  'it', 'its', 'itself', 'they', 'them', 'their', 'theirs',
  'want', 'wants', 'wanted', 'need', 'needs', 'needed', 'would', 'like', 'wish',
  'try', 'trying', 'please', 'help', 'how', 'can', 'could', 'will', 'shall',
  'should', 'may', 'might', 'must', 'able', 'going', 'go',
  'to', 'the', 'a', 'an', 'for', 'on', 'in', 'of', 'at', 'by', 'with', 'from',
  'into', 'onto', 'upon', 'about', 'as', 'up', 'out', 'over', 'under',
  'is', 'am', 'are', 'was', 'were', 'be', 'been', 'being',
  'have', 'has', 'had', 'do', 'does', 'did', 'done',
  'this', 'that', 'these', 'those', 'there', 'here',
  'and', 'or', 'but', 'if', 'so', 'than', 'then', 'just', 'also', 'very', 'really',
  'what', 'which', 'who', 'whom', 'whose', 'where', 'when', 'why'
]);

const ACTION_VERBS = new Set([
  'apply', 'download', 'find', 'register', 'update', 'change', 'submit',
  'check', 'pay', 'login', 'sign', 'create', 'upload', 'verify', 'track',
  'cancel', 'renew', 'book'
]);

const VERB_INFLECTIONS = {
  applying: 'apply', applied: 'apply', applies: 'apply',
  downloading: 'download', downloaded: 'download', downloads: 'download',
  finding: 'find', found: 'find', finds: 'find',
  registering: 'register', registered: 'register', registers: 'register',
  updating: 'update', updated: 'update', updates: 'update',
  changing: 'change', changed: 'change', changes: 'change',
  submitting: 'submit', submitted: 'submit', submits: 'submit',
  checking: 'check', checked: 'check', checks: 'check',
  paying: 'pay', paid: 'pay', pays: 'pay',
  logging: 'login', logged: 'login', logins: 'login',
  signing: 'sign', signed: 'sign', signs: 'sign',
  creating: 'create', created: 'create', creates: 'create',
  uploading: 'upload', uploaded: 'upload', uploads: 'upload',
  verifying: 'verify', verified: 'verify', verifies: 'verify',
  tracking: 'track', tracked: 'track', tracks: 'track',
  canceling: 'cancel', cancelling: 'cancel', canceled: 'cancel', cancelled: 'cancel', cancels: 'cancel',
  renewing: 'renew', renewed: 'renew', renews: 'renew',
  booking: 'book', booked: 'book', books: 'book'
};

/**
 * Semantic synonym groups (~34 groups) covering common web workflows,
 * government portals, finance, accounts, documents, and education.
 */
const SYNONYM_GROUPS = [
  ['apply', 'application', 'registration', 'enroll', 'enrol', 'enrollment', 'sign up', 'signup', 'request'],
  ['download', 'save', 'export', 'get', 'print', 'pdf', 'fetch', 'retrieve'],
  ['bill', 'billing', 'invoice', 'statement', 'payment', 'dues', 'receipt', 'charges', 'fee'],
  ['update', 'edit', 'modify', 'change', 'revise', 'correct', 'amend', 'manage'],
  ['address', 'location', 'residence', 'residential', 'contact', 'mailing', 'shipping', 'domicile'],
  ['pan', 'permanent account number', 'tax id', 'taxpayer', 'tin', 'pan card'],
  ['scholarship', 'fellowship', 'grant', 'financial aid', 'stipend', 'bursary', 'tuition aid'],
  ['register', 'registration', 'sign up', 'signup', 'create account', 'enroll', 'enrol', 'join', 'new user'],
  ['login', 'log in', 'sign in', 'signin', 'authenticate', 'member login', 'account access'],
  ['pay', 'payment', 'checkout', 'settle', 'remit', 'purchase', 'buy', 'billing'],
  ['submit', 'send', 'file', 'lodge', 'confirm', 'finish', 'complete', 'proceed'],
  ['check', 'verify', 'status', 'inspect', 'view', 'lookup', 'look up', 'review'],
  ['track', 'tracking', 'status', 'trace', 'progress', 'monitor', 'shipment', 'order status'],
  ['cancel', 'cancellation', 'abort', 'terminate', 'stop', 'revoke', 'withdraw', 'unsubscribe'],
  ['renew', 'renewal', 'extend', 'extension', 'reactivate', 'reissue', 'revalidation'],
  ['book', 'booking', 'reserve', 'reservation', 'schedule', 'appointment', 'slot', 'ticket'],
  ['upload', 'attach', 'attachment', 'browse', 'choose file', 'import', 'submit document'],
  ['verify', 'verification', 'validate', 'validation', 'confirm', 'authenticate', 'kyc', 'otp'],
  ['create', 'new', 'add', 'generate', 'start', 'open', 'make', 'build'],
  ['find', 'search', 'locate', 'lookup', 'discover', 'explore', 'filter', 'browse'],
  ['profile', 'account', 'user', 'personal details', 'my details', 'preferences', 'settings'],
  ['password', 'passcode', 'pin', 'credentials', 'reset password', 'forgot password', 'security'],
  ['passport', 'travel document', 'visa', 'immigration', 'consular'],
  ['tax', 'taxes', 'itr', 'income tax', 'filing', 'return', 'gst', 'tds', 'taxpayer'],
  ['certificate', 'cert', 'diploma', 'transcript', 'credential', 'attestation', 'clearance'],
  ['license', 'licence', 'permit', 'driving license', 'dl', 'authorization'],
  ['bank', 'banking', 'account number', 'ifsc', 'iban', 'routing', 'transfer', 'neft', 'upi'],
  ['claim', 'reimbursement', 'refund', 'compensation', 'insurance', 'settlement'],
  ['support', 'help', 'contact us', 'customer care', 'grievance', 'complaint', 'helpdesk', 'faq'],
  ['form', 'application form', 'questionnaire', 'sheet', 'template', 'declaration'],
  ['document', 'doc', 'docs', 'file', 'paperwork', 'record', 'id proof', 'proof'],
  ['aadhaar', 'aadhar', 'uid', 'uidai', 'national id', 'identity card'],
  ['delete', 'remove', 'erase', 'close account', 'deactivate', 'purge'],
  ['settings', 'preferences', 'configuration', 'config', 'options', 'controls']
];

const SCORE_WEIGHTS = {
  text: 0.35,
  semantic: 0.25,
  context: 0.15,
  elementType: 0.10,
  href: 0.10,
  position: 0.05
};

const COMPLETION_PHRASES = [
  'successfully submitted',
  'submitted successfully',
  'application submitted',
  'form submitted',
  'request submitted',
  'order confirmed',
  'payment confirmed',
  'booking confirmed',
  'registration confirmed',
  'successfully registered',
  'successfully updated',
  'successfully uploaded',
  'successfully created',
  'successfully completed',
  'thank you for submitting',
  'thank you for your submission',
  'thank you for your order',
  'thank you for registering',
  'thanks for submitting',
  'has been submitted',
  'has been confirmed',
  'has been approved',
  'has been completed',
  'confirmation number',
  'reference number',
  'transaction complete',
  'payment successful',
  'submission successful',
  'you are registered',
  "you're all set"
];

const COMPLETION_SINGLE_WORDS = ['success', 'confirmed', 'submitted', 'succeeded'];

const NEGATION_PREFIX_RE = /\b(not|no|never|failed|unable to|error|cannot|can't|unsuccessful|incomplete)\s+(?:\w+\s+){0,2}$/i;

function normalizeText(value) {
  if (typeof value !== 'string') return '';
  return value.toLowerCase().replace(/\s+/g, ' ').trim();
}

function tokenize(text) {
  if (typeof text !== 'string') return [];
  return text
    .toLowerCase()
    .split(/[^a-z0-9-]+/)
    .map((token) => token.replace(/^-+|-+$/g, ''))
    .filter(Boolean);
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsWholeWord(haystack, term) {
  if (!haystack || !term) return false;
  const pattern = new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(term)}(?:$|[^a-z0-9])`, 'i');
  return pattern.test(haystack);
}

function getElementLabel(element) {
  if (!element || typeof element !== 'object') return '';
  const candidates = [
    element.text,
    element.ariaLabel,
    element.title,
    element.placeholder,
    element.value,
    element.alt
  ];
  for (const c of candidates) {
    if (typeof c === 'string' && c.trim()) {
      return c.trim();
    }
  }
  return '';
}

function getElementTextFields(element) {
  if (!element || typeof element !== 'object') return [];
  return [
    element.text,
    element.ariaLabel,
    element.title,
    element.placeholder,
    element.alt,
    typeof element.value === 'string' ? element.value : ''
  ]
    .map(normalizeText)
    .filter(Boolean);
}

function getElementContextText(element) {
  if (!element || typeof element !== 'object') return '';
  const parts = [
    element.headingContext,
    element.formContext,
    element.sectionContext
  ]
    .map((v) => (typeof v === 'string' ? v : v && typeof v.text === 'string' ? v.text : ''))
    .map(normalizeText)
    .filter(Boolean);
  return parts.join(' ');
}

function getSynonymGroupsForKeyword(keyword) {
  const kw = normalizeText(keyword);
  if (!kw) return [];
  return SYNONYM_GROUPS.filter((group) => group.some((term) => term === kw));
}

function matchKeywordInText(keyword, text) {
  if (!keyword || !text) return 0;
  if (containsWholeWord(text, keyword)) return 1.0;
  if (keyword.length >= 3) {
    const words = tokenize(text);
    for (const word of words) {
      if (word.includes(keyword) || (word.length >= 3 && keyword.includes(word))) {
        return 0.6;
      }
    }
  }
  return 0;
}

function computeTextMatchScore(element, parsedGoal) {
  const fields = getElementTextFields(element);
  const keywords = parsedGoal.keywords || [];
  if (fields.length === 0 || keywords.length === 0) return 0;

  let totalWeight = 0;
  let matchedWeight = 0;
  const nounSet = new Set(parsedGoal.objectNouns || []);

  for (const kw of keywords) {
    const weight = nounSet.has(kw) ? 1.25 : 1.0;
    totalWeight += weight;
    let bestFieldScore = 0;
    for (const field of fields) {
      const s = matchKeywordInText(kw, field);
      if (s > bestFieldScore) bestFieldScore = s;
    }
    matchedWeight += bestFieldScore * weight;
  }

  let score = totalWeight > 0 ? matchedWeight / totalWeight : 0;

  // Small boost if consecutive object nouns appear together as a phrase
  if (parsedGoal.objectNouns && parsedGoal.objectNouns.length >= 2) {
    const phrase = parsedGoal.objectNouns.join(' ');
    if (fields.some((f) => f.includes(phrase))) {
      score = Math.min(1, score + 0.15);
    }
  }

  return Math.min(1, Math.max(0, score));
}

function computeSemanticMatchScore(element, parsedGoal) {
  const fields = getElementTextFields(element);
  if (fields.length === 0) return 0;
  const combinedText = fields.join(' ');
  const keywords = parsedGoal.keywords || [];
  if (keywords.length === 0) return 0;

  const fullGoalLower = normalizeText(parsedGoal.fullGoal || '');
  let matchedConcepts = 0;
  let totalConcepts = keywords.length;

  for (const kw of keywords) {
    const groups = getSynonymGroupsForKeyword(kw);
    if (groups.length === 0) {
      if (matchKeywordInText(kw, combinedText) > 0) {
        matchedConcepts += 0.85;
      }
      continue;
    }

    let bestGroupMatch = 0;
    for (const group of groups) {
      for (const term of group) {
        if (containsWholeWord(combinedText, term) || (term.includes(' ') && combinedText.includes(term))) {
          bestGroupMatch = Math.max(bestGroupMatch, term === kw ? 0.95 : 1.0);
        } else if (term.length >= 4 && combinedText.includes(term)) {
          bestGroupMatch = Math.max(bestGroupMatch, 0.65);
        }
      }
    }
    matchedConcepts += bestGroupMatch;
  }

  // Also check multi-word phrases from the full goal against synonym groups
  for (const group of SYNONYM_GROUPS) {
    const goalMatchesMultiWord = group.some(
      (term) => term.includes(' ') && fullGoalLower.includes(term)
    );
    if (goalMatchesMultiWord) {
      const elementMatchesGroup = group.some(
        (term) => containsWholeWord(combinedText, term) || (term.includes(' ') && combinedText.includes(term))
      );
      if (elementMatchesGroup) {
        matchedConcepts += 0.5;
        totalConcepts += 0.5;
      }
    }
  }

  return Math.min(1, Math.max(0, matchedConcepts / totalConcepts));
}

function computeContextMatchScore(element, parsedGoal, pageContext) {
  const contextText = getElementContextText(element);
  const keywords = parsedGoal.keywords || [];
  if (keywords.length === 0) return 0;

  let score = 0;
  if (contextText) {
    let matched = 0;
    for (const kw of keywords) {
      if (matchKeywordInText(kw, contextText) > 0) {
        matched += 1;
        continue;
      }
      const groups = getSynonymGroupsForKeyword(kw);
      const synMatched = groups.some((group) =>
        group.some((term) => containsWholeWord(contextText, term))
      );
      if (synMatched) matched += 0.7;
    }
    score = matched / keywords.length;
  }

  // Minor reinforcement if page title itself aligns and element has context
  if (score > 0 && pageContext && typeof pageContext.title === 'string') {
    const titleLower = normalizeText(pageContext.title);
    if (keywords.some((kw) => containsWholeWord(titleLower, kw))) {
      score = Math.min(1, score + 0.1);
    }
  }

  return Math.min(1, Math.max(0, score));
}

function isLinkOrButton(element) {
  if (!element || typeof element !== 'object') return false;
  const tag = normalizeText(element.tagName || element.tag || '');
  const role = normalizeText(element.role || '');
  const type = normalizeText(element.type || '');

  if (tag === 'a' || role === 'link') return true;
  if (tag === 'button' || role === 'button') return true;
  if (tag === 'input' && ['submit', 'button', 'reset', 'image'].includes(type)) return true;
  return false;
}

function computeElementTypeScore(element, textScore, semanticScore) {
  if (textScore <= 0 && semanticScore <= 0) return 0;
  if (isLinkOrButton(element)) return 1.0;

  const tag = normalizeText(element.tagName || element.tag || '');
  const role = normalizeText(element.role || '');
  if (
    ['input', 'select', 'textarea'].includes(tag) ||
    ['menuitem', 'tab', 'option', 'checkbox', 'radio'].includes(role)
  ) {
    return 0.7;
  }
  return 0.2;
}

function computeHrefRelevanceScore(element, parsedGoal) {
  const rawHref = element && (element.href || element.url || element.action);
  if (typeof rawHref !== 'string' || !rawHref.trim()) return 0;

  const trimmed = rawHref.trim();
  if (trimmed === '#' || trimmed.toLowerCase().startsWith('javascript:')) return 0;

  let pathAndQuery = trimmed;
  try {
    const parsed = new URL(trimmed, 'https://placeholder.local');
    pathAndQuery = `${parsed.pathname} ${parsed.search} ${parsed.hash}`;
  } catch {
    pathAndQuery = trimmed;
  }

  const urlTokens = tokenize(pathAndQuery);
  if (urlTokens.length === 0) return 0;
  const urlJoined = urlTokens.join(' ');
  const keywords = parsedGoal.keywords || [];
  if (keywords.length === 0) return 0;

  let matched = 0;
  for (const kw of keywords) {
    if (urlTokens.includes(kw) || urlJoined.includes(kw)) {
      matched += 1;
      continue;
    }
    const groups = getSynonymGroupsForKeyword(kw);
    const synMatched = groups.some((group) =>
      group.some((term) => !term.includes(' ') && urlTokens.includes(term))
    );
    if (synMatched) matched += 0.6;
  }

  return Math.min(1, matched / keywords.length);
}

function computePositionProminenceScore(element) {
  if (!element || typeof element !== 'object') return 0.5;

  if (element.visible === false || element.isVisible === false) {
    return 0;
  }

  let score = 0;
  let hasGeometry = false;

  if (element.inViewport === true || element.isInViewport === true) {
    score += 0.4;
    hasGeometry = true;
  } else if (element.visible === true || element.isVisible === true) {
    score += 0.3;
    hasGeometry = true;
  }

  const rect = element.rect || element.boundingBox || element.position || element;
  const top = typeof rect.top === 'number' ? rect.top : typeof rect.y === 'number' ? rect.y : null;
  const width = typeof rect.width === 'number' ? rect.width : null;
  const height = typeof rect.height === 'number' ? rect.height : null;

  if (top !== null) {
    hasGeometry = true;
    if (top >= 0 && top <= 700) {
      score += 0.3;
    } else if (top > 700 && top <= 1600) {
      score += 0.15;
    } else if (top > 1600) {
      score += 0.05;
    }
  }

  if (width !== null && height !== null) {
    hasGeometry = true;
    const area = width * height;
    if (width >= 40 && height >= 20 && area >= 1200) {
      score += 0.3;
    } else if (area > 0) {
      score += 0.15;
    }
  }

  if (!hasGeometry) {
    return 0.5;
  }

  return Math.min(1, Math.max(0, score));
}

function buildScoredBreakdown(element, parsedGoal, pageContext) {
  const textScore = computeTextMatchScore(element, parsedGoal);
  const semanticScore = computeSemanticMatchScore(element, parsedGoal);
  const contextScore = computeContextMatchScore(element, parsedGoal, pageContext);
  const typeScore = computeElementTypeScore(element, textScore, semanticScore);
  const hrefScore = computeHrefRelevanceScore(element, parsedGoal);
  const positionScore = computePositionProminenceScore(element);

  const total =
    textScore * SCORE_WEIGHTS.text +
    semanticScore * SCORE_WEIGHTS.semantic +
    contextScore * SCORE_WEIGHTS.context +
    typeScore * SCORE_WEIGHTS.elementType +
    hrefScore * SCORE_WEIGHTS.href +
    positionScore * SCORE_WEIGHTS.position;

  return {
    total: Math.min(1, Math.max(0, total)),
    components: {
      textScore,
      semanticScore,
      contextScore,
      typeScore,
      hrefScore,
      positionScore
    }
  };
}

function isNegatedMatch(text, matchIndex) {
  const prefixStart = Math.max(0, matchIndex - 32);
  const prefix = text.slice(prefixStart, matchIndex);
  return NEGATION_PREFIX_RE.test(prefix);
}

function findCompletionPhraseInText(text, goalTokensSet) {
  const normalized = normalizeText(text);
  if (!normalized) return null;

  for (const phrase of COMPLETION_PHRASES) {
    const idx = normalized.indexOf(phrase);
    if (idx !== -1 && !isNegatedMatch(normalized, idx)) {
      return phrase;
    }
  }

  for (const word of COMPLETION_SINGLE_WORDS) {
    // Skip single completion words if the user's goal explicitly searches for them
    if (goalTokensSet.has(word)) continue;
    const regex = new RegExp(`(?:^|[^a-z0-9])${word}(?:$|[^a-z0-9])`, 'i');
    const match = regex.exec(normalized);
    if (match && !isNegatedMatch(normalized, match.index)) {
      return word;
    }
  }

  return null;
}

function roundScore(value) {
  return Math.round(value * 1000) / 1000;
}

export class PointFlowAIReasoner {
  /**
   * Main entry point: analyzes the current page and interactive elements for a user goal.
   *
   * @param {string} goal - User's natural language goal.
   * @param {Object} pageContext - Metadata about the current page (url, title, text, headings, etc.).
   * @param {Array<Object>} elements - Extracted interactive/visible elements from the page.
   * @returns {{ type: 'single'|'multiple'|'none'|'completed', result: Object }}
   */
  static analyzePageForGoal(goal, pageContext = {}, elements = []) {
    const completion = PointFlowAIReasoner.detectCompletionIndicators(pageContext, elements, goal);
    if (completion.completed) {
      return {
        type: 'completed',
        result: {
          message: completion.message
        }
      };
    }

    if (typeof goal !== 'string' || !goal.trim()) {
      return {
        type: 'none',
        result: {
          message: 'Please provide a goal so I can help you find the right action on this page.'
        }
      };
    }

    if (!Array.isArray(elements) || elements.length === 0) {
      return {
        type: 'none',
        result: {
          message: 'No interactive elements were found on this page to match your goal.'
        }
      };
    }

    const parsedGoal = PointFlowAIReasoner.parseGoal(goal);
    if (parsedGoal.keywords.length === 0) {
      return {
        type: 'none',
        result: {
          message: 'Could not extract actionable keywords from your goal. Try describing what you want to do.'
        }
      };
    }

    const scoredElements = elements.map((element, idx) => {
      const elementIndex =
        element && typeof element.index === 'number' ? element.index : idx;
      const score = PointFlowAIReasoner.scoreElement(element, parsedGoal, pageContext);
      return {
        element,
        elementIndex,
        score,
        parsedGoal
      };
    });

    return PointFlowAIReasoner.applyDecisionLogic(scoredElements);
  }

  /**
   * Parses a natural language goal into keywords, action verbs, object nouns, and full goal.
   *
   * @param {string} goalText
   * @returns {{ keywords: string[], actionVerbs: string[], objectNouns: string[], fullGoal: string }}
   */
  static parseGoal(goalText) {
    const fullGoal = typeof goalText === 'string' ? goalText.trim() : '';
    if (!fullGoal) {
      return { keywords: [], actionVerbs: [], objectNouns: [], fullGoal: '' };
    }

    const rawTokens = tokenize(fullGoal);
    const keywords = [];
    const actionVerbs = [];
    const objectNouns = [];
    const seenKeywords = new Set();
    const seenVerbs = new Set();
    const seenNouns = new Set();

    for (let i = 0; i < rawTokens.length; i++) {
      let token = rawTokens[i];
      if (STOP_WORDS.has(token)) continue;

      // Normalize "log in" -> "login"
      if (token === 'log' && rawTokens[i + 1] === 'in') {
        token = 'login';
        i += 1;
      }

      const baseVerb = ACTION_VERBS.has(token)
        ? token
        : VERB_INFLECTIONS[token] || null;

      if (baseVerb) {
        if (!seenVerbs.has(baseVerb)) {
          seenVerbs.add(baseVerb);
          actionVerbs.push(baseVerb);
        }
        if (!seenKeywords.has(baseVerb)) {
          seenKeywords.add(baseVerb);
          keywords.push(baseVerb);
        }
      } else {
        if (!seenKeywords.has(token)) {
          seenKeywords.add(token);
          keywords.push(token);
        }
        if (!seenNouns.has(token)) {
          seenNouns.add(token);
          objectNouns.push(token);
        }
      }
    }

    return {
      keywords,
      actionVerbs,
      objectNouns,
      fullGoal
    };
  }

  /**
   * Scores an element between 0 and 1 against a parsed goal and page context.
   *
   * Weights:
   * - Text matching: 0.35
   * - Semantic matching: 0.25
   * - Context matching: 0.15
   * - Element type bonus: 0.10
   * - Href relevance: 0.10
   * - Position/prominence: 0.05
   *
   * @param {Object} element
   * @param {Object|string} parsedGoal
   * @param {Object} [pageContext]
   * @returns {number}
   */
  static scoreElement(element, parsedGoal, pageContext = {}) {
    if (!element || typeof element !== 'object') return 0;
    const normalizedGoal =
      typeof parsedGoal === 'string'
        ? PointFlowAIReasoner.parseGoal(parsedGoal)
        : parsedGoal || { keywords: [], actionVerbs: [], objectNouns: [], fullGoal: '' };

    if (!normalizedGoal.keywords || normalizedGoal.keywords.length === 0) {
      return 0;
    }

    const { total } = buildScoredBreakdown(element, normalizedGoal, pageContext);
    return roundScore(total);
  }

  /**
   * Applies decision thresholds to scored elements to determine the recommendation type.
   *
   * Rules:
   * - Completion indicator text (`success` / `confirmed` / `submitted`) -> 'completed'
   * - `top < 0.3` (or empty) -> 'none'
   * - `top > 0.6` AND `>= 1.5x` second score -> 'single'
   * - Top 2-4 within `0.15` of top AND all `> 0.4` -> 'multiple' (max 4)
   *
   * @param {Array<Object>} scoredElements
   * @returns {{ type: 'single'|'multiple'|'none'|'completed', result: Object }}
   */
  static applyDecisionLogic(scoredElements) {
    if (!Array.isArray(scoredElements) || scoredElements.length === 0) {
      return {
        type: 'none',
        result: {
          message: 'No matching elements were found on this page for your goal.'
        }
      };
    }

    const normalized = scoredElements.map((item, idx) => ({
      element: item.element || item,
      elementIndex:
        typeof item.elementIndex === 'number'
          ? item.elementIndex
          : typeof item.index === 'number'
            ? item.index
            : idx,
      score: typeof item.score === 'number' ? item.score : 0,
      parsedGoal: item.parsedGoal || null
    }));

    // Check for explicit completion indicators in scored elements when called directly
    const rawGoalTokens = normalized[0].parsedGoal
      ? tokenize(normalized[0].parsedGoal.fullGoal || '')
      : [];
    const goalTokensSet = new Set([
      ...(normalized[0].parsedGoal ? normalized[0].parsedGoal.keywords : []),
      ...rawGoalTokens
    ]);
    for (const item of normalized) {
      const tag = normalizeText(item.element.tagName || item.element.tag || '');
      const role = normalizeText(item.element.role || '');
      const isActionButton =
        (tag === 'button' || role === 'button' || tag === 'a') &&
        !['alert', 'status'].includes(role);
      const label = getElementLabel(item.element);
      if (label && !isActionButton) {
        const matched = findCompletionPhraseInText(label, goalTokensSet);
        if (matched) {
          return {
            type: 'completed',
            result: {
              message: `This task appears to be completed ("${label}").`
            }
          };
        }
      }
    }

    const sorted = [...normalized].sort((a, b) => b.score - a.score);
    const top = sorted[0];
    const second = sorted[1] || null;

    if (top.score < 0.3) {
      return {
        type: 'none',
        result: {
          message: 'No relevant elements on this page match your goal closely enough.'
        }
      };
    }

    const parsedGoal = top.parsedGoal || { keywords: [], actionVerbs: [], objectNouns: [], fullGoal: '' };

    // Single high-confidence match: top > 0.6 AND >= 1.5x higher than second
    if (top.score > 0.6 && (!second || second.score === 0 || top.score >= second.score * 1.5)) {
      return {
        type: 'single',
        result: {
          elementIndex: top.elementIndex,
          instruction: PointFlowAIReasoner.generateInstruction(top.element, parsedGoal),
          reason: PointFlowAIReasoner.generateReason(top.element, parsedGoal, top.score),
          confidence: roundScore(top.score)
        }
      };
    }

    // Multiple close candidates: top 2-4 within 0.15 of top and all > 0.4
    const closeCandidates = sorted
      .filter((item) => item.score > 0.4 && top.score - item.score <= 0.15)
      .slice(0, 4);

    if (closeCandidates.length >= 2) {
      return {
        type: 'multiple',
        result: {
          choices: closeCandidates.map((item) => {
            const label = getElementLabel(item.element) || `Element #${item.elementIndex}`;
            return {
              elementIndex: item.elementIndex,
              title: label,
              description: PointFlowAIReasoner.generateReason(
                item.element,
                item.parsedGoal || parsedGoal,
                item.score
              ),
              confidence: roundScore(item.score)
            };
          })
        }
      };
    }

    // Fallback for intermediate scores (>= 0.3) not forming a multiple tie
    return {
      type: 'single',
      result: {
        elementIndex: top.elementIndex,
        instruction: PointFlowAIReasoner.generateInstruction(top.element, parsedGoal),
        reason: PointFlowAIReasoner.generateReason(top.element, parsedGoal, top.score),
        confidence: roundScore(top.score)
      }
    };
  }

  /**
   * Generates a natural-language action instruction for a target element.
   *
   * @param {Object} element
   * @param {Object} parsedGoal
   * @returns {string}
   */
  static generateInstruction(element, parsedGoal = {}) {
    if (!element || typeof element !== 'object') {
      return 'Interact with the highlighted element to continue.';
    }

    const tag = normalizeText(element.tagName || element.tag || '');
    const role = normalizeText(element.role || '');
    const type = normalizeText(element.type || '');
    const label = getElementLabel(element);
    const goalPhrase =
      parsedGoal && Array.isArray(parsedGoal.objectNouns) && parsedGoal.objectNouns.length > 0
        ? parsedGoal.objectNouns.join(' ')
        : parsedGoal && parsedGoal.fullGoal
          ? parsedGoal.fullGoal
          : '';

    const genericLabels = new Set([
      'click here', 'here', 'submit', 'next', 'continue', 'go', 'apply', 'more', 'learn more', 'open'
    ]);
    const isGenericLabel = !label || genericLabels.has(label.toLowerCase());

    if (tag === 'a' || role === 'link') {
      const targetDesc = !isGenericLabel
        ? label
        : goalPhrase || 'requested';
      return `Click this link to go to the ${targetDesc} page`;
    }

    if (tag === 'button' || role === 'button' || (tag === 'input' && ['submit', 'button', 'reset', 'image'].includes(type))) {
      if (!isGenericLabel) {
        return `Click the "${label}" button${goalPhrase ? ` for ${goalPhrase}` : ''}`;
      }
      return goalPhrase
        ? `Click the "${label || 'Submit'}" button to ${parsedGoal.actionVerbs?.[0] || 'proceed with'} ${goalPhrase}`
        : `Click this button to proceed`;
    }

    if (tag === 'select') {
      return `Choose an option from the ${label || goalPhrase || 'dropdown'} menu`;
    }

    if (tag === 'textarea' || tag === 'input') {
      if (type === 'file') {
        return `Select a file in the ${label || goalPhrase || 'upload'} field`;
      }
      if (type === 'checkbox' || type === 'radio') {
        return `Select the "${label || goalPhrase || 'relevant'}" option`;
      }
      return `Enter your ${label || goalPhrase || 'information'} in this field`;
    }

    return label
      ? `Click "${label}" to continue${goalPhrase ? ` with ${goalPhrase}` : ''}`
      : 'Click this element to continue';
  }

  /**
   * Generates a brief explanation of why the element matched the user's goal.
   *
   * @param {Object} element
   * @param {Object} parsedGoal
   * @param {number} score
   * @returns {string}
   */
  static generateReason(element, parsedGoal = {}, score = 0) {
    const normalizedGoal =
      typeof parsedGoal === 'string'
        ? PointFlowAIReasoner.parseGoal(parsedGoal)
        : parsedGoal || { keywords: [], actionVerbs: [], objectNouns: [], fullGoal: '' };

    const keywords = normalizedGoal.keywords || [];
    const fields = getElementTextFields(element);
    const contextText = getElementContextText(element);
    const href = element && (element.href || element.url || '');

    const matchedKeywords = [];
    const matchedSynonyms = [];

    for (const kw of keywords) {
      if (fields.some((f) => matchKeywordInText(kw, f) > 0)) {
        matchedKeywords.push(kw);
      } else {
        const groups = getSynonymGroupsForKeyword(kw);
        const foundSyn = groups.some((group) =>
          group.some((term) => fields.some((f) => containsWholeWord(f, term)))
        );
        if (foundSyn) matchedSynonyms.push(kw);
      }
    }

    const signals = [];
    if (matchedKeywords.length > 0) {
      signals.push(`matches keywords (${matchedKeywords.join(', ')})`);
    }
    if (matchedSynonyms.length > 0) {
      signals.push(`relates semantically to (${matchedSynonyms.join(', ')})`);
    }
    if (contextText && keywords.some((kw) => matchKeywordInText(kw, contextText) > 0)) {
      signals.push('appears in a relevant section');
    }
    if (typeof href === 'string' && href && !href.startsWith('#') && !href.startsWith('javascript:')) {
      const urlTokens = tokenize(href);
      if (keywords.some((kw) => urlTokens.includes(kw))) {
        signals.push('has a matching destination URL');
      }
    }

    const pct = Math.round(Math.min(1, Math.max(0, score)) * 100);
    if (signals.length === 0) {
      return `Identified as the closest available match on the page (${pct}% confidence).`;
    }

    const summary = signals.join(' and ');
    return `This element ${summary} (${pct}% confidence).`;
  }

  /**
   * Checks page context and elements for completion or success indicators.
   *
   * @param {Object} pageContext
   * @param {Array<Object>} elements
   * @param {string} [goal]
   * @returns {{ completed: boolean, message: string, indicators: string[] }}
   */
  static detectCompletionIndicators(pageContext = {}, elements = [], goal = '') {
    const parsedGoal = PointFlowAIReasoner.parseGoal(goal || '');
    const goalTokensSet = new Set([
      ...parsedGoal.keywords,
      ...tokenize(typeof goal === 'string' ? goal : '')
    ]);
    const indicators = [];

    const ctx = pageContext && typeof pageContext === 'object' ? pageContext : {};

    // 1. Check page URL for strong completion paths
    if (typeof ctx.url === 'string' && ctx.url.trim()) {
      const urlLower = ctx.url.toLowerCase();
      const urlCompletionPatterns = ['/thank-you', '/thankyou', '/confirmation', '/order-confirmed', '/success'];
      for (const pattern of urlCompletionPatterns) {
        if (urlLower.includes(pattern)) {
          indicators.push(`URL indicator (${pattern})`);
          break;
        }
      }
    }

    // 2. Check page title, text, headings, and status messages
    const contextStrings = [];
    if (typeof ctx.title === 'string') contextStrings.push(ctx.title);
    if (typeof ctx.text === 'string') contextStrings.push(ctx.text);
    if (typeof ctx.bodyText === 'string') contextStrings.push(ctx.bodyText);
    if (typeof ctx.pageText === 'string') contextStrings.push(ctx.pageText);
    if (typeof ctx.summary === 'string') contextStrings.push(ctx.summary);

    const listFields = [ctx.headings, ctx.alerts, ctx.messages, ctx.statusMessages];
    for (const list of listFields) {
      if (Array.isArray(list)) {
        for (const item of list) {
          if (typeof item === 'string') contextStrings.push(item);
          else if (item && typeof item.text === 'string') contextStrings.push(item.text);
        }
      }
    }

    for (const str of contextStrings) {
      const match = findCompletionPhraseInText(str, goalTokensSet);
      if (match) {
        indicators.push(match);
      }
    }

    // 3. Check non-action / status elements for success messages
    if (Array.isArray(elements)) {
      for (const el of elements) {
        if (!el || typeof el !== 'object') continue;
        const tag = normalizeText(el.tagName || el.tag || '');
        const role = normalizeText(el.role || '');
        const isInteractiveNav =
          (tag === 'a' || tag === 'button' || role === 'button' || role === 'link') &&
          !['alert', 'status'].includes(role);
        if (isInteractiveNav) continue;

        const texts = [el.text, el.ariaLabel, el.headingContext, el.sectionContext].filter(
          (t) => typeof t === 'string' && t.trim()
        );
        for (const t of texts) {
          const match = findCompletionPhraseInText(t, goalTokensSet);
          if (match) {
            indicators.push(match);
          }
        }
      }
    }

    const uniqueIndicators = [...new Set(indicators)];
    if (uniqueIndicators.length > 0) {
      return {
        completed: true,
        message: `Task appears to be completed! Detected confirmation on the page (${uniqueIndicators.slice(0, 2).join(', ')}).`,
        indicators: uniqueIndicators
      };
    }

    return {
      completed: false,
      message: '',
      indicators: []
    };
  }
}

/* ============================================================================
 * FUTURE GEMINI API INTEGRATION (Placeholder / Reference)
 * ============================================================================
 *
 * When upgrading PointFlowAIReasoner to call the Gemini API for complex pages,
 * keep the local heuristic engine as an instant zero-latency fallback or
 * pre-filter (sending only the top-K scored elements to minimize token usage).
 *
 * Example integration:
 *
 * const GEMINI_API_ENDPOINT =
 *   'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';
 *
 * async function analyzeWithGemini(goal, pageContext, elements, apiKey) {
 *   // 1. Pre-filter with local heuristic to keep prompt compact (e.g., top 25 elements)
 *   const parsedGoal = PointFlowAIReasoner.parseGoal(goal);
 *   const topCandidates = elements
 *     .map((el, idx) => ({
 *       index: typeof el.index === 'number' ? el.index : idx,
 *       element: el,
 *       heuristicScore: PointFlowAIReasoner.scoreElement(el, parsedGoal, pageContext)
 *     }))
 *     .sort((a, b) => b.heuristicScore - a.heuristicScore)
 *     .slice(0, 25);
 *
 *   const prompt = [
 *     `User Goal: "${goal}"`,
 *     `Page Title: "${pageContext?.title || ''}"`,
 *     `Page URL: "${pageContext?.url || ''}"`,
 *     `Candidate Elements: ${JSON.stringify(topCandidates.map((c) => ({
 *       elementIndex: c.index,
 *       tag: c.element.tagName || c.element.tag,
 *       text: c.element.text,
 *       ariaLabel: c.element.ariaLabel,
 *       href: c.element.href,
 *       headingContext: c.element.headingContext
 *     })))}`,
 *     `Respond with JSON matching: { "type": "single"|"multiple"|"none"|"completed", "result": ... }`
 *   ].join('\n');
 *
 *   const response = await fetch(`${GEMINI_API_ENDPOINT}?key=${encodeURIComponent(apiKey)}`, {
 *     method: 'POST',
 *     headers: { 'Content-Type': 'application/json' },
 *     body: JSON.stringify({
 *       contents: [{ parts: [{ text: prompt }] }],
 *       generationConfig: {
 *         responseMimeType: 'application/json',
 *         temperature: 0.1
 *       }
 *     })
 *   });
 *
 *   if (!response.ok) {
 *     // Fall back to deterministic local reasoning on API error
 *     return PointFlowAIReasoner.analyzePageForGoal(goal, pageContext, elements);
 *   }
 *
 *   const data = await response.json();
 *   const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
 *   return rawText
 *     ? JSON.parse(rawText)
 *     : PointFlowAIReasoner.analyzePageForGoal(goal, pageContext, elements);
 * }
 */
