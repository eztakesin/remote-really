// Compares a posting's findings with the visitor's own situation.
// Plain code: the same findings and situation always give the same verdict. The reasons
// it writes never repeat the saved values, so they can be shown to an AI model without
// telling it where the visitor lives.
import { Geo } from "./geo.js";
import { Zones } from "./zones.js";

/**
 * Holds the rules for a visitor's situation and judges each finding against it.
 */
export class Fit {
  static ENGAGEMENTS = ["employee", "contractor", "either"];
  static IN_PERSON = ["never", "occasional", "regular"];
  static LEVELS = ["conversational", "business", "fluent", "native"];

  static LANGUAGES = {
    en: "English", ja: "Japanese", zh: "Chinese", yue: "Cantonese", ko: "Korean", de: "German", es: "Spanish",
    fr: "French", pt: "Portuguese", it: "Italian", nl: "Dutch", th: "Thai", vi: "Vietnamese", ar: "Arabic",
    hi: "Hindi", ru: "Russian", pl: "Polish", tr: "Turkish", id: "Indonesian", he: "Hebrew", sv: "Swedish", uk: "Ukrainian",
  };

  /**
   * A situation with nothing saved.
   */
  static empty() {
    return {
      residence: [],
      workAuth: [],
      engagement: "",
      utcOffset: null,
      anyHours: false,
      hoursStart: null,
      hoursEnd: null,
      inPerson: "",
      languages: [],
      ownEquipment: null,
    };
  }

  /**
   * Check a change to the situation and return the new situation. Nothing is changed
   * when any field is refused.
   *
   * :param current: The situation now.
   * :param patch: The fields to change. Countries may be names or ISO codes.
   * :return: {ok: true, situation} or {ok: false, reason, field}.
   */
  static apply(current, patch) {
    if (patch === null || typeof patch !== "object" || Array.isArray(patch)) {
      return {ok: false, field: "", reason: "Give the fields to change."};
    }
    const next = {...current, residence: [...current.residence], workAuth: [...current.workAuth], languages: [...current.languages]};
    const known = Object.keys(Fit.empty());
    let changed = 0;
    for (const key of Object.keys(patch)) {
      if (!known.includes(key)) {
        return {ok: false, field: key, reason: `"${key}" is not part of the situation.`};
      }
      changed += 1;
    }
    if (changed === 0) {
      return {ok: false, field: "", reason: "Give at least one field to change."};
    }
    for (const key of ["residence", "workAuth"]) {
      if (Object.hasOwn(patch, key)) {
        const read = Fit.countries(patch[key], key === "residence" ? 8 : 40);
        if (!read.ok) {
          return {ok: false, field: key, reason: read.reason};
        }
        next[key] = read.codes;
      }
    }
    if (Object.hasOwn(patch, "engagement")) {
      if (patch.engagement !== "" && !Fit.ENGAGEMENTS.includes(patch.engagement)) {
        return {ok: false, field: "engagement", reason: "Choose employee, contractor or either."};
      }
      next.engagement = patch.engagement;
    }
    if (Object.hasOwn(patch, "utcOffset")) {
      const offset = patch.utcOffset;
      if (offset !== null && !(typeof offset === "number" && offset >= -12 && offset <= 14 && Number.isInteger(offset * 4))) {
        return {ok: false, field: "utcOffset", reason: "Give your UTC offset in hours, from -12 to 14, such as 7, 9 or 5.75."};
      }
      next.utcOffset = offset;
    }
    if (Object.hasOwn(patch, "anyHours")) {
      if (typeof patch.anyHours !== "boolean") {
        return {ok: false, field: "anyHours", reason: "Say yes or no to working any hours."};
      }
      next.anyHours = patch.anyHours;
    }
    for (const key of ["hoursStart", "hoursEnd"]) {
      if (Object.hasOwn(patch, key)) {
        const hour = patch[key];
        if (hour !== null && !(typeof hour === "number" && hour >= 0 && hour <= 24 && Number.isInteger(hour * 4))) {
          return {ok: false, field: key, reason: "Give hours of the day from 0 to 24, in quarter hours, such as 9 or 17.5."};
        }
        next[key] = hour;
      }
    }
    if ((next.hoursStart === null) !== (next.hoursEnd === null)) {
      return {ok: false, field: next.hoursStart === null ? "hoursStart" : "hoursEnd", reason: "Give both the hour you can start and the hour you stop."};
    }
    if (next.hoursStart !== null && next.hoursStart === next.hoursEnd) {
      return {ok: false, field: "hoursEnd", reason: "The hour you stop must differ from the hour you start."};
    }
    if (Object.hasOwn(patch, "inPerson")) {
      if (patch.inPerson !== "" && !Fit.IN_PERSON.includes(patch.inPerson)) {
        return {ok: false, field: "inPerson", reason: "Choose never, occasional or regular."};
      }
      next.inPerson = patch.inPerson;
    }
    if (Object.hasOwn(patch, "languages")) {
      const read = Fit.languages(patch.languages);
      if (!read.ok) {
        return {ok: false, field: "languages", reason: read.reason};
      }
      next.languages = read.languages;
    }
    if (Object.hasOwn(patch, "ownEquipment")) {
      if (patch.ownEquipment !== null && typeof patch.ownEquipment !== "boolean") {
        return {ok: false, field: "ownEquipment", reason: "Say yes or no to using your own computer."};
      }
      next.ownEquipment = patch.ownEquipment;
    }
    return {ok: true, situation: next};
  }

