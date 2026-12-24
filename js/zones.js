// Time zone names, clock times and overlap arithmetic for the posting scanner.
// Offsets are standard-time hours from UTC. Daylight saving moves many of them by one
// hour for part of the year, so results built on them say "about".

/**
 * Reads time zones and working hours from a sentence, and works out how many hours two
 * daily windows share.
 */
export class Zones {
  /**
   * Abbreviations as written in capitals, with their standard offset.
   */
  static ABBREVIATIONS = {
    ET: [-5, "US Eastern Time"], EST: [-5, "US Eastern Time"], EDT: [-4, "US Eastern Daylight Time"],
    CT: [-6, "US Central Time"], CDT: [-5, "US Central Daylight Time"],
    MT: [-7, "US Mountain Time"], MST: [-7, "US Mountain Time"], MDT: [-6, "US Mountain Daylight Time"],
    PT: [-8, "US Pacific Time"], PST: [-8, "US Pacific Time"], PDT: [-7, "US Pacific Daylight Time"],
    GMT: [0, "GMT"], UTC: [0, "UTC"], WET: [0, "Western European Time"], BST: [1, "British Summer Time"],
    CET: [1, "Central European Time"], MEZ: [1, "Central European Time"], CEST: [2, "Central European Summer Time"],
    MESZ: [2, "Central European Summer Time"], EET: [2, "Eastern European Time"], EEST: [3, "Eastern European Summer Time"],
    MSK: [3, "Moscow Time"], GST: [4, "Gulf Standard Time"], ICT: [7, "Indochina Time"], WIB: [7, "Western Indonesia Time"],
    SGT: [8, "Singapore Time"], HKT: [8, "Hong Kong Time"], PHT: [8, "Philippine Time"], AWST: [8, "Australian Western Time"],
    JST: [9, "Japan Standard Time"], KST: [9, "Korea Standard Time"], AEST: [10, "Australian Eastern Time"],
    AEDT: [11, "Australian Eastern Daylight Time"], NZST: [12, "New Zealand Time"], NZDT: [13, "New Zealand Daylight Time"],
  };

