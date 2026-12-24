// Reads the fine print of a "remote" job posting.
// Plain code, no model and no network: the same text always gives the same findings,
// and every finding quotes the sentence it came from. Works in a browser and in Node.
import { Geo } from "./geo.js";
import { Zones } from "./zones.js";

/**
 * Finds what a job posting really asks of a remote worker: where they may live, which
 * hours they must keep, when they must show up in person, how they are engaged, what
 * right to work and which languages they need, and whose equipment they use.
 */
export class Scanner {
  static VERSION = "1.0.0";

  /**
   * The shortest and longest posting text the scanner reads, in characters.
   */
  static MIN_TEXT = 40;
  static MAX_TEXT = 20000;

  /**
   * The most findings one scan returns, and the longest quote.
   */
  static MAX_FINDINGS = 40;
  static QUOTE = 260;

  /**
   * What each category means, in the order the page shows them.
   */
  static CATEGORIES = [
    {key: "location", label: "Where you may live"},
    {key: "timezone", label: "Hours and time zones"},
    {key: "in_person", label: "Showing up in person"},
    {key: "engagement", label: "Employee or contractor"},
    {key: "authorization", label: "Right to work"},
    {key: "language", label: "Languages"},
    {key: "equipment", label: "Equipment"},
    {key: "schedule", label: "On call and shifts"},
    {key: "pay", label: "Pay by location"},
  ];

  /**
   * What a scan of the text cannot show.
   */
  static TIPS = [
    "The scan reads only the text you gave it. Application forms often ask for your country or work permit even when the text does not, so look at the form too.",
    "A finding quotes the posting; it is not legal, tax or immigration advice.",
  ];

  static LANGUAGE_NAMES = {
    en: "English",
    ja: "Japanese",
    zh: "Chinese",
    de: "German",
    es: "Spanish",
  };

  /**
   * Words that stop a sentence from being split after their full stop.
   */
  static ABBREVIATION = /(?:\b[A-Za-z]|\b(?:U\.S|U\.K|U\.S\.A|e\.g|i\.e|Inc|Ltd|Co|Corp|etc|approx|min|max|vs|No|St|Mr|Ms|Mrs|Dr|a\.m|p\.m|z\.B|bzw|ca|inkl|p\.\s?ej))$/;

  static NUMBER_WORDS = {
    one: 1, two: 2, three: 3, four: 4, five: 5, once: 1, twice: 2,
    "一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "両": 2, "两": 2, "兩": 2,
    ein: 1, eine: 1, einen: 1, zwei: 2, drei: 3, vier: 4, "fünf": 5,
    un: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5,
  };

  static WORLD_LANGUAGES = "English|Japanese|German|Spanish|French|Mandarin|Chinese|Cantonese|Korean|Portuguese|Italian|Dutch|Thai|Vietnamese|Arabic|Hindi|Russian|Polish|Turkish|Indonesian|Hebrew|Swedish|Ukrainian";

  static LEVEL_WORDS = [
    [/native|mother tongue|bilingual|ネイティブ|母語|母语|muttersprach|nativo|bilingüe|\bC2\b/i, "native"],
    [/fluen|flüssig|fließend|verhandlungssicher|流暢|流利|堪能|fluido|\bC1\b|N1\b/i, "fluent"],
    [/business|professional|proficien|advanced|working proficiency|ビジネス|工作语言|熟练|sehr gut|avanzado|\bB2\b|N2\b/i, "business"],
    [/conversational|basic|intermediate|日常会話|日常会话|grundkenntnisse|intermedio|\bB1\b/i, "conversational"],
  ];

  /**
   * Scan a posting.
   *
   * :param text: The posting's text.
   * :param options: Optional {label, title}. The label is the location line a job board
   *   shows above the text, such as "Remote - Worldwide".
   * :return: {ok: true, ...} with the findings, or {ok: false, reason, field}.
   */
  static scan(text, options = {}) {
    if (typeof text !== "string") {
      return {ok: false, field: "text", reason: "The posting text is missing."};
    }
    const clean = Scanner.plain(text);
    if (clean.trim().length < Scanner.MIN_TEXT) {
      return {ok: false, field: "text", reason: `Paste the posting's text first: at least ${Scanner.MIN_TEXT} characters.`};
    }
    if (clean.length > Scanner.MAX_TEXT) {
      return {ok: false, field: "text", reason: `The text is ${clean.length} characters long. Paste at most ${Scanner.MAX_TEXT}: the part about location, hours and requirements is enough.`};
    }
    const label = Scanner.oneLine(options.label, 160);
    const title = Scanner.oneLine(options.title, 160);
    const language = Scanner.language(clean);
    const segments = Scanner.segments(clean);
    const findings = [];
    const claims = [];
    for (const segment of segments) {
      const norm = segment.text.normalize("NFKC");
      Scanner.claims(norm, segment, claims);
      for (const rule of Scanner.RULES) {
        rule(norm, segment, findings, clean);
      }
    }
    const labelScope = Scanner.labelScope(label);
    if (labelScope.scope === "places" && !findings.some(Scanner.namesPlaces)) {
      // "Remote - Germany" names a place and the text says no more about it.
      findings.push({
        category: "location",
        kind: "label_places",
        severity: "condition",
        summary: `The location line names: ${Scanner.places(labelScope.places)}. A remote job listed under a place is often open only to people who live there.`,
        quote: label,
        line: 0,
        places: labelScope.places,
      });
    }
    const unique = Scanner.unique(findings);
    let number = 0;
    for (const finding of unique) {
      number += 1;
      finding.id = `f${number}`;
    }
    const scope = Scanner.scope(labelScope, claims, unique);
    const counts = Scanner.counts(unique);
    return {
      ok: true,
      scanner: Scanner.VERSION,
      title: title,
      label: label,
      language: language,
      languageName: Scanner.LANGUAGE_NAMES[language],
      characters: clean.length,
      sentences: segments.length,
      scope: scope,
      claims: claims.slice(0, 6),
      findings: unique,
      counts: counts,
      notMentioned: Scanner.notMentioned(unique),
      questions: Scanner.questions(unique, scope),
      tips: Scanner.TIPS,
      truncated: findings.length > unique.length && unique.length === Scanner.MAX_FINDINGS,
    };
  }