  /**
   * Read a list of countries given as names or ISO codes, or as one text with commas.
   *
   * :return: {ok: true, codes} or {ok: false, reason}.
   */
  static countries(value, most) {
    let items = value;
    if (typeof value === "string") {
      items = value.split(/[,;、，\n]+/);
    }
    if (!Array.isArray(items)) {
      return {ok: false, reason: "Give countries as a list of names."};
    }
    const codes = [];
    for (const item of items) {
      if (typeof item !== "string") {
        return {ok: false, reason: "Give each country as text."};
      }
      const text = item.trim();
      if (!text) {
        continue;
      }
      let code = "";
      if (/^[A-Za-z]{2}$/.test(text) && Geo.isCountry(text.toUpperCase())) {
        code = text.toUpperCase();
      } else {
        for (const place of Geo.find(text)) {
          if (place.kind === "country") {
            code = place.code;
            break;
          }
        }
      }
      if (!code) {
        return {ok: false, reason: `"${text.slice(0, 40)}" is not a country this page knows. Use the country's English name.`};
      }
      if (!codes.includes(code)) {
        codes.push(code);
      }
    }
    if (codes.length > most) {
      return {ok: false, reason: `Give at most ${most} countries.`};
    }
    return {ok: true, codes: codes};
  }

  /**
   * Read languages given as [{code, level}] or as text such as
   * "English fluent, Japanese native".
   *
   * :return: {ok: true, languages} or {ok: false, reason}.
   */
  static languages(value) {
    let items = value;
    if (typeof value === "string") {
      items = value.split(/[,;、，\n]+/);
    }
    if (!Array.isArray(items)) {
      return {ok: false, reason: "Give languages as a list, such as English fluent, Japanese native."};
    }
    const out = [];
    for (const item of items) {
      let code = "";
      let level = "";
      if (typeof item === "string") {
        const text = item.trim().toLowerCase();
        if (!text) {
          continue;
        }
        for (const [key, name] of Object.entries(Fit.LANGUAGES)) {
          if (new RegExp(`(?<![a-z])(?:${name.toLowerCase()}|${key})(?![a-z])`).test(text)) {
            code = key;
            break;
          }
        }
        level = Fit.LEVELS.find(Fit.inText.bind(null, text)) || (/\bn1\b|\bc2\b/.test(text) ? "fluent" : "") || "business";
        if (/mother|bilingual/.test(text)) {
          level = "native";
        }
      } else if (item && typeof item === "object") {
        code = typeof item.code === "string" ? item.code.toLowerCase() : "";
        level = typeof item.level === "string" ? item.level.toLowerCase() : "";
      }
      if (!Object.hasOwn(Fit.LANGUAGES, code)) {
        return {ok: false, reason: `Could not read a language in "${String(typeof item === "string" ? item : item && item.code).slice(0, 30)}". Known languages: ${Object.values(Fit.LANGUAGES).join(", ")}.`};
      }
      if (!Fit.LEVELS.includes(level)) {
        return {ok: false, reason: `Give each language a level: ${Fit.LEVELS.join(", ")}.`};
      }
      const index = out.findIndex(Fit.sameCode.bind(null, code));
      if (index >= 0) {
        out[index] = {code: code, level: level};
      } else {
        out.push({code: code, level: level});
      }
    }
    if (out.length > 10) {
      return {ok: false, reason: "Give at most 10 languages."};
    }
    return {ok: true, languages: out};
  }

