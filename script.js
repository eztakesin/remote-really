// Remote, Really? The page: the posting form, the findings, the visitor's situation, the
// saved checks and the draft message to a recruiter.
// The page's own buttons and forms, and the assistant (site-actions.js and site.js),
// call the same methods on App.page, so both follow one set of rules.
import { Examples } from "./js/examples.js";
import { Fit } from "./js/fit.js";
import { Report } from "./js/report.js";
import { Scanner } from "./js/scanner.js";

/**
 * Keeps a few values in memory when the browser gives the page no storage.
 */
class MemoryStore {
  constructor() {
    this.values = new Map();
  }

  getItem(key) {
    return this.values.has(key) ? this.values.get(key) : null;
  }

  setItem(key, value) {
    this.values.set(key, String(value));
  }

  removeItem(key) {
    this.values.delete(key);
  }
}

/**
 * Runs the page and keeps its state.
 *
 * One instance, App.page, exists per page. Its operations check their whole input
 * first, refuse by returning {ok: false, reason, field} and change nothing then. Focus
 * moves stay in the page's own handlers, so the assistant never moves focus.
 */
export class App {
  static SITUATION_KEY = "remote-really.situation.v1";
  static SAVED_KEY = "remote-really.saved.v1";
  static MAX_SAVED = 20;
  static NOTE_MAX = 3000;

  /**
   * What the site cannot do, for the assistant to say plainly.
   */
  static CANNOT = [
    "open a link or fetch a posting from a web address (the visitor pastes the text)",
    "apply for a job, send a message or contact anyone",
    "read an application form, which may ask for country or work permit",
    "check the company, the pay or the visitor's skills",
    "give legal, tax or immigration advice",
  ];

  /**
   * The page object that the page, site-actions.js and site.js share. Set once below.
   */
  static page = null;

  /**
   * A fixed clock for tests, as a date-time string, or null for the real clock.
   */
  static fixedNow = null;

  /**
   * Create the page object.
   *
   * :param doc: The document.
   * :param store: Where the situation and saved checks are kept: localStorage, or a
   *   MemoryStore when the browser offers none.
   */
  constructor(doc, store) {
    this.doc = doc;
    this.store = store;
    this.version = 0;
    this.posting = null;
    this.scan = null;
    this.situation = Fit.empty();
    this.saved = [];
    this.load();
  }

  /**
   * Pick the browser's storage, or memory when it is missing or blocked.
   */
  static pickStore() {
    try {
      if (typeof globalThis.localStorage !== "undefined" && globalThis.localStorage) {
        globalThis.localStorage.getItem(App.SITUATION_KEY);
        return globalThis.localStorage;
      }
    } catch (error) {
      // Storage is blocked, as in some private windows. Keep the values for this visit.
    }
    return new MemoryStore();
  }

  static now() {
    return App.fixedNow ? new Date(App.fixedNow) : new Date();
  }

  /**
   * Today's date, as the model needs it: once for data, once to read.
   */
  static today() {
    const now = App.now();
    const iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    return {
      iso: iso,
      text: now.toLocaleDateString("en-US", {weekday: "short", year: "numeric", month: "short", day: "numeric"}),
    };
  }

  find(id) {
    return this.doc.querySelector(`#${id}`);
  }

  /**
   * Make an element with a class and text.
   */
  make(tag, className, text) {
    const element = this.doc.createElement(tag);
    if (className) {
      element.className = className;
    }
    if (text !== undefined) {
      element.textContent = text;
    }
    return element;
  }

  /**
   * Read what an earlier visit saved in this browser. Anything unreadable is dropped.
   */
  load() {
    try {
      const raw = this.store.getItem(App.SITUATION_KEY);
      if (raw) {
        const read = Fit.apply(Fit.empty(), JSON.parse(raw));
        if (read.ok) {
          this.situation = read.situation;
        }
      }
    } catch (error) {
      this.situation = Fit.empty();
    }
    try {
      const raw = this.store.getItem(App.SAVED_KEY);
      const list = raw ? JSON.parse(raw) : [];
      if (Array.isArray(list)) {
        this.saved = list.filter(App.isSavedEntry).slice(0, App.MAX_SAVED);
      }
    } catch (error) {
      this.saved = [];
    }
  }