  /**
   * Zones and regions written out in words: pattern, label, lowest and highest offset.
   */
  static NAMED = [
    [/\bEastern\s+(?:Standard\s+|Daylight\s+)?(?:Time|time\s?zone|hours)\b|\bEast\s+Coast\b/i, "US Eastern Time", -5, -5],
    [/\bCentral\s+(?:Standard\s+|Daylight\s+)?(?:Time|time\s?zone)\b(?!\s+Europe)/i, "US Central Time", -6, -6],
    [/\bMountain\s+(?:Standard\s+|Daylight\s+)?(?:Time|time\s?zone)\b/i, "US Mountain Time", -7, -7],
    [/\bPacific\s+(?:Standard\s+|Daylight\s+)?(?:Time|time\s?zone|hours)\b|\bWest\s+Coast\b/i, "US Pacific Time", -8, -8],
    [/\b(?:U\.?S\.?|US|American|North\s+American|United\s+States)\s+(?:business\s+|working\s+|work\s+|office\s+)?(?:hours|time\s?zones?)\b|\b(?:hours|time\s?zones?)\s+in\s+(?:the\s+)?(?:US|U\.S\.|United\s+States|North\s+America)\b/i, "US time zones", -8, -5],
    [/\b(?:European|EU|Europe(?:'s)?|EMEA)\s+(?:business\s+|working\s+|work\s+|office\s+|friendly\s+)?(?:hours|time\s?zones?)\b|\b(?:hours|time\s?zones?)\s+in\s+Europe\b|\bCentral\s+European\s+Time\b|mitteleuropäische[rn]?\s+Zeit|deutsche[rn]?\s+(?:Zeit|Arbeitszeiten|Geschäftszeiten)/i, "European time zones", 0, 2],
    [/\b(?:UK|British|London)\s+(?:business\s+|working\s+|office\s+)?(?:hours|time)\b/i, "UK time", 0, 0],
    [/\b(?:APAC|Asia[- ]Pacific|Asian?)\s+(?:business\s+|working\s+|office\s+|friendly\s+)?(?:hours|time\s?zones?)\b/i, "Asia-Pacific time zones", 5.5, 12],
    [/\b(?:LATAM|Latin\s+American?)\s+(?:business\s+|working\s+)?(?:hours|time\s?zones?)\b/i, "Latin American time zones", -6, -3],
    [/\bJapan(?:ese)?\s+(?:Standard\s+)?(?:Time|business\s+hours|working\s+hours|hours)\b|日本時間|日本の(?:営業|業務|勤務)時間/i, "Japan Standard Time", 9, 9],
    [/北京时间|中国时间|东八区|China\s+Standard\s+Time|Beijing\s+time/i, "China Standard Time", 8, 8],
    [/\bSingapore\s+(?:time|hours)\b/i, "Singapore Time", 8, 8],
    [/\bIndia(?:n)?\s+(?:Standard\s+)?(?:Time|hours)\b/i, "India Standard Time", 5.5, 5.5],
    [/\bAustralian\s+Eastern\b|\bSydney\s+time\b/i, "Australian Eastern Time", 10, 10],
  ];

  /**
   * The working day assumed when a posting asks for overlap without giving hours.
   */
  static BUSINESS = {start: 9, end: 17};

  /**
   * Find the time zones a sentence names.
   *
   * :param norm: The sentence.
   * :param whole: The whole posting, to settle abbreviations with two meanings.
   * :return: {list, range, text, at, assumed}. list holds {label, offset}; range is the
   *   lowest and highest offset; assumed is true when no zone is written and the
   *   posting's language gives the zone.
   */
  static find(norm, whole = "") {
    const list = [];
    let at = -1;
    const note = Zones.note.bind(null, list);
    for (const match of norm.matchAll(/(?<![\p{L}\p{N}\/])(ET|EST|EDT|CT|CST|CDT|MT|MST|MDT|PT|PST|PDT|GMT|UTC|WET|BST|CET|MEZ|CEST|MESZ|EET|EEST|MSK|GST|IST|ICT|WIB|SGT|HKT|PHT|AWST|JST|KST|AEST|AEDT|NZST|NZDT)(?![\p{L}\p{N}\/])/gu)) {
      const name = match[1];
      const rest = norm.slice(match.index + name.length);
      if ((name === "UTC" || name === "GMT") && /^\s*[+\-−–]\s*\d/.test(rest)) {
        continue;
      }
      if (at < 0) {
        at = match.index;
      }
      if (name === "CST") {
        if (/China|Beijing|Shanghai|北京|中国|上海/.test(whole || norm)) {
          note("China Standard Time (CST)", 8);
        } else {
          note("US Central Time (CST)", -6);
        }
      } else if (name === "IST") {
        if (/Israel|Tel\s+Aviv/.test(whole || norm)) {
          note("Israel Standard Time (IST)", 2);
        } else if (/Ireland|Dublin|Irish/.test(whole || norm)) {
          note("Irish Standard Time (IST)", 1);
        } else {
          note("India Standard Time (IST)", 5.5);
        }
      } else {
        note(`${Zones.ABBREVIATIONS[name][1]} (${name})`, Zones.ABBREVIATIONS[name][0]);
      }
    }
    for (const match of norm.matchAll(/\b(?:UTC|GMT)\s*([+\-−–])\s*(\d{1,2})(?::?(\d{2}))?(?!\d)/g)) {
      if (at < 0) {
        at = match.index;
      }
      const offset = Zones.offset(match[1], match[2], match[3]);
      note(`UTC${Zones.sign(offset)}`, offset);
    }
    for (const [pattern, label, low, high] of Zones.NAMED) {
      const match = pattern.exec(norm);
      if (match) {
        if (at < 0) {
          at = match.index;
        }
        if (low === high) {
          note(label, low);
        } else {
          note(label, low);
          note(label, high);
        }
      }
    }
    if (list.length === 0) {
      return Zones.assume(norm);
    }
    let low = list[0].offset;
    let high = list[0].offset;
    const labels = [];
    for (const zone of list) {
      low = Math.min(low, zone.offset);
      high = Math.max(high, zone.offset);
      if (!labels.includes(zone.label)) {
        labels.push(zone.label);
      }
    }
    const offsets = low === high ? `UTC${Zones.sign(low)}` : `UTC${Zones.sign(low)} to UTC${Zones.sign(high)}`;
    const text = labels.join(" or ");
    return {
      list: list,
      range: [low, high],
      text: /UTC[+\-−]|^UTC$/.test(text) && labels.length === 1 ? text : `${text} (${offsets})`,
      at: Math.max(0, at),
      assumed: false,
    };
  }

  static note(list, label, offset) {
    for (const zone of list) {
      // One name per offset: "US Eastern Time (ET)" already covers "Eastern Time".
      if (zone.offset === offset) {
        return;
      }
    }
    list.push({label: label, offset: offset});
  }

  /**
   * With no zone written, read a Japanese sentence as Japan time, a Chinese one as China
   * time and a German one as Central European Time.
   */
  static assume(norm) {
    const none = {list: [], range: null, text: "", at: 0, assumed: false};
    if (/[\u3040-\u30ff]/.test(norm) || /(?:勤務|就業|稼働|営業)時間/.test(norm)) {
      return {list: [], range: [9, 9], text: "Japan Standard Time (UTC+9)", at: 0, assumed: true};
    }
    if (/(?:工作|上班|办公)时间/.test(norm)) {
      return {list: [], range: [8, 8], text: "China Standard Time (UTC+8)", at: 0, assumed: true};
    }
    if (/\bUhr\b|Kernarbeitszeit|Kernzeit/.test(norm)) {
      return {list: [], range: [1, 1], text: "Central European Time (UTC+1)", at: 0, assumed: true};
    }
    return none;
  }

  static offset(sign, hours, minutes) {
    const value = Number(hours) + (minutes ? Number(minutes) / 60 : 0);
    return sign === "+" ? value : -value;
  }

  /**
   * Write an offset as +9, -5 or +5:30.
   */
  static sign(offset) {
    const whole = Math.trunc(Math.abs(offset));
    const minutes = Math.round((Math.abs(offset) - whole) * 60);
    const text = minutes ? `${whole}:${String(minutes).padStart(2, "0")}` : String(whole);
    if (offset === 0) {
      return "+0";
    }
    return `${offset < 0 ? "-" : "+"}${text}`;
  }

  /**
   * Write an hour of the day as 9:00 or 17:30.
   */
  static clock(hours) {
    const whole = Math.floor(hours);
    const minutes = Math.round((hours - whole) * 60);
    return `${whole}:${String(minutes).padStart(2, "0")}`;
  }

  /**
   * Find a pair of offsets such as "UTC-3 to UTC+2" or "between GMT-6 and GMT+4".
   *
   * :return: {range, at}, or null.
   */
  static offsetSpan(norm) {
    const match = /\b(?:UTC|GMT)\s*([+\-−–])\s*(\d{1,2})(?::?(\d{2}))?\s*(?:(?:to|and|through|until|bis|y|a)\s*(?:UTC|GMT)?|(?:-|–|—|~|〜)\s*(?:UTC|GMT))\s*([+\-−–])\s*(\d{1,2})(?::?(\d{2}))?(?!\d)/i.exec(norm);
    if (!match) {
      return null;
    }
    const first = Zones.offset(match[1], match[2], match[3]);
    const second = Zones.offset(match[4], match[5], match[6]);
    return {
      range: [Math.min(first, second), Math.max(first, second)],
      at: match.index,
    };
  }

  /**
   * Find working hours written as clock times, such as "9am to 5pm", "10:00-19:00",
   * "10時〜19時" or "9 bis 17 Uhr". A bare "3-5" is not a time.
   *
   * :return: {start, end, at} in hours of the day, or null.
   */
  static clockWindow(norm) {
    const separator = "(?:to|until|till|through|bis|a|-|–|—|~|〜|~|から)";
    const meridiem = "(a\\.?m\\.?|p\\.?m\\.?)";
    let match = new RegExp(`\\b(\\d{1,2})(?::(\\d{2}))?\\s*${meridiem}\\s*${separator}\\s*(\\d{1,2})(?::(\\d{2}))?\\s*${meridiem}`, "i").exec(norm);
    if (match) {
      return Zones.window(match.index, Zones.twelve(match[1], match[2], match[3]), Zones.twelve(match[4], match[5], match[6]));
    }
    match = new RegExp(`\\b(\\d{1,2})(?::(\\d{2}))?\\s*${separator}\\s*(\\d{1,2})(?::(\\d{2}))?\\s*${meridiem}`, "i").exec(norm);
    if (match) {
      const end = Zones.twelve(match[3], match[4], match[5]);
      let start = Number(match[1]) + (match[2] ? Number(match[2]) / 60 : 0);
      // "1-5pm" is an afternoon; "9-5pm" starts in the morning.
      if (/p/i.test(match[5]) && start < Number(match[3]) && start < 12) {
        start += 12;
      }
      return Zones.window(match.index, start, end);
    }
    match = new RegExp(`(?<![\\d:])(\\d{1,2}):(\\d{2})\\s*(?:Uhr\\s*)?${separator}\\s*(\\d{1,2}):(\\d{2})(?![\\d:])`, "i").exec(norm);
    if (match) {
      return Zones.window(match.index, Number(match[1]) + Number(match[2]) / 60, Number(match[3]) + Number(match[4]) / 60);
    }
    match = /(\d{1,2})時(?:(\d{2})分)?\s*(?:~|〜|-|–|―|ー|~|から)\s*(\d{1,2})時(?:(\d{2})分)?/.exec(norm);
    if (match) {
      return Zones.window(match.index, Number(match[1]) + (match[2] ? Number(match[2]) / 60 : 0), Number(match[3]) + (match[4] ? Number(match[4]) / 60 : 0));
    }
    match = /\b(\d{1,2})(?::(\d{2}))?\s*(?:Uhr\s*)?(?:bis|-|–)\s*(\d{1,2})(?::(\d{2}))?\s*Uhr\b/i.exec(norm);
    if (match) {
      return Zones.window(match.index, Number(match[1]) + (match[2] ? Number(match[2]) / 60 : 0), Number(match[3]) + (match[4] ? Number(match[4]) / 60 : 0));
    }
    match = /\b(\d{1,2})\s*(?:to|-|–)\s*(\d{1,2})\s*(?:ET|EST|EDT|PT|PST|PDT|CT|CST|CET|CEST|GMT|UTC|JST|IST|SGT|AEST)\b/.exec(norm);
    if (match) {
      const start = Number(match[1]);
      let end = Number(match[2]);
      if (end <= start) {
        end += 12;
      }
      return Zones.window(match.index, start, end);
    }
    return null;
  }

  static twelve(hours, minutes, meridiem) {
    let value = Number(hours) % 12;
    if (/p/i.test(meridiem)) {
      value += 12;
    }
    return value + (minutes ? Number(minutes) / 60 : 0);
  }

  static window(at, start, end) {
    if (start > 24 || end > 24 || start === end) {
      return null;
    }
    return {start: start, end: end, at: at};
  }

  /**
   * Work out how many hours a day two windows share.
   *
   * :param first: {start, end, offset}: local hours and that place's UTC offset.
   * :param second: The other window, in the same form.
   * :return: The shared hours, from 0 to 24.
   */
  static overlap(first, second) {
    const a = Zones.minutes(first);
    const b = Zones.minutes(second);
    let shared = 0;
    for (let minute = 0; minute < 1440; minute += 15) {
      if (a[minute / 15] && b[minute / 15]) {
        shared += 15;
      }
    }
    return shared / 60;
  }

  /**
   * Mark the quarter hours of the UTC day a window covers. A window whose end is not
   * after its start runs past midnight.
   */
  static minutes(window) {
    const marks = new Array(96).fill(false);
    let start = window.start;
    let end = window.end;
    if (end <= start) {
      end += 24;
    }
    for (let hour = start; hour < end - 1e-9; hour += 0.25) {
      const utc = (((hour - window.offset) % 24) + 24) % 24;
      marks[Math.floor(utc * 4 + 1e-9) % 96] = true;
    }
    return marks;
  }
}