  static inText(text, level) {
    return text.includes(level);
  }

  static sameCode(code, entry) {
    return entry.code === code;
  }

  /**
   * Say which parts of the situation are filled in, without the values.
   *
   * :return: A flag per part, and any: true when at least one part is filled.
   */
  static filled(situation) {
    const flags = {
      residence: situation.residence.length > 0,
      workAuth: situation.workAuth.length > 0,
      engagement: situation.engagement !== "",
      hours: situation.anyHours || (situation.utcOffset !== null && situation.hoursStart !== null),
      inPerson: situation.inPerson !== "",
      languages: situation.languages.length > 0,
      equipment: situation.ownEquipment !== null,
    };
    flags.any = Object.values(flags).some(Boolean);
    return flags;
  }

  /**
   * Describe the situation in words, for the page only.
   */
  static describe(situation) {
    const lines = [];
    const names = Fit.names.bind(null);
    if (situation.residence.length) {
      lines.push(`You live or work from: ${names(situation.residence)}.`);
    }
    if (situation.workAuth.length) {
      lines.push(`You can work without a visa in: ${names(situation.workAuth)}.`);
    }
    if (situation.engagement) {
      lines.push({employee: "You take employment only.", contractor: "You take contract or freelance work only.", either: "You take employment or contract work."}[situation.engagement]);
    }
    if (situation.anyHours) {
      lines.push("You can work any hours.");
    } else if (situation.utcOffset !== null && situation.hoursStart !== null) {
      lines.push(`You can work ${Zones.clock(situation.hoursStart)} to ${Zones.clock(situation.hoursEnd)} at UTC${Zones.sign(situation.utcOffset)}.`);
    } else if (situation.utcOffset !== null) {
      lines.push(`Your time zone is UTC${Zones.sign(situation.utcOffset)}. Add the hours you can work to check overlaps.`);
    }
    if (situation.inPerson) {
      lines.push({never: "You cannot attend in person at all.", occasional: "You can travel a few times a year.", regular: "You can come to an office regularly."}[situation.inPerson]);
    }
    if (situation.languages.length) {
      const parts = [];
      for (const entry of situation.languages) {
        parts.push(`${Fit.LANGUAGES[entry.code]} (${entry.level})`);
      }
      lines.push(`Languages: ${parts.join(", ")}.`);
    }
    if (situation.ownEquipment !== null) {
      lines.push(situation.ownEquipment ? "You can use your own computer." : "You need the company to provide a computer.");
    }
    return lines;
  }

  static names(codes) {
    const out = [];
    for (const code of codes) {
      out.push(Geo.nameOf({kind: "country", code: code}));
    }
    return out.join(", ");
  }