  static isSavedEntry(entry) {
    return entry && typeof entry === "object" && typeof entry.id === "string" && typeof entry.title === "string"
      && typeof entry.headline === "string" && typeof entry.savedOn === "string";
  }

  persist() {
    try {
      if (this.hasSituation()) {
        this.store.setItem(App.SITUATION_KEY, JSON.stringify(this.situation));
      } else {
        this.store.removeItem(App.SITUATION_KEY);
      }
      if (this.saved.length) {
        this.store.setItem(App.SAVED_KEY, JSON.stringify(this.saved));
      } else {
        this.store.removeItem(App.SAVED_KEY);
      }
    } catch (error) {
      // The page still works for this visit when the browser refuses to store.
    }
  }

  /**
   * Tell whether any part of the situation is saved, a time zone alone included.
   */
  hasSituation() {
    return JSON.stringify(this.situation) !== JSON.stringify(Fit.empty());
  }

  /**
   * Fill the page when it loads and listen to its forms and buttons.
   */
  start() {
    const select = this.find("example-select");
    for (const example of Examples.LIST) {
      select.append(new Option(example.name, example.id));
    }
    this.find("posting-form").addEventListener("submit", this.onCheck.bind(this));
    this.find("example-button").addEventListener("click", this.onExample.bind(this));
    this.find("clear-button").addEventListener("click", this.onClear.bind(this));
    this.find("situation-form").addEventListener("submit", this.onSituation.bind(this));
    this.find("save-button").addEventListener("click", this.onSave.bind(this));
    this.find("copy-questions-button").addEventListener("click", this.onCopyQuestions.bind(this));
    this.find("download-button").addEventListener("click", this.onDownload.bind(this));
    this.find("delete-all-button").addEventListener("click", this.onDeleteAll.bind(this));
    this.find("note-copy").addEventListener("click", this.onCopyNote.bind(this));
    this.find("network-url").textContent = new URL("remote_really", new URL("./", this.doc.baseURI)).href;
    this.writeSituationForm();
    this.render();
  }

  // ------------------------------------------------------------------ operations

  /**
   * Scan a posting without changing the page.
   *
   * :param input: {text, label, title}.
   * :return: {ok: true, result} with the findings and how each fits the saved
   *   situation, or {ok: false, reason, field}.
   */
  scanText(input) {
    const scan = Scanner.scan(input ? input.text : undefined, {label: input ? input.label : "", title: input ? input.title : ""});
    if (!scan.ok) {
      return scan;
    }
    return {
      ok: true,
      result: Report.forAgent(scan, Fit.evaluate(scan, this.situation)),
    };
  }

  /**
   * Put a posting on the page and show its findings.
   *
   * :param input: {text, label, title}.
   * :return: {ok: true, version, result}, or {ok: false, reason, field} with nothing changed.
   */
  checkPosting(input) {
    const scan = Scanner.scan(input ? input.text : undefined, {label: input ? input.label : "", title: input ? input.title : ""});
    if (!scan.ok) {
      return scan;
    }
    this.posting = {
      title: scan.title,
      label: scan.label,
      text: Scanner.plain(input.text),
      checkedOn: App.today().iso,
    };
    this.scan = scan;
    this.version += 1;
    this.find("posting-title").value = scan.title;
    this.find("posting-label").value = scan.label;
    this.find("posting-text").value = this.posting.text;
    this.find("posting-message").textContent = "";
    this.find("result-message").textContent = "";
    this.render();
    return {
      ok: true,
      version: this.version,
      result: Report.forAgent(scan, this.fit()),
    };
  }