  /**
   * Turn pasted HTML into plain text, and tidy line ends. Text that has no tags is kept
   * as it is.
   */
  static plain(text) {
    let out = text.replace(/\r\n?/g, "\n");
    if (/<\/?(?:p|br|li|ul|ol|div|h[1-6]|strong|span|em|b)\b[^>]*>/i.test(out)) {
      out = out
        .replace(/<(?:br|\/p|\/li|\/div|\/h[1-6]|\/tr)\b[^>]*>/gi, "\n")
        .replace(/<li\b[^>]*>/gi, "- ")
        .replace(/<[^>]+>/g, "")
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&rsquo;|&apos;/g, "'");
    }
    return out.replace(/[ \t\u00a0]+/g, " ").replace(/\n{3,}/g, "\n\n");
  }

  static oneLine(value, most) {
    if (typeof value !== "string") {
      return "";
    }
    return value.replace(/\s+/g, " ").trim().slice(0, most);
  }

  /**
   * Guess the posting's main language from its letters and a few common words.
   */
  static language(text) {
    const kana = (text.match(/[\u3040-\u30ff]/g) || []).length;
    const han = (text.match(/[\u4e00-\u9fff]/g) || []).length;
    const letters = (text.match(/\p{L}/gu) || []).length || 1;
    if (kana > 8 && (kana + han) / letters > 0.2) {
      return "ja";
    }
    if (han > 12 && han / letters > 0.2) {
      return "zh";
    }
    const lower = ` ${text.toLowerCase()} `;
    const german = (lower.match(/\s(?:und|der|die|das|wir|mit|für|oder|sie|ist|eine[nr]?|nicht|bei|sowie)\s/g) || []).length;
    const spanish = (lower.match(/\s(?:el|la|los|las|de|que|para|con|una?|del|por|nuestro|buscamos|somos)\s/g) || []).length;
    const english = (lower.match(/\s(?:the|and|you|with|for|our|are|will|to|of|in|we)\s/g) || []).length;
    if (german > english && german >= spanish && german > 3) {
      return "de";
    }
    if (spanish > english && spanish > german && spanish > 3) {
      return "es";
    }
    return "en";
  }

  /**
   * Cut the text into sentences, keeping each one's line number.
   *
   * :return: [{text, line}] with no empty entries.
   */
  static segments(text) {
    const out = [];
    let line = 0;
    for (const raw of text.split("\n")) {
      line += 1;
      const trimmed = raw.trim();
      if (!trimmed) {
        continue;
      }
      let start = 0;
      const breaks = /([.!?])\s+(?=[\p{Lu}0-9"“(\[])|[。！？]+/gu;
      for (const match of trimmed.matchAll(breaks)) {
        const end = match.index + match[0].trimEnd().length;
        if (match[1] === "." && Scanner.ABBREVIATION.test(trimmed.slice(Math.max(0, match.index - 8), match.index))) {
          continue;
        }
        Scanner.pushSegment(out, trimmed.slice(start, end), line);
        start = end;
      }
      Scanner.pushSegment(out, trimmed.slice(start), line);
    }
    return out;
  }

  static pushSegment(out, text, line) {
    const clean = text.replace(/^[\s\-–—*•·●▪■□◆◇・○※>]+/, "").trim();
    if (clean.length >= 2) {
      out.push({text: clean, line: line});
    }
  }

  /**
   * Add a finding for a sentence.
   */
  static add(findings, segment, norm, at, category, kind, severity, summary, data = {}) {
    findings.push({
      id: "",
      category: category,
      kind: kind,
      severity: severity,
      summary: summary,
      quote: Scanner.quote(segment.text, norm, at),
      line: segment.line,
      ...data,
    });
  }

  /**
   * Give the sentence as the quote, or the part around the match when it is long.
   */
  static quote(text, norm, at) {
    if (text.length <= Scanner.QUOTE) {
      return text;
    }
    const centre = Math.min(text.length, Math.max(0, Math.round((at || 0) * text.length / Math.max(1, norm.length))));
    let from = Math.max(0, centre - Math.floor(Scanner.QUOTE / 3));
    const to = Math.min(text.length, from + Scanner.QUOTE);
    from = Math.max(0, to - Scanner.QUOTE);
    return `${from > 0 ? "…" : ""}${text.slice(from, to).trim()}${to < text.length ? "…" : ""}`;
  }

  /**
   * Drop repeats, order the findings and keep at most MAX_FINDINGS.
   */
  static unique(findings) {
    const seen = new Set();
    const perKind = new Map();
    const out = [];
    for (const finding of findings) {
      const key = `${finding.category}|${finding.kind}|${finding.quote}|${finding.summary}`;
      // Two sentences that say the same thing give one finding, with the first as its quote.
      const sameKey = `${finding.category}|${finding.kind}|${finding.summary}`;
      const kindKey = `${finding.category}|${finding.kind}`;
      const count = perKind.get(kindKey) || 0;
      // Two sentences that limit residence to the same places give one finding.
      const placeKey = finding.kind === "residence_required" && finding.places && finding.places.length
        ? `residence|${finding.places.map(Scanner.placeCode).sort().join(",")}`
        : "";
      if (seen.has(key) || seen.has(sameKey) || (placeKey && seen.has(placeKey)) || count >= 4) {
        continue;
      }
      seen.add(key);
      seen.add(sameKey);
      if (placeKey) {
        seen.add(placeKey);
      }
      perKind.set(kindKey, count + 1);
      out.push(finding);
    }
    const order = new Map();
    Scanner.CATEGORIES.forEach(Scanner.rank.bind(null, order));
    const rank = {limit: 0, condition: 1, note: 2};
    out.sort(Scanner.compare.bind(null, order, rank));
    return out.slice(0, Scanner.MAX_FINDINGS);
  }

  static placeCode(place) {
    return place.code;
  }

  static rank(order, category, index) {
    order.set(category.key, index);
  }

  static compare(order, rank, a, b) {
    return order.get(a.category) - order.get(b.category)
      || rank[a.severity] - rank[b.severity]
      || a.line - b.line;
  }

  static counts(findings) {
    const counts = {limit: 0, condition: 0, note: 0};
    for (const finding of findings) {
      counts[finding.severity] += 1;
    }
    return counts;
  }

  static notMentioned(findings) {
    const present = new Set();
    for (const finding of findings) {
      present.add(finding.category);
    }
    const missing = [];
    for (const category of Scanner.CATEGORIES) {
      if (!present.has(category.key) && category.key !== "schedule" && category.key !== "pay") {
        missing.push(category.label);
      }
    }
    return missing;
  }

  static places(list) {
    const names = [];
    for (const place of list) {
      names.push(place.name);
    }
    return names.join(", ");
  }

  static number(word) {
    if (word === undefined || word === null) {
      return null;
    }
    const text = String(word).toLowerCase();
    if (/^\d+$/.test(text)) {
      return Number(text);
    }
    return Object.hasOwn(Scanner.NUMBER_WORDS, text) ? Scanner.NUMBER_WORDS[text] : null;
  }

  /**
   * Tell whether the words just before a match, or just after it, take it back:
   * "no travel required", "office attendance is optional".
   */
  static negated(norm, at, length) {
    const before = norm.slice(Math.max(0, at - 32), at);
    const after = norm.slice(at + length, at + length + 40);
    return /\b(?:no|not|never|without|isn't|aren't|won't|don't|doesn't|zero|kein(?:e|en)?|sin|nunca)\b[^.;:]{0,28}$/i.test(before)
      || /^[^.;:]{0,34}\b(?:is|are)?\s*(?:optional|not required|not necessary|never required|not expected|nicht erforderlich|no es necesari[oa])\b/i.test(after)
      || /(?:不要|なし|ありません|不問|无需|無需|不需要|不用)/.test(after.slice(0, 12));
  }

  // ---------------------------------------------------------------- remote claims

  /**
   * Note what the posting says about being remote.
   */
  static claims(norm, segment, claims) {
    const tests = [
      [/\b(?:work(?:ing)?\s+from\s+anywhere|anywhere\s+in\s+the\s+world|from\s+any\s+country|location[- ]independent|remote\s*[-–—(,:]?\s*(?:worldwide|global(?:ly)?|anywhere|international)|worldwide\s+remote|global(?:ly)?[- ]remote|(?:hire|hiring)\s+(?:globally|worldwide|internationally))\b/i, "worldwide"],
      [/\b(?:fully|100\s?%|completely|entirely)\s+remote\b|\bremote[- ]first\b|\ball[- ]remote\b|\bfully\s+distributed\b/i, "full"],
      [/世界中どこ|海外から(?:も|でも)?(?:参画|勤務|応募)|国内外(?:問わず|どこ)/, "worldwide"],
      [/フルリモート|完全リモート|完全在宅|フルリモ(?!ー)|全国どこ(?:から)?でも/, "full"],
      [/(?:リモート(?:ワーク|勤務)?|在宅(?:勤務|ワーク)?|テレワーク)(?:可|OK|相談可|併用)|一部リモート/, "partial"],
      [/全远程|完全远程|全職遠端|完全遠端|远程办公|遠端工作|居家办公|全球远程|远程岗位|可远程/, "full"],
      [/ortsunabhängig|\bweltweit\b|von\s+überall/i, "worldwide"],
      [/\b(?:vollständig|komplett|zu\s+100\s?%|100\s?%)\s+remote\b|deutschlandweit\s+remote/i, "full"],
      [/desde\s+cualquier\s+(?:lugar|parte|país)(?!\s+de\s+\p{Lu})(?:\s+del\s+mundo)?/iu, "worldwide"],
      [/\b(?:100\s?%|totalmente|completamente)\s+remoto\b|trabajo\s+remoto|teletrabajo/i, "full"],
    ];
    const strength = {partial: 1, full: 2, worldwide: 3};
    let best = null;
    for (const [pattern, scope] of tests) {
      const match = pattern.exec(norm);
      if (match) {
        const found = scope === "worldwide" || /全球/.test(match[0]) ? "worldwide" : scope;
        if (!best || strength[found] > strength[best.scope]) {
          best = {scope: found, at: match.index};
        }
      }
    }
    if (best) {
      claims.push({
        scope: best.scope,
        quote: Scanner.quote(segment.text, norm, best.at),
        line: segment.line,
      });
    }
  }

  /**
   * Read the location line a job board shows above the text.
   */
  static labelScope(label) {
    if (!label) {
      return {scope: "unstated", places: []};
    }
    const places = Geo.find(label);
    if (/worldwide|global|anywhere|international|weltweit|全球|世界中|cualquier/i.test(label)) {
      return {scope: "worldwide", places: places};
    }
    if (/hybrid|ハイブリッド|混合|híbrido/i.test(label)) {
      return {scope: "hybrid", places: places};
    }
    if (/remote|リモート|在宅|远程|遠端|remoto|teletrabajo|home\s?office|home[- ]based/i.test(label)) {
      return {scope: places.length ? "places" : "remote", places: places};
    }
    return {scope: places.length ? "onsite" : "unstated", places: places};
  }

  /**
   * Compare what the posting claims with what its text limits.
   *
   * :return: {says, tension, headline, summary, ...}. tension is "contradiction" when a
   *   job sold as remote from anywhere limits where you live or asks for office days,
   *   "fine_print" when a remote job asks for some attendance or fixed hours, and "none".
   */
  static scope(labelScope, claims, findings) {
    const strength = {partial: 1, full: 2, worldwide: 3};
    let claimed = 0;
    for (const claim of claims) {
      claimed = Math.max(claimed, strength[claim.scope]);
    }
    let says = labelScope.scope;
    if (labelScope.scope === "worldwide" || claimed === 3) {
      says = "worldwide";
    } else if (labelScope.scope === "hybrid" || labelScope.scope === "onsite") {
      says = labelScope.scope;
    } else if (claimed === 2) {
      says = "full";
    } else if (labelScope.scope === "places") {
      says = "places";
    } else if (claimed === 1 || labelScope.scope === "remote") {
      says = "remote";
    }
    const where = [];
    const presence = [];
    const hours = [];
    for (const finding of findings) {
      if (finding.category === "location" && finding.severity === "limit") {
        where.push(finding);
      }
      if (finding.category === "in_person" && finding.severity !== "note") {
        presence.push(finding);
      }
      if (finding.category === "timezone" && finding.severity !== "note") {
        hours.push(finding);
      }
    }
    const regular = presence.some(Scanner.recurring);
    let tension = "none";
    if ((says === "worldwide" && (where.length > 0 || regular)) || (says === "full" && regular)) {
      tension = "contradiction";
    } else if ((says === "worldwide" || says === "full" || says === "remote") && (where.length > 0 || presence.length > 0 || hours.length > 0)) {
      tension = "fine_print";
    }
    const parts = [];
    if (where.length) {
      parts.push(where[0].summary);
    }
    if (presence.length) {
      parts.push(presence[0].summary);
    }
    if (hours.length) {
      parts.push(hours[0].summary);
    }
    const saysText = {
      worldwide: "The posting presents the job as remote from anywhere.",
      full: "The posting presents the job as fully remote.",
      places: `The posting's location line names: ${Scanner.places(labelScope.places)}.`,
      remote: "The posting presents the job as remote.",
      hybrid: "The posting's location line says hybrid.",
      onsite: "The posting's location line names a place and does not say remote.",
      unstated: "The posting does not say plainly whether the job is remote.",
    }[says];
    const headline = {
      contradiction: "The headline and the fine print disagree.",
      fine_print: "Remote, with strings attached.",
      none: parts.length ? "What the text asks for." : "No strings found in the text.",
    }[tension];
    return {
      says: says,
      tension: tension,
      contradiction: tension === "contradiction",
      headline: headline,
      limited: where.length > 0,
      inPerson: presence.length > 0,
      hours: hours.length > 0,
      summary: parts.length
        ? `${saysText} Its text adds: ${parts.join(" ")}`
        : `${saysText} The scan found no limit on where you live, no office days and no fixed hours in the text.`,
    };
  }

  static recurring(finding) {
    return ["office_days", "hybrid", "onsite", "commute", "client_site", "monthly_days"].includes(finding.kind);
  }

  // ---------------------------------------------------------------- questions

  /**
   * List what the posting leaves open, as questions for the recruiter.
   */
  static questions(findings, scope) {
    const has = Scanner.hasFinding.bind(null, findings);
    const questions = [];
    const ask = Scanner.ask.bind(null, questions);
    if (!has("location")) {
      ask("location", "Which countries can you hire or contract in for this role? Are there any you cannot?",
        scope.says === "worldwide" ? "The posting says anywhere, but names no countries." : "The posting names no countries.");
    } else if (findings.some(Scanner.unreadPlace)) {
      ask("location", "Which countries or regions does the location requirement cover exactly?", "The text sets a location rule without a list that code could read.");
    }
    if (!has("timezone")) {
      ask("timezone", "Are there core hours or a required overlap with a time zone?", "The posting gives no hours or time zone.");
    } else if (findings.some(Scanner.vagueZone)) {
      ask("timezone", "Which hours exactly do you need covered, in which time zone, and on how many days?", "The posting names a time zone but no hours.");
    }
    if (!has("in_person")) {
      ask("in_person", "Is any in-person attendance expected, such as onboarding, team meetings or client visits? How often and where?", "The posting does not mention travel or office days.");
    } else if (findings.some(Scanner.vaguePresence)) {
      ask("in_person", "How often is in-person attendance needed, where, and who pays for the travel?", "The posting asks for attendance or travel without saying how often.");
    }
    if (!has("engagement")) {
      ask("engagement", "Is this an employment contract or a contractor agreement, and through which company or employer of record?", "The posting does not say how you would be engaged.");
    } else if (has("engagement", "employee") && !has("engagement", "contractor") && !has("engagement", "eor")) {
      ask("engagement", "If you have no entity in my country, can you engage me as a contractor or through an employer of record?", "The posting only speaks of employment.");
    }
    if (!has("authorization")) {
      ask("authorization", "Do I need the right to work in a particular country for this role?", "The posting does not mention work authorization.");
    }
    if (!has("equipment")) {
      ask("equipment", "Do I use my own computer, or do you ship equipment to my country?", "The posting does not mention equipment.");
    } else if (has("equipment", "company_equipment") && !has("equipment", "equipment_pickup")) {
      ask("equipment", "Can the company's equipment be shipped to my country, or must it be collected in person?", "The posting says the company provides equipment.");
    }
    if (has("pay", "pay_localized")) {
      ask("pay", "Which pay band applies to my location?", "The posting says pay depends on location.");
    }
    return questions;
  }

  static ask(questions, category, text, reason) {
    questions.push({category: category, text: text, reason: reason});
  }

  static hasFinding(findings, category, kind) {
    for (const finding of findings) {
      if (finding.category === category && (kind === undefined || finding.kind === kind)) {
        return true;
      }
    }
    return false;
  }

  static unreadPlace(finding) {
    return finding.category === "location" && finding.severity !== "note" && (!finding.places || finding.places.length === 0);
  }

  static vagueZone(finding) {
    return finding.category === "timezone" && finding.kind === "zone_named";
  }

  static vaguePresence(finding) {
    return finding.category === "in_person" && ["as_needed", "travel", "onsite", "hybrid"].includes(finding.kind) && !finding.count && !finding.percent;
  }

  // ---------------------------------------------------------------- location

  static locationRules(norm, segment, findings) {
    const add = Scanner.add.bind(null, findings, segment, norm);
    // English: you must live somewhere.
    const required = [
      /\b(?:must|need(?:s)?\s+to|have\s+to|has\s+to|required\s+to|should|expected\s+to)\s+(?:currently\s+|already\s+)?(?:be\s+)?(?:physically\s+)?(?:based|located|resid(?:e|ing|ent)|living|live|domiciled)\s+(?:and\s+\w+\s+)?(?:with)?in\b/i,
      /\b(?:only\s+)?(?:open|available|limited|restricted)\s+(?:only\s+|exclusively\s+)?to\s+(?:candidates|applicants|residents|people|those|individuals|talent|engineers|developers|contractors|freelancers)\b[^.]{0,40}?\b(?:in|within|from|of)\b/i,
      /\b(?:candidates|applicants|you)\s+(?:must|should|need\s+to|will\s+need\s+to)\s+(?:be\s+)?(?:a\s+)?(?:resident|residents|citizens?\s+or\s+residents?)\s+(?:of|in)\b/i,
      /\b(?:we\s+(?:are\s+)?(?:only|currently)\s+(?:able\s+to\s+)?(?:hir(?:e|ing)|accept(?:ing)?|consider(?:ing)?)|we\s+can\s+only\s+(?:hire|employ|accept|consider))\b[^.]{0,60}?\b(?:in|within|from)\b/i,
      /\b(?:based|located|residing|living)\s+in\s+(?:one\s+of\s+)?(?:the\s+following|these)\s+(?:countries|locations|regions|states|areas)\b/i,
      /\bresiden(?:ce|cy)\s+in\b[^.]{0,40}\b(?:is\s+)?(?:required|mandatory|a\s+must)\b/i,
      /\b(?:this\s+(?:role|position|job)\s+is|roles?\s+(?:is|are))\s+(?:only\s+)?(?:open|available)\s+(?:only\s+)?(?:in|within|to)\b/i,
    ];
    for (const pattern of required) {
      const match = pattern.exec(norm);
      if (match && !Scanner.negated(norm, match.index, 0)) {
        const places = Geo.find(norm.slice(match.index));
        if (!places.length && /\bhours?\s+(?:of|from)\b|time\s?zones?|\b(?:UTC|GMT)\b/i.test(norm)) {
          // "Must be located within 3 hours of CET" is a time zone rule, read below.
          continue;
        }
        const states = /\bstates\b/i.test(match[0]) || /\b(?:following|these)\s+(?:US\s+|U\.S\.\s+)?states\b/i.test(norm);
        if (states && !places.some(Scanner.isUnitedStates)) {
          places.unshift({kind: "country", code: "US", name: "United States"});
        }
        add(match.index, "location", "residence_required", "limit",
          places.length
            ? `Says you must live in: ${Scanner.places(places)}${states ? " (named states only)" : ""}.`
            : "Sets a rule on where you must live, but names no place that code could read.",
          {places: places});
        return;
      }
    }
    // "US-based candidates", "(US only)", "EU-based".
    const based = /(?<![\p{L}])((?:U\.S\.|US|USA|UK|EU|EEA|EMEA|APAC|LATAM|DACH)|[A-Z][a-z]+(?:\s[A-Z][a-z]+)?)[- ](?:based|residents?)\s+(?:candidates|applicants|only|engineers|developers|talent|individuals|contractors)|\(((?:U\.S\.|US|USA|UK|EU|EEA|EMEA|APAC|LATAM|DACH|Europe|Canada|Germany|Japan)(?:\s*(?:\/|,|&|and|or)\s*(?:U\.S\.|US|USA|UK|EU|EEA|EMEA|APAC|LATAM|DACH|Europe|Canada))*)\s+only\)|\b(?:candidates|applicants)\s+(?:based|located|residing)\s+in\s+(?:the\s+)?([A-Z][\w. ]{1,40}?)\s+only\b/u.exec(norm);
    if (based) {
      const places = Geo.find(based[0]);
      if (places.length) {
        add(based.index, "location", "residence_required", "limit", `Says you must live in: ${Scanner.places(places)}.`, {places: places});
        return;
      }
    }
    // "Remote within the United States", "work from anywhere in Europe".
    const within = /\bremote(?:ly)?\s+(?:work\s+)?(?:from\s+)?(?:with)?in\s+(?:the\s+)?(?=[A-Z])|\banywhere\s+(?:with)?in\s+(?:the\s+)?(?=[A-Z])|\bremote\s*[-–—(,:]\s*(?=[A-Z][\w. ]{1,30}\s+only\b)/.exec(norm);
    if (within) {
      const places = Geo.find(norm.slice(within.index, within.index + 120));
      if (places.length) {
        add(within.index, "location", "residence_required", "limit", `Says the job is remote only within: ${Scanner.places(places)}.`, {places: places});
        return;
      }
    }
    // Where the company can hire.
    const entities = /\b(?:where\s+we\s+have\s+(?:a\s+)?(?:legal\s+)?entit(?:y|ies)|countries\s+(?:where|in\s+which)\s+we\s+(?:can|are\s+able\s+to)\s+(?:hire|employ)|we\s+(?:currently\s+)?(?:hire|employ|have\s+entities)\s+in\s+(?:the\s+following|these)|eligible\s+(?:countries|locations)\s*:)/i.exec(norm);
    if (entities) {
      const places = Geo.find(norm);
      add(entities.index, "location", "hiring_countries", "limit",
        places.length
          ? `Hires only where the company has an entity: ${Scanner.places(places)}.`
          : "Hires only in countries where the company has an entity, without listing them here.",
        {places: places});
      return;
    }
    // Places the company cannot hire in.
    const excluded = /\b(?:cannot|can't|can\s+not|unable\s+to|not\s+able\s+to|do\s+not|don't|does\s+not)\s+(?:currently\s+)?(?:hire|employ|accept|consider|engage|onboard)\b[^.]{0,60}?\b(?:in|from|based\s+in|located\s+in)\b|\bnot\s+(?:open|available)\s+to\s+(?:candidates|applicants|residents)\s+(?:in|from|of)\b|\bexcluding\b/i.exec(norm);
    if (excluded) {
      const places = Geo.find(norm.slice(excluded.index));
      if (places.length) {
        add(excluded.index, "location", "location_excluded", "limit", `Says it cannot take people in: ${Scanner.places(places)}.`, {places: places});
        return;
      }
    }
    // Japanese.
    let match = /海外(?:在住|居住)(?:者|の方)?(?:は|の)?[^。]{0,10}(?:不可|ご遠慮|対象外|応募できません|お断り|NG)|海外から(?:の)?(?:勤務|就業|参画|稼働|応募|リモート(?:ワーク|勤務)?)(?:は|について(?:は)?)?[^。]{0,8}(?:不可|できません|NG|認めて(?:おりません|いません)|お断り|ご遠慮)|(?:日本)?国内(?:のみ|限定|に限(?:る|ります|り|定))|(?:日本)?国内(?:に)?(?:在住|居住)(?:の方|者|している方|であること)?|日本(?:に|で)?(?:在住|居住)|日本国内(?:から|で)(?:の)?(?:勤務|就業|稼働)/.exec(norm);
    if (match) {
      const japan = [{kind: "country", code: "JP", name: "Japan"}];
      add(match.index, "location", "residence_required", "limit", "Says you must live in: Japan.", {places: japan});
      return;
    }
    match = /海外(?:在住|居住|から)(?:の方|者)?(?:も|でも|の方も)?[^。不]{0,6}(?:(?<!不)可|OK|歓迎|応募可能|ご応募いただけます)|居住地不問|勤務地不問|国内外(?:問わず|どこでも)/.exec(norm);
    if (match) {
      add(match.index, "location", "abroad_ok", "note", "Says people living abroad or anywhere may apply.", {places: []});
      return;
    }
    match = /(東京|大阪|名古屋|福岡|札幌|横浜|京都|関東|関西|首都圏|一都三県|都内|近郊)[^。]{0,14}(?:在住|通勤(?:可能|圏内|できる)|にお住まい)/.exec(norm);
    if (match) {
      add(match.index, "location", "residence_required", "limit", `Says you must live in or near a named area of Japan (${match[1]}).`,
        {places: [{kind: "country", code: "JP", name: "Japan"}], area: match[1]});
      return;
    }
    // Chinese.
    match = /(?:仅限|只限|限|仅招|只招|需在|须在|必须在|要求在|常驻)[^。，]{0,6}(中国大陆|大陆|国内|境内|中国|内地)(?!外)|(?:不接受|不考虑|暂不考虑)[^。，]{0,4}(?:海外|境外|国外)/.exec(norm);
    if (match) {
      add(match.index, "location", "residence_required", "limit", "Says you must live in: China.", {places: [{kind: "country", code: "CN", name: "China"}]});
      return;
    }
    match = /(?:海外|境外|国外|全球)(?:候选人|人员|同学|华人)?(?:亦可|也可|均可|可|不限)|地点不限|不限地点|不限地区|坐标不限/.exec(norm);
    if (match) {
      add(match.index, "location", "abroad_ok", "note", "Says people living abroad or anywhere may apply.", {places: []});
      return;
    }
    match = /(?:base|坐标|工作地点|办公地点|工作城市|地点)[::\s]*(?:地)?[::\s]*(北京|上海|深圳|杭州|广州|成都|南京|武汉|西安|新加坡|香港|台北|东京)/i.exec(norm);
    if (match && !/远程|遠端|remote/i.test(norm)) {
      const places = Geo.find(match[1]);
      add(match.index, "location", "city_based", "condition", `Names a work city (${match[1]}) without saying remote on that line.`,
        {places: places, area: match[1]});
      return;
    }
    // German.
    match = /(?:Wohnsitz|wohnhaft|ansässig|Lebensmittelpunkt)\s+(?:in|innerhalb)\b|(?:nur|ausschließlich)\s+(?:aus|in|innerhalb)\s+(?:von\s+)?(?:Deutschland|der\s+EU|DACH|Österreich|der\s+Schweiz|Europa)|innerhalb\s+(?:von\s+)?(?:Deutschlands?|der\s+EU|Europas|der\s+DACH-Region)/i.exec(norm);
    if (match) {
      const places = Geo.find(norm.slice(match.index));
      add(match.index, "location", "residence_required", "limit",
        places.length ? `Says you must live in: ${Scanner.places(places)}.` : "Sets a rule on where you must live.", {places: places});
      return;
    }
    // Spanish.
    match = /\b(?:desde|en)\s+cualquier\s+(?:lugar|parte|país|ciudad|punto)\s+de\s+(?=\p{Lu})/iu.exec(norm);
    if (match) {
      const places = Geo.find(norm.slice(match.index, match.index + 100));
      if (places.length) {
        add(match.index, "location", "residence_required", "limit", `Says the job is remote only within: ${Scanner.places(places)}.`, {places: places});
        return;
      }
    }
    match = /\b(?:residir|residencia|residentes?|vivir|ubicad[oa]s?|basad[oa]s?|radicad[oa]s?)\s+en\b|\b(?:solo|sólo|únicamente|exclusivamente)\s+(?:para\s+)?(?:candidat[oa]s|personas|residentes|perfiles)\s+(?:en|de)\b/i.exec(norm);
    if (match) {
      const places = Geo.find(norm.slice(match.index));
      if (places.length) {
        add(match.index, "location", "residence_required", "limit", `Says you must live in: ${Scanner.places(places)}.`, {places: places});
      }
    }
  }

  static namesPlaces(finding) {
    return finding.category === "location" && finding.severity === "limit" && Array.isArray(finding.places) && finding.places.length > 0;
  }

  static isUnitedStates(place) {
    return place.kind === "country" && place.code === "US";
  }

  // ---------------------------------------------------------------- time zones

  static timezoneRules(norm, segment, findings, whole) {
    const add = Scanner.add.bind(null, findings, segment, norm);
    const flexible = /\b(?:any|all|every|regardless\s+of|no\s+matter\s+(?:what|which)|irrespective\s+of)\s+time\s?zones?\b|\bno\s+(?:fixed|set|required|core)\s+(?:working\s+)?hours\b|\b(?:fully\s+)?async(?:hronous)?(?:-first)?\b|\bwork\s+(?:whenever|when\s+you\s+want)\b|\bflexible\s+(?:working\s+)?hours\b|フルフレックス|勤務時間(?:は)?(?:自由|不問)|时间自由|弹性工作|\bhorario\s+flexible\b|\bflexible\s+Arbeitszeit(?:en)?\b|\bfreie\s+Zeiteinteilung\b/i.exec(norm);
    const context = /time\s?zones?|\bhours?\b|\bhrs\b|overlap|availab|\b(?:UTC|GMT)\b|\b\d{1,2}\s?(?:am|pm)\b|\bshift\b|schedule|時間|时间|時区|时区|コアタイム|\d\s*時|フレックス|Uhr|Zeitzone|Arbeitszeit|Kernzeit|Zeiteinteilung|horario|zona\s+horaria|\basync/i.test(norm);
    if (!context) {
      return;
    }
    const zones = Zones.find(norm, whole);
    const overlap = /(\d{1,2})\s*(?:\+|(?:-|–|to)\s*\d{1,2}\s*)?\+?\s*(?:hours?|hrs?|h)\b[^.]{0,40}\boverlap|\boverlap(?:ping)?\b[^.]{0,40}?(\d{1,2})\s*\+?\s*(?:hours?|hrs?)\b/i.exec(norm);
    if (overlap && zones.list.length) {
      const hours = Number(overlap[1] || overlap[2]);
      add(overlap.index, "timezone", "overlap_hours", "condition",
        `Asks for ${hours} hours of overlap with ${zones.text}.`,
        {overlapHours: hours, zones: zones.list, range: zones.range, window: Zones.BUSINESS});
      return;
    }
    const tolerance = /(?:within|±|\+\/-|\+-|plus\s+or\s+minus|up\s+to)\s*(\d{1,2})\s*(?:hours?|hrs?|h)\b\s*(?:of|from|difference)?/i.exec(norm);
    if (tolerance && zones.list.length && !/overlap/i.test(norm)) {
      const hours = Number(tolerance[1]);
      const range = [zones.range[0] - hours, zones.range[1] + hours];
      add(tolerance.index, "timezone", "zone_window", "condition",
        `Asks you to be within ${hours} hours of ${zones.text} (UTC${Zones.sign(range[0])} to UTC${Zones.sign(range[1])}).`,
        {zones: zones.list, range: range, window: null});
      return;
    }
    const span = Zones.offsetSpan(norm);
    if (span) {
      add(span.at, "timezone", "zone_window", "condition",
        `Asks you to be in a time zone between UTC${Zones.sign(span.range[0])} and UTC${Zones.sign(span.range[1])}.`,
        {zones: [], range: span.range, window: null});
      return;
    }
    const window = Zones.clockWindow(norm);
    if (window && (zones.list.length || zones.assumed)) {
      add(window.at, "timezone", "fixed_hours", "condition",
        `Gives working hours ${Zones.clock(window.start)} to ${Zones.clock(window.end)} in ${zones.text}${zones.assumed ? " (no zone written; read as the posting's home zone)" : ""}.`,
        {zones: zones.list, range: zones.range, window: {start: window.start, end: window.end}});
      return;
    }
    if (window && /\b(?:working|work|business|office|core|support)\s+hours\b|\bshift\b|\bschedule\b|\bavailab/i.test(norm)) {
      add(window.at, "timezone", "hours_unzoned", "condition",
        `Gives working hours ${Zones.clock(window.start)} to ${Zones.clock(window.end)} without naming a time zone.`,
        {zones: [], range: null, window: {start: window.start, end: window.end}});
      return;
    }
    if (flexible && !zones.list.length) {
      add(flexible.index, "timezone", "flexible", "note", "Says hours are flexible or any time zone works.", {zones: [], range: null, window: null});
      return;
    }
    if (zones.list.length && /time\s?zones?|business\s+hours|working\s+hours|work\s+hours|core\s+hours|office\s+hours|availab|\bhours\b|時間|时间|Arbeitszeit|Kernzeit|Zeitzone|horario|zona\s+horaria/i.test(norm)) {
      add(zones.at, "timezone", "zone_named", "condition",
        `Ties the working day to ${zones.text}, without exact hours.`,
        {zones: zones.list, range: zones.range, window: null});
    }
  }

  // ---------------------------------------------------------------- in person

  static inPersonRules(norm, segment, findings) {
    const add = Scanner.add.bind(null, findings, segment, norm);
    let match = /\bno\s+(?:travel|office\s+(?:attendance|days|visits?)|commut(?:e|ing))\b|\b(?:travel|office\s+attendance|on[- ]?site\s+(?:presence|attendance|work))\s+(?:is\s+)?(?:not|never)\s+(?:required|expected|needed)\b|\bnever\s+(?:have|need)\s+to\s+(?:come|travel|commute)\b|\bno\s+office\s+to\s+come\s+to\b|出社(?:は)?(?:不要|なし|の必要(?:は)?(?:ありません|なし|ございません))|出社義務(?:は)?(?:なし|ありません)|(?:无需|不需要|不用|免)(?:坐班|到岗|出差)/i.exec(norm);
    if (match) {
      add(match.index, "in_person", "none_required", "note", "Says no office attendance or travel is required.", {});
      return;
    }
    match = /\b(\d|one|two|three|four|five)\s*(?:\+|-\s*\d|to\s+\w+)?\s*(?:days?|x|times?)\s*(?:per|a|each|every|\/)\s*week\b[^.]{0,30}\b(?:office|HQ|headquarters|on[- ]?site|in[- ]person|studio|hub|campus)\b|\b(?:office|on[- ]?site|in[- ]person)\b[^.]{0,30}?\b(\d|one|two|three|four|five)\s*(?:\+)?\s*(?:days?|x|times?)\s*(?:per|a|each|every|\/)\s*week\b/i.exec(norm);
    if (match && !Scanner.negated(norm, match.index, match[0].length)) {
      const days = Scanner.number(match[1] || match[2]);
      add(match.index, "in_person", "office_days", "limit", `Asks for ${days} day${days === 1 ? "" : "s"} a week in an office.`, {count: days, per: "week"});
      return;
    }
    match = /\b(?:first\s+(?:day|week|month|\d+\s+(?:days|weeks|months))|onboarding|orientation|initial\s+training|training\s+period)\b[^.]{0,60}\b(?:in[- ]person|on[- ]?site|at\s+(?:our|the)\s+(?:office|HQ|headquarters)|in\s+(?:our|the)\s+office)\b|\b(?:in[- ]person|on[- ]?site)\s+(?:onboarding|orientation|training)\b/i.exec(norm);
    if (match && !Scanner.negated(norm, match.index, match[0].length)) {
      add(match.index, "in_person", "onboarding", "condition", "Asks you to come in person at the start (onboarding or first days).", {});
      return;
    }
    match = /\b(?:come|travel|fly|report|commute|be\s+present)\s+(?:in\s?)?(?:to|at)\s+(?:our|the)\b[^.]{0,30}?\b(?:office|offices|HQ|headquarters|hub|campus|studio)\b/i.exec(norm);
    if (match && !Scanner.negated(norm, match.index, match[0].length)) {
      const start = /\b(?:onboarding|orientation|first\s+(?:day|week|month)|training)\b/i.test(norm);
      const how = /\b(quarterly|annual(?:ly)?|yearly|bi-?annual(?:ly)?|semi-?annual(?:ly)?|monthly|(?:once|twice|\d+\s*(?:x|times))\s*(?:per|a|each|every)\s*(?:year|month|quarter))\b/i.exec(norm);
      if (start) {
        add(match.index, "in_person", "onboarding", "condition", "Asks you to come in person at the start (onboarding or first days).", {});
      }
      if (how) {
        const count = /month/i.test(how[1]) && !/monthly/i.test(how[1]) ? null : Scanner.perYear(how[1].toLowerCase());
        add(match.index, "in_person", "offsite", "condition",
          count ? `Asks you to come to an office about ${count} time${count === 1 ? "" : "s"} a year.` : "Asks you to come to an office from time to time.",
          {count: count, per: "year"});
      }
      if (!start && !how) {
        add(match.index, "in_person", "onsite", "limit", "Asks you to come to an office.", {});
      }
      return;
    }
    match = /\b(?:pick\s?-?up|collect(?:ed|ion)?)\b[^.]{0,40}\b(?:laptop|equipment|hardware|computer|device|badge)\b|\b(?:laptop|equipment|hardware|computer)\b[^.]{0,40}\b(?:pick(?:ed)?\s?-?up|collected)\b[^.]{0,20}\b(?:office|in\s+person)\b/i.exec(norm);
    if (match) {
      add(match.index, "in_person", "equipment_pickup", "condition", "Asks you to collect equipment in person.", {});
      return;
    }
    match = /\btravel\b[^.%]{0,60}?(\d{1,3})\s?%|(\d{1,3})\s?%\s*(?:of\s+(?:the\s+|your\s+)?time\s+)?(?:(?:domestic|international|business)\s+)?travel/i.exec(norm);
    if (match && !Scanner.negated(norm, match.index, 6)) {
      const percent = Number(match[1] || match[2]);
      add(match.index, "in_person", "travel", "condition", `Asks for travel about ${percent}% of the time.`, {percent: percent});
      return;
    }
    match = /\b(quarterly|annual(?:ly)?|yearly|bi-?annual(?:ly)?|semi-?annual(?:ly)?|monthly|every\s+(?:few|\d+|two|three|six)\s+months|(?:once|twice|\d+\s*(?:x|times)|two\s+times|three\s+times|four\s+times)\s*(?:per|a|each|every)\s*year|(\d+|two|three|four)\s+(?:company|team)?\s*(?:off-?sites?|retreats?|meet-?ups?|trips?)\s+(?:per|a|each)\s+year)\b[^.]{0,80}\b(?:off-?sites?|on-?sites?|retreats?|meet-?ups?|summits?|gatherings?|team\s+weeks?|get-?togethers?|in[- ]person|travel|trips?)\b|\b(?:off-?sites?|retreats?|meet-?ups?|summits?|gatherings?|team\s+weeks?|get-?togethers?|international\s+travel|travel)\b[^.]{0,60}\b(quarterly|annual(?:ly)?|yearly|bi-?annual(?:ly)?|semi-?annual(?:ly)?|every\s+(?:few|\d+|two|three|six)\s+months|(?:once|twice|\d+\s*(?:x|times)|two\s+times|three\s+times|four\s+times)\s*(?:per|a|each|every)\s*year)\b/i.exec(norm);
    if (match && !Scanner.negated(norm, match.index, 4)) {
      const how = (match[1] || match[3] || "").toLowerCase();
      const count = Scanner.perYear(how);
      add(match.index, "in_person", "offsite", "condition",
        count ? `Asks you to travel to in-person meetings about ${count} time${count === 1 ? "" : "s"} a year.` : "Asks you to travel to in-person meetings from time to time.",
        {count: count, per: "year"});
      return;
    }
    match = /\b(?:willing(?:ness)?|able|ability|required|expected|need(?:ed)?|availability|open)\s+to\s+travel\b|\b(?:occasional|periodic|regular|some|frequent|international|domestic|business)\s+travel\b|\btravel\s+(?:is\s+)?(?:required|expected|necessary)\b/i.exec(norm);
    if (match && !Scanner.negated(norm, match.index, match[0].length)) {
      add(match.index, "in_person", "travel", "condition", "Asks you to travel, without saying how often.", {});
      return;
    }
    match = /\bhybrid\b/i.exec(norm);
    if (match && !Scanner.negated(norm, match.index, match[0].length) && !/\bhybrid\s+(?:cloud|app|mobile|search|model\s+of\s+(?:ml|ai)|infrastructure|architecture|framework)/i.test(norm)) {
      add(match.index, "in_person", "hybrid", "limit", "Says the job is hybrid: part of the week in an office.", {});
      return;
    }
    match = /\b(?:on[- ]?site|in[- ]office|in[- ]person|office[- ]based|from\s+(?:our|the)\s+office)\b/i.exec(norm);
    if (match && /\b(?:required|must|expected|mandatory|role|position|presence|attendance|work(?:ing)?|days?|week|time)\b/i.test(norm)
      && !Scanner.negated(norm, match.index, match[0].length)
      && !/\b(?:on[- ]?site|in[- ]person)\s+(?:interviews?|search|SEO|support\s+to\s+customers)/i.test(norm)) {
      add(match.index, "in_person", "onsite", "limit", "Asks for work or attendance on site.", {});
      return;
    }
    match = /\bcommut(?:e|ing|able)\b/i.exec(norm);
    if (match && !Scanner.negated(norm, match.index, match[0].length) && !/commuter\s+benefit|commut\w+\s+(?:allowance|stipend|subsid)/i.test(norm)) {
      add(match.index, "in_person", "commute", "limit", "Expects you to live within commuting distance.", {});
      return;
    }
    match = /\b(?:must|required\s+to|willing\s+to|need\s+to|expected\s+to)\s+relocat(?:e|ion)\b|\brelocation\s+(?:is\s+)?required\b/i.exec(norm);
    if (match) {
      add(match.index, "in_person", "relocation", "limit", "Asks you to relocate.", {});
      return;
    }
    // Japanese.
    match = /(?:PC|パソコン|機材|端末|貸与品|備品)[^。]{0,24}(?:受け取り|受取|お渡し|引き渡し|返却)[^。]{0,24}(?:出社|来社|オフィス|本社|事務所)|(?:出社|来社|オフィス|本社)[^。]{0,24}(?:PC|パソコン|機材|端末)[^。]{0,12}(?:受け取り|受取|お渡し|引き渡し)/.exec(norm);
    if (match) {
      add(match.index, "in_person", "equipment_pickup", "condition", "Asks you to come to an office to collect a computer or equipment.", {});
      return;
    }
    match = /(?<![ヶか箇カケ])週\s*(\d|[一二三四五])\s*(?:日|回)(?:程度|以上|ほど|〜\d日?)?[^。]{0,20}?(?:出社|出勤|常駐)|(?:出社|出勤)(?:は|頻度[::]?)?\s*週\s*(\d|[一二三四五])\s*(?:日|回)/.exec(norm);
    if (match) {
      const days = Scanner.number(match[1] || match[2]);
      add(match.index, "in_person", "office_days", "limit", `Asks for ${days} day${days === 1 ? "" : "s"} a week in an office.`, {count: days, per: "week"});
      return;
    }
    match = /(?<![ヶか箇カケ\d])月\s*(\d{1,2}|[一二三四五六])\s*(?:日|回)(?:程度|以上|ほど|〜\d{1,2}回?)?[^。]{0,20}?(?:出社|出勤|来社)|(?:出社|出勤)(?:は|頻度[::]?)?\s*月\s*(\d{1,2}|[一二三四五六])\s*(?:日|回)/.exec(norm);
    if (match) {
      const days = Scanner.number(match[1] || match[2]);
      add(match.index, "in_person", "monthly_days", "limit", `Asks you to come to an office about ${days} time${days === 1 ? "" : "s"} a month.`, {count: days, per: "month"});
      return;
    }
    match = /(?:入社(?:初日|時|日|後|直後)|初日|初回|初月|研修(?:期間)?(?:中)?|オンボーディング)[^。]{0,24}(?:出社|来社|出勤|オフィス(?:に|へ|で))/.exec(norm);
    if (match && !Scanner.negated(norm, match.index, match[0].length)) {
      add(match.index, "in_person", "onboarding", "condition", "Asks you to come in person at the start (first day, joining or training).", {});
      return;
    }
    match = /(?:必要に応じて|状況に応じて|適宜|随時|場合によって(?:は)?|プロジェクトにより|業務上必要な場合)[^。]{0,16}(?:出社|来社|出勤|出張)/.exec(norm);
    if (match) {
      add(match.index, "in_person", "as_needed", "condition", "Says you may be called in when needed, without saying how often.", {});
      return;
    }
    match = /(?:客先|クライアント先|顧客先|現場)(?:に|へ|での)?(?:常駐|出向)|常駐(?:案件|勤務|型)/.exec(norm);
    if (match && !Scanner.negated(norm, match.index, match[0].length)) {
      add(match.index, "in_person", "client_site", "limit", "Says you work at a client's site.", {});
      return;
    }
    match = /ハイブリッド(?:ワーク|勤務)?|出社とリモート|リモートと出社|一部リモート|原則出社|基本出社/.exec(norm);
    if (match) {
      add(match.index, "in_person", "hybrid", "limit", "Says the job is hybrid: part of the time in an office.", {});
      return;
    }
    match = /出社(?:必須|が必要|あり|していただ|をお願い|いただく|が発生)|通勤(?:可能|圏内|できる)|出張(?:あり|が発生|有)/.exec(norm);
    if (match && !Scanner.negated(norm, match.index, match[0].length)) {
      const travel = /出張/.test(match[0]);
      add(match.index, "in_person", travel ? "travel" : "onsite", travel ? "condition" : "limit",
        travel ? "Says business trips come with the job." : "Asks for attendance at an office.", {});
      return;
    }
    // Chinese.
    match = /每[周週]\s*(\d|[一二两兩三四五])\s*天?[^。]{0,10}(?:到岗|坐班|办公室|辦公室|现场|公司|到司)|每[周週][^。]{0,8}(?:到|去|回|进|來|来)[^。,,]{0,6}(?:办公室|辦公室|公司|现场)[^。]{0,6}?(\d|[一二两兩三四五])\s*天/.exec(norm);
    if (match) {
      const days = Scanner.number(match[1] || match[2]);
      add(match.index, "in_person", "office_days", "limit", `Asks for ${days} day${days === 1 ? "" : "s"} a week in an office.`, {count: days, per: "week"});
      return;
    }
    match = /入职(?:当天|首日|第一天|时|首周|初期)[^。]{0,16}(?:到|来|去|前往)[^。]{0,8}(?:公司|办公室|现场|总部)|(?:到|来|去)[^。]{0,8}(?:公司|办公室|总部)[^。]{0,10}(?:领取|领)(?:电脑|设备)|(?:领取|领)(?:电脑|设备)[^。]{0,10}(?:到|来|去)[^。]{0,8}(?:公司|办公室|总部)/.exec(norm);
    if (match) {
      add(match.index, "in_person", "onboarding", "condition", "Asks you to come in person at the start (first day or to collect equipment).", {});
      return;
    }
    match = /坐班|驻场|駐場|现场办公|混合办公|需到(?:公司|办公室|现场)|到岗|线下办公|非远程/.exec(norm);
    if (match && !Scanner.negated(norm, match.index, match[0].length) && !/(?:无需|不需要|不用|免)(?:坐班|到岗)/.test(norm)) {
      add(match.index, "in_person", "onsite", "limit", "Asks for work or attendance on site.", {});
      return;
    }
    match = /(?:需要|接受|适应|能够|可以)[^。]{0,6}出差|出差[^。]{0,8}(?:频繁|较多|需求)/.exec(norm);
    if (match) {
      add(match.index, "in_person", "travel", "condition", "Says business trips come with the job.", {});
      return;
    }
    // German.
    match = /(\d|ein(?:e|en)?|zwei|drei|vier|fünf)\s*(?:-\s*\d\s*)?(?:Tag(?:e|en)?|Mal|x)\s*(?:pro|die|in\s+der|je)\s*Woche[^.]{0,30}(?:Büro|vor\s+Ort|Präsenz|Office)|(?:Büro|vor\s+Ort|Präsenz)[^.]{0,30}?(\d|ein(?:e|en)?|zwei|drei|vier|fünf)\s*(?:Tag(?:e|en)?|Mal|x)\s*(?:pro|die|in\s+der|je)\s*Woche/i.exec(norm);
    if (match) {
      const days = Scanner.number(match[1] || match[2]);
      add(match.index, "in_person", "office_days", "limit", `Asks for ${days} day${days === 1 ? "" : "s"} a week in an office.`, {count: days, per: "week"});
      return;
    }
    match = /(\d{1,2}|ein(?:e|en)?|zwei|drei|vier|fünf)\s*(?:Tag(?:e|en)?|Mal|x)\s*(?:pro|im|je)\s*Monat\b/i.exec(norm);
    if (match && /Büro|vor\s+Ort|Präsenz|Team|triff|Office|Standort/i.test(norm)) {
      const days = Scanner.number(match[1]);
      add(match.index, "in_person", "monthly_days", "limit", `Asks you to come to an office about ${days} time${days === 1 ? "" : "s"} a month.`, {count: days, per: "month"});
      return;
    }
    match = /\b(?:Präsenzpflicht|Präsenztage?|Anwesenheit\s+vor\s+Ort|regelmäßig\s+vor\s+Ort|im\s+Büro\s+in)\b/i.exec(norm);
    if (match && !Scanner.negated(norm, match.index, match[0].length)) {
      add(match.index, "in_person", "onsite", "limit", "Asks for attendance at an office.", {});
      return;
    }
    match = /(\d{1,2}|ein|zwei|drei|vier)\s*(?:x|-?mal|Mal)\s*(?:pro|im|je)\s*Jahr\b/i.exec(norm);
    if (match && /Reise|Team-?Events?|Treffen|Offsite|vor\s+Ort|Büro|Workshop|Standort/i.test(norm)) {
      const count = Scanner.number(match[1]);
      add(match.index, "in_person", "offsite", "condition", `Asks you to travel to in-person meetings about ${count} time${count === 1 ? "" : "s"} a year.`, {count: count, per: "year"});
      return;
    }
    match = /\b(?:Reisebereitschaft|Dienstreisen|Reisetätigkeit|gelegentliche\s+Reisen)\b/i.exec(norm);
    if (match && !Scanner.negated(norm, match.index, match[0].length)) {
      add(match.index, "in_person", "travel", "condition", "Asks you to travel, without saying how often.", {});
      return;
    }
    // Spanish.
    match = /(\d|un|una|dos|tres|cuatro|cinco)\s*(?:días?|veces)\s*(?:a\s+la|por|cada)\s*semana[^.]{0,30}(?:oficina|presencial)|(?:oficina|presencial(?:es)?)[^.]{0,30}?(\d|un|una|dos|tres|cuatro|cinco)\s*(?:días?|veces)\s*(?:a\s+la|por|cada)\s*semana/i.exec(norm);
    if (match) {
      const days = Scanner.number(match[1] || match[2]);
      add(match.index, "in_person", "office_days", "limit", `Asks for ${days} day${days === 1 ? "" : "s"} a week in an office.`, {count: days, per: "week"});
      return;
    }
    match = /\b(?:híbrido|hibrido|semipresencial|presencial(?:idad)?)\b/i.exec(norm);
    if (match && !Scanner.negated(norm, match.index, match[0].length)) {
      add(match.index, "in_person", "hybrid", "limit", "Says the job is hybrid or in person.", {});
      return;
    }
    match = /\bdisponibilidad\s+para\s+viajar\b|\bviajes\s+(?:frecuentes|ocasionales|de\s+trabajo)\b/i.exec(norm);
    if (match) {
      add(match.index, "in_person", "travel", "condition", "Asks you to travel, without saying how often.", {});
    }
  }

  static perYear(how) {
    if (/quarter/.test(how)) {
      return 4;
    }
    if (/bi-?annual|semi-?annual|twice|two\s+times|every\s+six/.test(how)) {
      return 2;
    }
    if (/annual|yearly|once/.test(how)) {
      return 1;
    }
    if (/monthly/.test(how)) {
      return 12;
    }
    const number = /(\d+|two|three|four)/.exec(how);
    return number ? Scanner.number(number[1]) : null;
  }

  // ---------------------------------------------------------------- engagement

  static engagementRules(norm, segment, findings) {
    const add = Scanner.add.bind(null, findings, segment, norm);
    let match = /\b(?:no|not\s+(?:open|available)\s+to|we\s+(?:do\s+not|don't|cannot|can't)\s+(?:work\s+with|accept|engage|hire))\s+(?:independent\s+)?(?:contractors|freelancers|consultants|C2C|corp[- ]to[- ]corp)\b|\bW-?2\s+only\b|\b(?:employees?|employment)\s+only\b|\bnot\s+a\s+(?:contract|freelance)\s+(?:role|position)\b/i.exec(norm);
    if (match) {
      add(match.index, "engagement", "employee_only", "limit", "Takes employees only: no contractors or freelancers.", {});
      return;
    }
    match = /\b(?:contractors?|contract|freelancers?|1099|B2B)\s+only\b|\bnot\s+an?\s+(?:employment|employee)\s+(?:role|position|relationship)\b|\bthis\s+is\s+(?:a\s+)?(?:contract|freelance|1099|B2B)\b/i.exec(norm);
    if (match) {
      add(match.index, "engagement", "contractor_only", "limit", "Engages contractors or freelancers only, not employees.", {});
      return;
    }
    match = /\b(?:employer\s+of\s+record|EOR|PEO)\b|\b(?:via|through|using)\s+(?:Deel|Remote\.com|Oyster|Rippling|Papaya\s+Global|Velocity\s+Global|Omnipresent)\b/.exec(norm);
    if (match) {
      add(match.index, "engagement", "eor", "note",
        /\bemploy(?:ment|ee|ed)\b/i.test(norm) ? "Speaks of employment through an employer of record." : "Mentions hiring through an employer of record.", {});
      return;
    }
    match = /\b(?:independent\s+contractors?|contractors?\s+(?:agreement|basis|role|position)|contract\s+(?:position|role|basis|work|engagement|type)|contract-to-hire|B2B\s+(?:contract|basis)?|freelanc(?:e|er|ers|ing)|1099|self[- ]employed|consult(?:ant|ing)\s+(?:agreement|basis|contract)|fixed[- ]term\s+contract)\b/i.exec(norm);
    if (match && !Scanner.negated(norm, match.index, match[0].length)) {
      add(match.index, "engagement", "contractor", "note", "Mentions contract or freelance work.", {});
      return;
    }
    match = /\b(?:full[- ]time\s+(?:employee|employment|permanent|salaried|staff)|permanent\s+(?:position|role|employment|contract|employee)|employment\s+(?:contract|type\s*:\s*(?:full|permanent)|agreement)|W-?2\b|salaried\s+(?:employee|position|role)|as\s+an?\s+employee|employee\s+benefits|(?:job|employment)\s+type\s*:?\s*full[- ]time)\b/i.exec(norm);
    if (match) {
      add(match.index, "engagement", "employee", "note", "Speaks of employment.", {});
      return;
    }
    // Japanese.
    match = /業務委託|フリーランス|個人事業主|準委任|請負(?:契約)?/.exec(norm);
    if (match && !Scanner.negated(norm, match.index, match[0].length)) {
      add(match.index, "engagement", "contractor", "note", "Mentions contract or freelance work (業務委託 and the like).", {});
      return;
    }
    match = /正社員|契約社員|派遣社員|アルバイト|パートタイム|雇用形態[::]\s*(?:正|契約)/.exec(norm);
    if (match) {
      add(match.index, "engagement", "employee", "note", "Speaks of employment (正社員, 契約社員 and the like).", {});
      return;
    }
    // Chinese.
    match = /兼职|外包|劳务(?:合同|派遣)?|自由职业|合同工|项目制|按项目|顾问合同|接单|按件|時薪|时薪结算/.exec(norm);
    if (match) {
      add(match.index, "engagement", "contractor", "note", "Mentions contract, part-time or project work.", {});
      return;
    }
    match = /全职|正式员工|劳动合同|五险一金|正職|全職/.exec(norm);
    if (match) {
      add(match.index, "engagement", "employee", "note", "Speaks of employment.", {});
      return;
    }
    // German and Spanish.
    match = /\b(?:Freelancer(?:in)?|freiberuflich\w*|Freiberufler\w*|Werkvertrag|selbstständig\w*|selbständig\w*|auf\s+Honorarbasis|freie\s+Mitarbeit|freie[rn]?\s+Mitarbeiter(?:in)?|auf\s+Rechnung)\b|\b(?:autónomo|autonomo|freelance|contratista|prestación\s+de\s+servicios|por\s+honorarios)\b/i.exec(norm);
    if (match) {
      add(match.index, "engagement", "contractor", "note", "Mentions contract or freelance work.", {});
      return;
    }
    match = /\b(?:Festanstellung|unbefristet(?:e[rsn]?)?|Arbeitsvertrag|in\s+Vollzeit|Vollzeit(?:stelle)?|Angestellte[rn]?)\b|\b(?:contrato\s+indefinido|jornada\s+completa|relación\s+de\s+dependencia|contrato\s+laboral|en\s+planilla|nómina)\b/i.exec(norm);
    if (match) {
      add(match.index, "engagement", "employee", "note", "Speaks of employment.", {});
    }
  }

  // ---------------------------------------------------------------- right to work

  static authorizationRules(norm, segment, findings) {
    const add = Scanner.add.bind(null, findings, segment, norm);
    let match = /\b(?:U\.?S\.?|US|United\s+States|American|Canadian|UK|British|EU|Australian)\s+(?:citizens?(?:hip)?|nationals?|persons?)\b[^.]{0,40}\b(?:only|required|must|eligible)\b|\bcitizenship\s+(?:is\s+)?(?:required|mandatory)\b|\bmust\s+be\s+an?\s+(?:[A-Z][\w.]*\s+){0,2}citizen\b|\bsecurity\s+clearance\b|\b(?:ITAR|export[- ]control(?:led)?)\b/i.exec(norm);
    if (match && !Scanner.negated(norm, match.index, match[0].length)) {
      const places = Geo.find(norm);
      const clearance = /clearance|ITAR|export/i.test(match[0]);
      add(match.index, "authorization", clearance ? "clearance" : "citizenship", "limit",
        clearance
          ? "Asks for a security clearance or falls under export rules, which usually means citizens or permanent residents only."
          : `Asks for citizenship${places.length ? `: ${Scanner.places(places)}` : ""}.`,
        {places: places});
      return;
    }
    match = /\b(?:not|unable\s+to|cannot|can't|won't|will\s+not|do\s+not|don't|does\s+not|doesn't|no)\b[^.]{0,30}\b(?:visa\s+)?sponsor(?:ship|ing)?\b|\bsponsorship\s+is\s+not\s+(?:available|offered|provided)\b|\bwithout\s+(?:the\s+need\s+for\s+)?(?:visa\s+)?sponsorship\b/i.exec(norm);
    if (match) {
      const places = Geo.find(norm);
      add(match.index, "authorization", "no_sponsorship", "condition",
        places.length
          ? `Offers no visa sponsorship: you need your own right to work in: ${Scanner.places(places)}.`
          : "Offers no visa sponsorship: you need your own right to work where the job is based.",
        {places: places});
      return;
    }
    match = /\b(?:legally\s+)?(?:authori[sz]ed|authori[sz]ation|eligible|eligibility|entitled|permitted|right|permission)\s+to\s+work\s+in\b|\bright[- ]to[- ]work\b|\bwork\s+(?:permit|authori[sz]ation|visa)\b|\bvalid\s+(?:work\s+)?visa\b/i.exec(norm);
    if (match && !Scanner.negated(norm, match.index, match[0].length)) {
      const places = Geo.find(norm.slice(match.index));
      add(match.index, "authorization", "right_to_work", "condition",
        places.length ? `Asks for the right to work in: ${Scanner.places(places)}.` : "Asks for a right to work or a work permit, without naming the country on that line.",
        {places: places});
      return;
    }
    match = /\b(?:visa\s+sponsorship\s+(?:is\s+)?(?:available|offered|provided|possible)|we\s+(?:can|do|will)\s+sponsor|sponsor(?:s|ship)?\s+(?:work\s+)?visas?)\b/i.exec(norm);
    if (match) {
      add(match.index, "authorization", "sponsorship_available", "note", "Says visa sponsorship is available.", {places: []});
      return;
    }
    match = /\b(?:E-?Verify|background\s+check|criminal\s+record\s+check)\b/i.exec(norm);
    if (match) {
      add(match.index, "authorization", "background_check", "note", "Mentions a background check or E-Verify.", {places: []});
      return;
    }
    // Japanese.
    match = /就労(?:可能な)?(?:ビザ|在留資格|資格|許可)|在留資格|(?:日本(?:国内)?で(?:の)?)就労(?:が)?(?:可能|できる)|永住(?:権|者)/.exec(norm);
    if (match) {
      const none = /(?:サポート|支援|取得|スポンサー)[^。]{0,8}(?:なし|不可|行っておりません|できません|ありません)/.test(norm);
      add(match.index, "authorization", none ? "no_sponsorship" : "right_to_work", "condition",
        none ? "Offers no visa support: you need your own right to work in Japan." : "Asks for the right to work in: Japan.",
        {places: [{kind: "country", code: "JP", name: "Japan"}]});
      return;
    }
    // Chinese.
    match = /工作签证|工作许可|合法工作(?:身份|资格)|不提供签证|签证(?:支持|担保)|工作準證|工作证/.exec(norm);
    if (match) {
      const none = /不提供|无法提供|不担保|不支持/.test(norm);
      add(match.index, "authorization", none ? "no_sponsorship" : "right_to_work", "condition",
        none ? "Offers no visa support: you need your own right to work." : "Asks for a right to work or a work visa.",
        {places: Geo.find(norm)});
      return;
    }
    // German and Spanish.
    match = /\b(?:Arbeitserlaubnis|Aufenthaltstitel|Arbeitsgenehmigung|Aufenthaltserlaubnis)\b|\b(?:permiso\s+de\s+trabajo|autorización\s+para\s+trabajar|visa\s+de\s+trabajo|permiso\s+de\s+residencia)\b/i.exec(norm);
    if (match) {
      const places = Geo.find(norm);
      add(match.index, "authorization", "right_to_work", "condition",
        places.length ? `Asks for the right to work in: ${Scanner.places(places)}.` : "Asks for a right to work or a work permit.", {places: places});
    }
  }

  // ---------------------------------------------------------------- languages

  static languageRules(norm, segment, findings) {
    const add = Scanner.add.bind(null, findings, segment, norm);
    const names = Scanner.WORLD_LANGUAGES;
    const level = "fluent|fluency|native|mother\\s+tongue|proficien(?:t|cy)|business[- ]level|professional(?:[- ]level|\\s+working)?|advanced|conversational|bilingual|working\\s+knowledge|excellent|strong|\\bC[12]\\b|\\bB[12]\\b";
    const optional = /\b(?:nice\s+to\s+have|a\s+plus|bonus|preferred\s+but|is\s+an?\s+(?:plus|advantage|bonus|asset)|would\s+be\s+(?:a\s+plus|an?\s+(?:advantage|asset|bonus))|desirable|optional|not\s+required)\b/i;
    const english = new RegExp(`\\b(${level})\\b[^.;]{0,45}?\\b(${names})\\b|\\b(${names})\\b[^.;]{0,30}?\\b(${level}|speaker|speaking|required|is\\s+a\\s+must|mandatory|essential)\\b`, "i");
    const anyName = new RegExp(`\\b(${names})\\b`, "gi");
    let offset = 0;
    let found = false;
    // "Fluent English required; Spanish is a plus" asks for English only, so each clause
    // is read alone, and the part that is only welcome is left out.
    for (const clause of norm.split(/(?<=;)|(?=\bbut\b)|(?=\bwhile\b)|(?=\bthough\b)/i)) {
      let asked = clause;
      if (optional.test(clause)) {
        asked = clause.split(/,|\band\b/i).filter(Scanner.notOptional.bind(null, optional)).join(",");
      }
      const hit = english.exec(asked);
      if (hit) {
        const strength = Scanner.level(asked);
        const seen = new Set();
        for (const name of asked.matchAll(anyName)) {
          const code = Scanner.languageCode(name[1]);
          if (seen.has(code) || seen.size >= 3) {
            continue;
          }
          seen.add(code);
          add(offset + Math.max(0, clause.indexOf(name[1])), "language", "language_required", "condition",
            `Asks for ${Scanner.capital(name[1])}${strength ? ` at ${strength} level` : ""}.`,
            {language: code, languageName: Scanner.capital(name[1]), level: strength});
        }
        found = true;
      }
      offset += clause.length;
    }
    if (found) {
      return;
    }
    let match = /\bJLPT\s*N[1-5]\b/i.exec(norm);
    if (match) {
      add(match.index, "language", "language_required", "condition", `Asks for Japanese (${match[0].toUpperCase().replace(/\s+/, " ")}).`,
        {language: "ja", languageName: "Japanese", level: /N1/i.test(match[0]) ? "fluent" : "business"});
      return;
    }
    // Japanese postings. Each part between commas is read alone, so a level stays with
    // its own language.
    const japanese = {日本語: ["ja", "Japanese"], 英語: ["en", "English"], 中国語: ["zh", "Chinese"], 韓国語: ["ko", "Korean"], ドイツ語: ["de", "German"], スペイン語: ["es", "Spanish"]};
    offset = 0;
    for (const clause of norm.split(/(?<=[、,])|(?=および)|(?=ならびに)|(?=かつ)/)) {
      const forward = /(日本語|英語|中国語|韓国語|ドイツ語|スペイン語)[^。]{0,16}(ネイティブ|ビジネス|日常会話|流暢|堪能|N[12]|TOEIC\s*\d{3}|必須|できる方|可能な方|レベル|能力試験|が必要)/.exec(clause);
      const reverse = /(ネイティブ|ビジネス|日常会話|流暢|堪能)(?:レベル)?(?:以上)?(?:の|な)?(日本語|英語|中国語|韓国語|ドイツ語|スペイン語)/.exec(clause);
      const hit = forward || reverse;
      if (hit && !/(?:歓迎|尚可|あれば|プラス|優遇|望ましい)/.test(clause)) {
        const word = forward ? forward[1] : reverse[2];
        const strength = Scanner.level(clause);
        add(offset + hit.index, "language", "language_required", "condition",
          `Asks for ${japanese[word][1]}${strength ? ` at ${strength} level` : ""}.`,
          {language: japanese[word][0], languageName: japanese[word][1], level: strength});
        found = true;
      }
      offset += clause.length;
    }
    if (found) {
      return;
    }
    // Chinese postings.
    match = /(英语|英語|日语|日語|粤语|普通话|中文|韩语|德语|西班牙语)[^。]{0,12}(流利|母语|熟练|工作语言|听说读写|N[12]|精通|良好|必须|要求)/.exec(norm);
    if (match && !/(?:优先|加分|尚可)/.test(norm.slice(match.index, match.index + 30))) {
      const map = {英语: ["en", "English"], 英語: ["en", "English"], 日语: ["ja", "Japanese"], 日語: ["ja", "Japanese"], 粤语: ["yue", "Cantonese"], 普通话: ["zh", "Chinese"], 中文: ["zh", "Chinese"], 韩语: ["ko", "Korean"], 德语: ["de", "German"], 西班牙语: ["es", "Spanish"]};
      const strength = Scanner.level(match[0]);
      add(match.index, "language", "language_required", "condition",
        `Asks for ${map[match[1]][1]}${strength ? ` at ${strength} level` : ""}.`,
        {language: map[match[1]][0], languageName: map[match[1]][1], level: strength});
      return;
    }
    // German and Spanish postings.
    match = /\b(Deutsch|Englisch|Französisch|Spanisch)(?:kenntnisse)?\b[^.]{0,40}\b(fließend|verhandlungssicher|Muttersprach\w*|sehr\s+gut\w*|C[12]|B2|in\s+Wort\s+und\s+Schrift)\b|\b(fließend\w*|verhandlungssicher\w*|sehr\s+gute)\b[^.]{0,20}\b(Deutsch|Englisch|Französisch|Spanisch)/i.exec(norm);
    if (match) {
      const word = (match[1] || match[4]).toLowerCase();
      const map = {deutsch: ["de", "German"], englisch: ["en", "English"], französisch: ["fr", "French"], spanisch: ["es", "Spanish"]};
      const strength = Scanner.level(match[0]);
      add(match.index, "language", "language_required", "condition",
        `Asks for ${map[word][1]}${strength ? ` at ${strength} level` : ""}.`, {language: map[word][0], languageName: map[word][1], level: strength});
      return;
    }
    match = /\b(inglés|español|alemán|portugués|francés)\b[^.]{0,30}\b(avanzado|fluido|nativo|bilingüe|C[12]|B2|alto|imprescindible|requerido)\b|\b(nivel\s+(?:alto|avanzado|nativo)\s+de)\s+(inglés|español|alemán|portugués|francés)/i.exec(norm);
    if (match) {
      const word = (match[1] || match[4]).toLowerCase();
      const map = {inglés: ["en", "English"], español: ["es", "Spanish"], alemán: ["de", "German"], portugués: ["pt", "Portuguese"], francés: ["fr", "French"]};
      const strength = Scanner.level(match[0]);
      add(match.index, "language", "language_required", "condition",
        `Asks for ${map[word][1]}${strength ? ` at ${strength} level` : ""}.`, {language: map[word][0], languageName: map[word][1], level: strength});
    }
  }

  static notOptional(optional, part) {
    return !optional.test(part);
  }

  static level(text) {
    for (const [pattern, name] of Scanner.LEVEL_WORDS) {
      if (pattern.test(text)) {
        return name;
      }
    }
    return "";
  }

  static capital(word) {
    return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
  }

  static languageCode(name) {
    const codes = {
      english: "en", japanese: "ja", german: "de", spanish: "es", french: "fr", mandarin: "zh", chinese: "zh",
      cantonese: "yue", korean: "ko", portuguese: "pt", italian: "it", dutch: "nl", thai: "th", vietnamese: "vi",
      arabic: "ar", hindi: "hi", russian: "ru", polish: "pl", turkish: "tr", indonesian: "id", hebrew: "he",
      swedish: "sv", ukrainian: "uk",
    };
    return codes[name.toLowerCase()] || name.toLowerCase();
  }

  // ---------------------------------------------------------------- equipment, schedule, pay

  static otherRules(norm, segment, findings) {
    const add = Scanner.add.bind(null, findings, segment, norm);
    let match = /\b(?:your\s+)?(?:own|personal)\s+(?:laptop|computer|equipment|device|hardware|workstation|PC)\b|\bBYOD\b|\bbring\s+your\s+own\b|\b(?:you(?:'ll|\s+will)?\s+need|you\s+must\s+have|must\s+have|requires?)\s+(?:a\s+|your\s+)?(?:reliable\s+|working\s+|modern\s+)?(?:computer|laptop|PC|workstation)\b|自前の?(?:PC|パソコン)|私物(?:PC|パソコン)|ご自身の(?:PC|パソコン)|PC(?:は)?(?:各自|ご自身で)(?:ご)?用意|自备(?:电脑|设备)|eigene[rsmn]?\s+(?:Laptop|Rechner|Hardware)|equipo\s+propio/i.exec(norm);
    if (match) {
      add(match.index, "equipment", "own_equipment", "note", "Expects you to use your own computer.", {});
    } else {
      match = /\b(?:company|we|employer)[- ](?:provide[sd]?|issued?|supplied?|ships?|send|will\s+provide|will\s+ship|will\s+send|owned)\b[^.]{0,50}\b(?:laptop|equipment|hardware|MacBook|computer|workstation)\b|\b(?:laptop|equipment|hardware|MacBook|computer)\b[^.]{0,30}\b(?:is|are|will\s+be)\s+(?:provided|supplied|shipped|issued)\b|(?:PC|パソコン|機材|端末)(?:を|は|の)?(?:貸与|支給)|貸与(?:PC|パソコン)|公司(?:提供|配发|配备)(?:电脑|设备|笔记本)|(?:Laptop|Hardware|Equipment)\s+wird\s+(?:gestellt|bereitgestellt)|(?:proporcionamos|se\s+proporciona)\s+(?:el\s+)?(?:equipo|portátil|laptop)/i.exec(norm);
      if (match) {
        add(match.index, "equipment", "company_equipment", "note", "Says the company provides the computer or equipment.", {});
      }
    }
    match = /\bon[- ]call\b|オンコール|值班|on-?call轮值|Rufbereitschaft|\bguardias?\b/i.exec(norm);
    if (match && !Scanner.negated(norm, match.index, match[0].length)) {
      add(match.index, "schedule", "on_call", "condition", "Includes on-call duty.", {});
    } else {
      match = /\b(?:night|evening|weekend|rotating|graveyard)\s+(?:shifts?|availability|work|hours)\b|\bshift\s+(?:work|based|pattern)\b|\bwork(?:ing)?\s+(?:on\s+)?weekends\b|夜勤|シフト制|土日祝?(?:出勤|勤務|稼働)|轮班|夜班|倒班|Schichtarbeit|Schichtdienst|turnos\s+(?:rotativos|de\s+noche)/i.exec(norm);
      if (match && !Scanner.negated(norm, match.index, match[0].length)) {
        add(match.index, "schedule", "shifts", "condition", "Includes shifts, nights or weekends.", {});
      }
    }
    match = /\b(?:salary|compensation|pay|rate|range)\b[^.]{0,70}\b(?:based\s+on|depend(?:s|ing|ent)\s+on|var(?:y|ies)\s+(?:by|based\s+on|depending\s+on)|adjusted\s+(?:for|by|to)|according\s+to|determined\s+by)\b[^.]{0,40}\b(?:location|geograph\w+|country|region|cost\s+of\s+(?:living|labou?r)|where\s+you\s+live|local\s+market)\b|\blocation[- ]based\s+(?:pay|salary|compensation)\b|\b(?:geo|location)[- ]adjusted\b/i.exec(norm);
    if (match) {
      add(match.index, "pay", "pay_localized", "note", "Says pay depends on where you live.", {});
    }
  }

  static RULES = [
    Scanner.locationRules,
    Scanner.timezoneRules,
    Scanner.inPersonRules,
    Scanner.engagementRules,
    Scanner.authorizationRules,
    Scanner.languageRules,
    Scanner.otherRules,
  ];
}