  /**
   * Judge every finding of a scan against the situation.
   *
   * :param result: A scan result from Scanner.scan().
   * :param situation: The visitor's situation.
   * :return: {byId, verdict}. byId maps a finding's id to {state, reason}; state is
   *   "fits", "conflict", "check", "unknown" or "info".
   */
  static evaluate(result, situation) {
    const byId = {};
    const filled = Fit.filled(situation);
    let conflictsOnLimits = 0;
    let conflicts = 0;
    let toCheck = 0;
    let unknown = 0;
    for (const finding of result.findings) {
      const fit = Fit.judge(finding, situation);
      byId[finding.id] = fit;
      if (fit.state === "conflict") {
        conflicts += 1;
        if (finding.severity === "limit") {
          conflictsOnLimits += 1;
        }
      } else if (fit.state === "check") {
        toCheck += 1;
      } else if (fit.state === "unknown" && finding.severity !== "note") {
        unknown += 1;
      }
    }
    let verdict = null;
    if (!filled.any) {
      const counts = result.counts;
      verdict = {
        state: "no_situation",
        headline: counts.limit + counts.condition === 0
          ? "The scan found no limits or conditions in this text."
          : `The text holds ${Fit.count(counts.limit, "hard limit")} and ${Fit.count(counts.condition, "condition")}.`,
        detail: "Save your situation below to see which of them rule you out.",
      };
    } else if (conflictsOnLimits > 0) {
      verdict = {
        state: "closed",
        headline: "As written, this posting is not open to you.",
        detail: `${Fit.count(conflicts, "finding")} conflict${conflicts === 1 ? "s" : ""} with what you saved${toCheck + unknown ? `, and ${toCheck + unknown} more need${toCheck + unknown === 1 ? "s" : ""} a closer look` : ""}.`,
      };
    } else if (conflicts + toCheck + unknown > 0) {
      verdict = {
        state: "ask",
        headline: "Open with conditions. Ask before you apply.",
        detail: [
          conflicts ? `${Fit.count(conflicts, "condition")} conflict${conflicts === 1 ? "s" : ""} with what you saved` : "",
          toCheck ? `${Fit.count(toCheck, "point")} depend${toCheck === 1 ? "s" : ""} on details the text leaves out` : "",
          unknown ? `${Fit.count(unknown, "point")} cannot be judged until you add more of your situation` : "",
        ].filter(Boolean).join("; ") + ".",
      };
    } else {
      verdict = {
        state: "open",
        headline: "Nothing in this text rules you out.",
        detail: "Every limit and condition the scan found fits what you saved.",
      };
    }
    verdict.conflicts = conflicts;
    verdict.toCheck = toCheck + unknown;
    return {byId: byId, verdict: verdict};
  }

  static count(number, word) {
    return `${number} ${word}${number === 1 ? "" : "s"}`;
  }

  /**
   * Judge one finding.
   *
   * :return: {state, reason}.
   */
  static judge(finding, situation) {
    const method = Fit.JUDGES[finding.category];
    return method ? method(finding, situation) : Fit.say("info", "");
  }

  static say(state, reason) {
    return {state: state, reason: reason};
  }

  static location(finding, situation) {
    if (finding.kind === "abroad_ok") {
      return Fit.say("info", "Good news for anyone outside the company's country.");
    }
    if (finding.kind === "city_based") {
      return Fit.say("check", "Ask whether the job can be done away from that city.");
    }
    if (!finding.places || finding.places.length === 0) {
      return Fit.say("check", "The text does not list the places, so ask which ones count.");
    }
    if (situation.residence.length === 0) {
      return Fit.say("unknown", "Add where you live to check this.");
    }
    const answers = [];
    for (const code of situation.residence) {
      answers.push(Geo.covers(finding.places, code));
    }
    if (finding.kind === "location_excluded") {
      if (answers.every(Fit.isYes)) {
        return Fit.say("conflict", "Every country you saved is on the excluded list.");
      }
      return Fit.say("fits", "At least one country you saved is not excluded.");
    }
    if (finding.kind === "label_places") {
      return answers.some(Fit.isYes)
        ? Fit.say("fits", "A country you saved is named on the location line.")
        : Fit.say("check", "None of the countries you saved is named on the location line. Ask whether people elsewhere may apply.");
    }
    if (answers.some(Fit.isYes)) {
      if (/named states only/.test(finding.summary)) {
        return Fit.say("check", "A country you saved is listed, but only some of its states are allowed.");
      }
      return Fit.say("fits", "A country you saved is on the list.");
    }
    if (answers.some(Fit.isUnclear)) {
      return Fit.say("check", "A country you saved is counted in that region by some lists and not by others.");
    }
    return Fit.say("conflict", "None of the countries you saved is on the list.");
  }

  static isYes(answer) {
    return answer === "yes";
  }

  static isUnclear(answer) {
    return answer === "unclear";
  }