  /**
   * Check the text that is in the page's posting form now, as the page's own button does.
   *
   * :param input: Optional {title, label} to use in place of the form's.
   * :return: What checkPosting() returns.
   */
  checkBox(input) {
    const given = input || {};
    return this.checkPosting({
      text: this.find("posting-text").value,
      title: given.title === undefined ? this.find("posting-title").value : given.title,
      label: given.label === undefined ? this.find("posting-label").value : given.label,
    });
  }

  /**
   * Take the posting and its findings off the page.
   *
   * :return: {ok: true, version}.
   */
  clearPosting() {
    this.posting = null;
    this.scan = null;
    this.version += 1;
    this.find("posting-title").value = "";
    this.find("posting-label").value = "";
    this.find("posting-text").value = "";
    this.find("posting-message").textContent = "";
    this.find("result-message").textContent = "";
    this.render();
    return {ok: true, version: this.version};
  }

  /**
   * Change the saved situation.
   *
   * :param patch: The fields to change, as Fit.apply() takes them.
   * :return: {ok: true, version, situation, verdict}, or {ok: false, reason, field}.
   *   situation holds which parts are filled, never their values.
   */
  updateSituation(patch) {
    const applied = Fit.apply(this.situation, patch);
    if (!applied.ok) {
      return applied;
    }
    this.situation = applied.situation;
    this.version += 1;
    this.persist();
    this.writeSituationForm();
    this.find("situation-message").textContent = "";
    this.render();
    return {
      ok: true,
      version: this.version,
      situation: this.situationFlags(),
      verdict: this.scan ? this.agentVerdict() : null,
    };
  }

  /**
   * Save the check now on the page, to compare with others.
   *
   * :return: {ok: true, version, saved}, or {ok: false, reason}.
   */
  saveCheck() {
    if (!this.scan) {
      return {ok: false, reason: "There is no check on the page to save. Check a posting first."};
    }
    if (this.saved.length >= App.MAX_SAVED) {
      return {ok: false, reason: `The list holds ${App.MAX_SAVED} checks, which is the most it keeps. Remove one first.`};
    }
    const entry = this.savedEntry();
    for (const other of this.saved) {
      if (other.fingerprint === entry.fingerprint) {
        return {ok: false, reason: "This check is already saved."};
      }
    }
    this.saved.unshift(entry);
    this.version += 1;
    this.persist();
    this.find("saved-message").textContent = "";
    this.render();
    return {ok: true, version: this.version, saved: this.savedForAgent()};
  }

  /**
   * Remove one saved check.
   *
   * :param id: The saved check's id.
   * :return: {ok: true, version, saved}, or {ok: false, reason, field}.
   */
  removeSaved(id) {
    const index = this.saved.findIndex(App.hasId.bind(null, id));
    if (index < 0) {
      return {ok: false, field: "id", reason: "No saved check has that id. Read the saved list again."};
    }
    this.saved.splice(index, 1);
    this.version += 1;
    this.persist();
    this.find("saved-message").textContent = "";
    this.render();
    return {ok: true, version: this.version, saved: this.savedForAgent()};
  }

  static hasId(id, entry) {
    return entry.id === id;
  }

  /**
   * Put a draft in the "Message to the recruiter" box. Nothing is sent.
   *
   * :param text: The draft, or "" to clear the box.
   * :return: {ok: true, version, characters}, or {ok: false, reason, field}.
   */
  setNote(text) {
    if (typeof text !== "string") {
      return {ok: false, field: "text", reason: "Give the draft as text."};
    }
    if (text.length > App.NOTE_MAX) {
      return {ok: false, field: "text", reason: `The draft is ${text.length} characters long. Keep it under ${App.NOTE_MAX}.`};
    }
    this.find("note-text").value = text;
    this.version += 1;
    this.find("note-message").textContent = "";
    return {ok: true, version: this.version, characters: text.length};
  }