  static timezone(finding, situation) {
    if (finding.kind === "flexible") {
      return Fit.say("info", "Good news: no fixed hours.");
    }
    if (situation.anyHours) {
      return Fit.say("fits", "You saved that you can work any hours. Confirm they accept that from your zone.");
    }
    if (finding.kind === "hours_unzoned") {
      return Fit.say("check", "The text gives hours without a time zone, so ask which zone they mean.");
    }
    if (finding.kind === "zone_window" && finding.range) {
      if (situation.utcOffset === null) {
        return Fit.say("unknown", "Add your time zone to check this.");
      }
      if (situation.utcOffset >= finding.range[0] && situation.utcOffset <= finding.range[1]) {
        return Fit.say("fits", "Your saved time zone is inside that range.");
      }
      return Fit.say("conflict", "Your saved time zone is outside that range.");
    }
    if (situation.utcOffset === null || situation.hoursStart === null) {
      return Fit.say("unknown", "Add your time zone and the hours you can work to check this.");
    }
    const mine = {start: situation.hoursStart, end: situation.hoursEnd, offset: situation.utcOffset};
    const window = finding.window || Zones.BUSINESS;
    const range = finding.range || [0, 0];
    let best = 0;
    for (const offset of [range[0], range[1]]) {
      best = Math.max(best, Zones.overlap(mine, {start: window.start, end: window.end, offset: offset}));
    }
    const shared = `about ${Fit.hours(best)}`;
    const season = " Daylight saving can move this by an hour.";
    if (finding.kind === "overlap_hours") {
      if (best + 1e-9 >= finding.overlapHours) {
        return Fit.say("fits", `Your saved hours share ${shared} with a 9:00 to 17:00 day there.${season}`);
      }
      return Fit.say("conflict", `Your saved hours share only ${shared} with a 9:00 to 17:00 day there.${season}`);
    }
    if (finding.kind === "fixed_hours") {
      let length = window.end - window.start;
      if (length <= 0) {
        length += 24;
      }
      if (best + 1e-9 >= length) {
        return Fit.say("fits", `Your saved hours cover the whole window.${season}`);
      }
      if (best >= length / 2) {
        return Fit.say("check", `Your saved hours cover ${shared} of the ${Math.round(length * 4) / 4}-hour window, so ask how strict it is.${season}`);
      }
      return Fit.say("conflict", `Your saved hours cover only ${shared} of the ${Math.round(length * 4) / 4}-hour window.${season}`);
    }
    if (best >= 6) {
      return Fit.say("fits", `Your saved hours share ${shared} with a 9:00 to 17:00 day there.${season}`);
    }
    if (best >= 2) {
      return Fit.say("check", `Your saved hours share ${shared} with a 9:00 to 17:00 day there, and the text gives no number.${season}`);
    }
    return Fit.say("conflict", `Your saved hours share ${shared} with a 9:00 to 17:00 day there.${season}`);
  }

  static hours(value) {
    const rounded = Math.round(value * 4) / 4;
    return `${rounded} hour${rounded === 1 ? "" : "s"}`;
  }

  static inPerson(finding, situation) {
    if (finding.kind === "none_required") {
      return Fit.say("info", "Good news: no attendance asked.");
    }
    if (situation.inPerson === "") {
      return Fit.say("unknown", "Add whether you can attend in person to check this.");
    }
    const recurring = ["office_days", "hybrid", "onsite", "commute", "client_site", "monthly_days", "relocation"].includes(finding.kind);
    if (situation.inPerson === "never") {
      return Fit.say("conflict", "You saved that you cannot attend in person at all.");
    }
    if (recurring) {
      if (situation.inPerson === "occasional") {
        return Fit.say("conflict", "This asks for regular attendance, and you saved travel a few times a year only.");
      }
      return Fit.say("check", "Regular attendance works only if the office is near you. Check where it is.");
    }
    if (finding.kind === "offsite" || finding.kind === "travel") {
      const heavy = (finding.percent && finding.percent >= 25) || (finding.count && finding.count > 4);
      if (heavy && situation.inPerson === "occasional") {
        return Fit.say("check", "This is more travel than a few trips a year. Ask how much is really needed.");
      }
      if (!finding.percent && !finding.count) {
        return Fit.say("check", "The text does not say how often. Ask before you rely on it.");
      }
      return Fit.say("fits", "This fits the travel you saved.");
    }
    return Fit.say("check", "One visit may be possible for you. Ask where it is and who pays for the trip.");
  }