  /**
   * Check a request to delete everything saved in this browser, without deleting.
   *
   * :param args: {expectedVersion}.
   * :return: {ok: true, savedChecks, situationSaved, draftCharacters}, or
   *   {ok: false, reason, field}.
   */
  checkDeleteAll(args) {
    if (!args || args.expectedVersion !== this.version) {
      return {ok: false, field: "expectedVersion", reason: "The page changed since it was last read. Read its state again, then ask the visitor again."};
    }
    const draft = this.find("note-text").value.length;
    const situationSaved = this.hasSituation();
    if (this.saved.length === 0 && !situationSaved && draft === 0) {
      return {ok: false, field: "", reason: "Nothing is saved in this browser, so there is nothing to delete."};
    }
    return {
      ok: true,
      savedChecks: this.saved.length,
      situationSaved: situationSaved,
      draftCharacters: draft,
    };
  }

  /**
   * Delete the saved situation, every saved check and the draft message. It cannot be
   * undone. The posting on the page stays.
   *
   * :param args: {expectedVersion}.
   * :return: {ok: true, version, deleted}, or {ok: false, reason, field}.
   */
  deleteAll(args) {
    const check = this.checkDeleteAll(args);
    if (!check.ok) {
      return check;
    }
    this.situation = Fit.empty();
    this.saved = [];
    this.find("note-text").value = "";
    this.version += 1;
    this.persist();
    this.writeSituationForm();
    this.find("saved-message").textContent = "Everything saved in this browser was deleted.";
    this.find("situation-message").textContent = "";
    this.find("note-message").textContent = "";
    this.render();
    return {
      ok: true,
      version: this.version,
      deleted: {
        savedChecks: check.savedChecks,
        situation: check.situationSaved,
        draftCharacters: check.draftCharacters,
      },
    };
  }

  // ------------------------------------------------------------------ state for agents

  fit() {
    return Fit.evaluate(this.scan, this.situation);
  }

  agentVerdict() {
    const verdict = this.fit().verdict;
    return {state: verdict.state, headline: verdict.headline, detail: verdict.detail};
  }

  /**
   * Which parts of the situation are saved, without their values.
   */
  situationFlags() {
    const flags = Fit.filled(this.situation);
    const names = {
      residence: "countries you live or work from",
      workAuth: "countries where you can work without a visa",
      engagement: "employment or contract",
      hours: "time zone and working hours",
      inPerson: "showing up in person",
      languages: "languages",
      equipment: "computer",
    };
    const missing = [];
    for (const [key, name] of Object.entries(names)) {
      if (!flags[key]) {
        missing.push(name);
      }
    }
    return {
      saved: this.hasSituation(),
      filled: {
        residence: flags.residence,
        workAuth: flags.workAuth,
        engagement: flags.engagement,
        hours: flags.hours,
        inPerson: flags.inPerson,
        languages: flags.languages,
        equipment: flags.equipment,
      },
      notSaved: missing,
      privacy: "The saved values stay in this browser. This result says only which parts are filled in.",
    };
  }

  savedForAgent() {
    const list = [];
    for (const entry of this.saved) {
      list.push({
        id: entry.id,
        title: entry.title,
        locationLine: entry.label,
        headline: entry.headline,
        verdict: entry.verdict,
        hardLimits: entry.limits,
        conditions: entry.conditions,
        savedOn: entry.savedOn,
      });
    }
    return list;
  }

  /**
   * The questions the text leaves open, with what a message to the recruiter needs.
   *
   * :return: {ok: true, ...}, or {ok: false, reason} when no posting is on the page.
   */
  openQuestions() {
    if (!this.scan) {
      return {ok: false, reason: "There is no check on the page. Check a posting first."};
    }
    const questions = [];
    for (const question of this.scan.questions) {
      questions.push({ask: question.text, why: question.reason});
    }
    const toCheck = [];
    const fit = this.fit();
    for (const finding of this.scan.findings) {
      const judged = fit.byId[finding.id];
      if (judged.state === "check" || judged.state === "conflict") {
        toCheck.push({summary: finding.summary, quote: finding.quote, fit: judged.state, fitReason: judged.reason});
      }
    }
    return {
      ok: true,
      title: this.scan.title,
      locationLine: this.scan.label,
      languageOfPosting: this.scan.languageName,
      questions: questions,
      findingsToRaise: toCheck.slice(0, 12),
      currentDraftCharacters: this.find("note-text").value.length,
      draftLimit: App.NOTE_MAX,
    };
  }