  static engagement(finding, situation) {
    if (finding.kind === "eor") {
      return Fit.say("info", "An employer of record can employ people in countries where the company has no entity.");
    }
    if (situation.engagement === "") {
      return finding.severity === "note" ? Fit.say("info", "") : Fit.say("unknown", "Add how you can be engaged to check this.");
    }
    const wants = situation.engagement;
    if (finding.kind === "employee_only") {
      return wants === "contractor" ? Fit.say("conflict", "You saved contract work only, and this takes employees only.") : Fit.say("fits", "You saved that employment works for you.");
    }
    if (finding.kind === "contractor_only") {
      return wants === "employee" ? Fit.say("conflict", "You saved employment only, and this engages contractors only.") : Fit.say("fits", "You saved that contract work suits you.");
    }
    if (finding.kind === "employee") {
      return wants === "contractor" ? Fit.say("check", "You saved contract work only. Ask whether a contract is possible.") : Fit.say("fits", "You saved that employment works for you.");
    }
    if (finding.kind === "contractor") {
      return wants === "employee" ? Fit.say("check", "You saved employment only. Ask whether employment is possible.") : Fit.say("fits", "You saved that contract work suits you.");
    }
    return Fit.say("info", "");
  }

  static authorization(finding, situation) {
    if (finding.kind === "sponsorship_available" || finding.kind === "background_check") {
      return Fit.say("info", "");
    }
    if (finding.kind === "clearance") {
      return Fit.say("check", "Clearances and export rules usually need citizenship or permanent residence. Ask what applies.");
    }
    if (!finding.places || finding.places.length === 0) {
      return Fit.say("check", "The text does not name the country, so ask which right to work is needed.");
    }
    if (situation.workAuth.length === 0) {
      return Fit.say("unknown", "Add where you can work without a visa to check this.");
    }
    let covered = false;
    for (const code of situation.workAuth) {
      if (Geo.covers(finding.places, code) === "yes") {
        covered = true;
      }
    }
    if (finding.kind === "citizenship") {
      return covered
        ? Fit.say("check", "You saved a right to work there, but the text asks for citizenship. Ask whether your status is enough.")
        : Fit.say("conflict", "None of the countries where you saved a right to work is named.");
    }
    return covered
      ? Fit.say("fits", "You saved a right to work in a country it names.")
      : Fit.say("conflict", "None of the countries where you saved a right to work is named.");
  }

  static language(finding, situation) {
    if (situation.languages.length === 0) {
      return Fit.say("unknown", "Add your languages to check this.");
    }
    const mine = situation.languages.find(Fit.sameCode.bind(null, finding.language));
    if (!mine) {
      return Fit.say("conflict", "This language is not among the ones you saved.");
    }
    if (!finding.level || Fit.LEVELS.indexOf(mine.level) >= Fit.LEVELS.indexOf(finding.level)) {
      return Fit.say("fits", "You saved this language at the level asked or higher.");
    }
    return Fit.say("check", "You saved this language at a lower level than the text asks. Ask how strictly the level is applied.");
  }

  static equipment(finding, situation) {
    if (finding.kind === "own_equipment") {
      if (situation.ownEquipment === null) {
        return Fit.say("unknown", "Add whether you can use your own computer to check this.");
      }
      return situation.ownEquipment ? Fit.say("fits", "You saved that you can use your own computer.") : Fit.say("conflict", "You saved that you need a computer from the company.");
    }
    return Fit.say("check", "Ask whether the equipment can be shipped to your country.");
  }

  static schedule() {
    return Fit.say("check", "Ask which hours the duty covers in your time zone.");
  }

  static pay() {
    return Fit.say("info", "Ask which pay band applies to where you live.");
  }

  static JUDGES = {
    location: Fit.location,
    timezone: Fit.timezone,
    in_person: Fit.inPerson,
    engagement: Fit.engagement,
    authorization: Fit.authorization,
    language: Fit.language,
    equipment: Fit.equipment,
    schedule: Fit.schedule,
    pay: Fit.pay,
  };
}