  /**
   * Return a fresh copy of the page's state, as the assistant reads it.
   *
   * :return: The state as plain JSON data. It never holds the saved situation's values.
   */
  getState() {
    const boxText = this.find("posting-text").value;
    const draft = this.find("note-text").value;
    const categories = [];
    for (const category of Scanner.CATEGORIES) {
      categories.push(category.label);
    }
    return {
      today: App.today(),
      version: this.version,
      posting: this.posting
        ? {
          title: this.posting.title,
          locationLine: this.posting.label,
          characters: this.posting.text.length,
          checkedOn: this.posting.checkedOn,
          boxChangedSinceCheck: boxText !== this.posting.text,
        }
        : null,
      uncheckedTextInBox: !this.posting && boxText.trim().length > 0 ? {characters: boxText.length} : null,
      result: this.scan ? Report.forAgent(this.scan, this.fit()) : null,
      situation: this.situationFlags(),
      savedChecks: this.savedForAgent(),
      draftMessage: {
        text: draft,
        characters: draft.length,
      },
      about: {
        whatTheScanLooksFor: categories,
        languagesOfPostings: Object.values(Scanner.LANGUAGE_NAMES),
        textLength: `${Scanner.MIN_TEXT} to ${Scanner.MAX_TEXT} characters`,
        thisSiteCannot: App.CANNOT,
      },
    };
  }

  savedEntry() {
    const fit = this.fit();
    let highest = 0;
    for (const entry of this.saved) {
      const number = Number(entry.id.slice(1));
      if (number > highest) {
        highest = number;
      }
    }
    return {
      id: `c${highest + 1}`,
      title: this.scan.title || "Untitled posting",
      label: this.scan.label,
      headline: this.scan.scope.headline,
      verdict: fit.verdict.headline,
      limits: this.scan.counts.limit,
      conditions: this.scan.counts.condition,
      savedOn: App.today().iso,
      fingerprint: `${this.scan.title}|${this.scan.label}|${this.scan.characters}|${this.scan.findings.length}|${this.scan.counts.limit}`,
    };
  }

  // ------------------------------------------------------------------ rendering

  render() {
    this.renderResult();
    this.renderSituation();
    this.renderSaved();
  }

  renderResult() {
    const section = this.find("result");
    if (!this.scan) {
      section.hidden = true;
      return;
    }
    const scan = this.scan;
    const fit = this.fit();
    section.hidden = false;
    this.find("result-title").textContent = [scan.title || "Posting", scan.label].filter(Boolean).join(" · ");
    this.find("result-headline").textContent = scan.scope.headline;
    this.find("result-scope").textContent = scan.scope.summary;
    this.find("result-verdict").className = `verdict verdict-${fit.verdict.state}`;
    this.find("result-verdict-headline").textContent = fit.verdict.headline;
    this.find("result-verdict-detail").textContent = fit.verdict.detail;
    const groups = [];
    let group = null;
    let category = "";
    for (const finding of scan.findings) {
      if (finding.category !== category) {
        category = finding.category;
        group = this.make("section", "group");
        group.append(this.make("h3", "", Report.categoryLabel(category)));
        groups.push(group);
      }
      group.append(this.findingCard(finding, fit.byId[finding.id]));
    }
    if (groups.length === 0) {
      groups.push(this.make("p", "none", "The scan found nothing in this text about location, hours, attendance, contract type, work permits, languages or equipment."));
    }
    this.find("result-findings").replaceChildren(...groups);
    this.find("result-missing").textContent = scan.notMentioned.length
      ? `Not mentioned in the text: ${scan.notMentioned.join(", ")}.`
      : "";
    const questions = [];
    for (const question of scan.questions) {
      const item = this.make("li", "");
      item.append(this.make("span", "question", question.text), this.make("span", "why", ` ${question.reason}`));
      questions.push(item);
    }
    this.find("result-questions").replaceChildren(...questions);
    this.find("result-questions-heading").hidden = questions.length === 0;
    const tips = [];
    for (const tip of scan.tips) {
      tips.push(this.make("li", "", tip));
    }
    this.find("result-tips").replaceChildren(...tips);
  }

  /**
   * Build one finding: what it says, the sentence it came from, and how it fits.
   */
  findingCard(finding, judged) {
    const card = this.make("article", `finding sev-${finding.severity} fit-${judged.state}`);
    const head = this.make("p", "finding-head");
    head.append(this.make("span", "badge", Report.SEVERITY[finding.severity]), this.make("span", "summary", ` ${finding.summary}`));
    const quote = this.make("blockquote", "");
    // The posting's words are shown as text, never as HTML.
    quote.append(this.make("span", "quote", finding.quote), this.make("cite", "", finding.line ? ` line ${finding.line}` : " location line"));
    card.append(head, quote);
    if (Report.FIT[judged.state]) {
      const fit = this.make("p", "fit");
      fit.append(this.make("strong", "", `${Report.FIT[judged.state]}.`), this.make("span", "", judged.reason ? ` ${judged.reason}` : ""));
      card.append(fit);
    } else if (judged.reason) {
      card.append(this.make("p", "fit", judged.reason));
    }
    return card;
  }

  renderSituation() {
    const lines = [];
    for (const line of Fit.describe(this.situation)) {
      lines.push(this.make("li", "", line));
    }
    if (lines.length === 0) {
      lines.push(this.make("li", "none", "Nothing saved yet."));
    }
    this.find("situation-summary").replaceChildren(...lines);
  }

  renderSaved() {
    const cards = [];
    for (const entry of this.saved) {
      const card = this.make("article", "saved-card");
      card.append(
        this.make("h3", "", entry.title),
        this.make("p", "eyebrow", [entry.label, `saved ${entry.savedOn}`].filter(Boolean).join(" · ")),
        this.make("p", "", entry.headline),
        this.make("p", "saved-verdict", entry.verdict),
        this.make("p", "counts", `${entry.limits} hard limit${entry.limits === 1 ? "" : "s"}, ${entry.conditions} condition${entry.conditions === 1 ? "" : "s"}`),
      );
      const remove = this.make("button", "quiet", "Remove");
      remove.type = "button";
      remove.setAttribute("aria-label", `Remove ${entry.title}`);
      remove.addEventListener("click", this.onRemove.bind(this, entry.id));
      card.append(remove);
      cards.push(card);
    }
    this.find("saved-list").replaceChildren(...cards);
    this.find("saved-empty").hidden = cards.length > 0;
    this.find("delete-all-button").disabled = false;
  }

  /**
   * Show the saved situation in the form's fields.
   */
  writeSituationForm() {
    const situation = this.situation;
    this.find("residence-input").value = Fit.names(situation.residence);
    this.find("workauth-input").value = Fit.names(situation.workAuth);
    this.find("engagement-select").value = situation.engagement;
    this.find("inperson-select").value = situation.inPerson;
    this.find("offset-select").value = situation.utcOffset === null ? "" : String(situation.utcOffset);
    this.find("hours-start").value = App.timeText(situation.hoursStart);
    this.find("hours-end").value = App.timeText(situation.hoursEnd);
    this.find("any-hours").checked = situation.anyHours;
    const languages = [];
    for (const entry of situation.languages) {
      languages.push(`${Fit.LANGUAGES[entry.code]} ${entry.level}`);
    }
    this.find("languages-input").value = languages.join(", ");
    this.find("equipment-select").value = situation.ownEquipment === null ? "" : (situation.ownEquipment ? "yes" : "no");
  }

  static timeText(hours) {
    if (hours === null) {
      return "";
    }
    const whole = Math.floor(hours) % 24;
    const minutes = Math.round((hours - Math.floor(hours)) * 60);
    return `${String(whole).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
  }

  static timeValue(text) {
    const match = /^(\d{1,2}):(\d{2})$/.exec(text || "");
    if (!match) {
      return null;
    }
    return Number(match[1]) + Math.round(Number(match[2]) / 15) / 4;
  }

  /**
   * Read the situation form as a change for updateSituation().
   */
  readSituationForm() {
    const offset = this.find("offset-select").value;
    const equipment = this.find("equipment-select").value;
    return {
      residence: this.find("residence-input").value,
      workAuth: this.find("workauth-input").value,
      engagement: this.find("engagement-select").value,
      inPerson: this.find("inperson-select").value,
      utcOffset: offset === "" ? null : Number(offset),
      hoursStart: App.timeValue(this.find("hours-start").value),
      hoursEnd: App.timeValue(this.find("hours-end").value),
      anyHours: Boolean(this.find("any-hours").checked),
      languages: this.find("languages-input").value,
      ownEquipment: equipment === "" ? null : equipment === "yes",
    };
  }

  // ------------------------------------------------------------------ the page's own handlers

  onCheck(event) {
    event.preventDefault();
    const outcome = this.checkBox();
    if (!outcome.ok) {
      this.find("posting-message").textContent = outcome.reason;
      this.find("posting-text").focus();
      return;
    }
    this.find("result-headline").focus();
  }

  onExample() {
    const example = Examples.get(this.find("example-select").value) || Examples.LIST[0];
    this.checkPosting({text: example.text, title: example.title, label: example.label});
    this.find("result-headline").focus();
  }

  onClear() {
    this.clearPosting();
    this.find("posting-text").focus();
  }

  onSituation(event) {
    event.preventDefault();
    const outcome = this.updateSituation(this.readSituationForm());
    this.find("situation-message").textContent = outcome.ok ? "Saved in this browser." : outcome.reason;
  }

  onSave() {
    const outcome = this.saveCheck();
    this.find("result-message").textContent = outcome.ok ? "Saved. It is in the list below." : outcome.reason;
  }

  onRemove(id) {
    const outcome = this.removeSaved(id);
    this.find("saved-message").textContent = outcome.ok ? "Removed." : outcome.reason;
  }

  onDeleteAll() {
    const check = this.checkDeleteAll({expectedVersion: this.version});
    if (!check.ok) {
      this.find("saved-message").textContent = check.reason;
      return;
    }
    const question = "Delete your saved situation, every saved check and the draft message from this browser? This cannot be undone.";
    if (typeof globalThis.confirm === "function" && !globalThis.confirm(question)) {
      return;
    }
    this.deleteAll({expectedVersion: this.version});
  }

  async onCopyQuestions() {
    const copied = this.scan ? await App.copy(Report.questionsText(this.scan)) : false;
    this.find("result-message").textContent = copied ? "The questions are on your clipboard." : "Copying is not available here. Select the questions and copy them.";
  }

  async onCopyNote() {
    const text = this.find("note-text").value;
    const copied = text ? await App.copy(text) : false;
    this.find("note-message").textContent = copied ? "The draft is on your clipboard." : (text ? "Copying is not available here. Select the text and copy it." : "There is no draft to copy.");
  }

  static async copy(text) {
    try {
      await globalThis.navigator.clipboard.writeText(text);
      return true;
    } catch (error) {
      return false;
    }
  }

  onDownload() {
    if (!this.scan) {
      return;
    }
    const markdown = Report.markdown(this.scan, this.fit(), App.today().text);
    const link = this.doc.createElement("a");
    link.href = URL.createObjectURL(new Blob([markdown], {type: "text/markdown"}));
    link.download = "remote-really-report.md";
    link.click();
    URL.revokeObjectURL(link.href);
  }
}

// Create the one page object. The tests give Node a stand-in document first.
if (typeof document !== "undefined") {
  App.page = new App(document, App.pickStore());
  App.page.start();
}
