// Registers this website's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
// Every action wraps a method of App.page, which the page's own buttons and forms call
// too, so the assistant and the page follow one set of rules.
import { App } from "./script.js";
import { Examples } from "./js/examples.js";
import { Fit } from "./js/fit.js";
import { Scanner } from "./js/scanner.js";

/**
 * Describes the site's operations as actions the agents can call.
 *
 * The runtime validates arguments against inputSchema before execute runs, and asks the
 * visitor to confirm "irreversible" actions first. No result here holds the values of
 * the visitor's saved situation: results say which parts are filled in and how each
 * finding fits.
 */
export class SiteActions {
  /**
   * The parts of the situation that website_update_situation can clear.
   */
  static CLEARABLE = ["residence", "workAuth", "engagement", "timeZone", "hours", "inPerson", "languages", "ownEquipment"];

  /**
   * The posting fields shared by the two actions that read a posting.
   */
  static POSTING_INPUT = {
    type: "object",
    additionalProperties: false,
    required: ["text"],
    properties: {
      text: {
        type: "string",
        minLength: Scanner.MIN_TEXT,
        maxLength: Scanner.MAX_TEXT,
        description: "The posting's full text, exactly as given, in its own language. Never translate or shorten it: the quotes in the result come from this text.",
      },
      title: {
        type: "string",
        maxLength: 160,
        description: "The job title, if known.",
      },
      label: {
        type: "string",
        maxLength: 160,
        description: "The location line shown beside the title on the job board, such as \"Remote - Worldwide\", if the visitor gave one.",
      },
    },
  };

  /**
   * Register every site action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.scanTextAction());
    actions.register(SiteActions.checkPostingAction());
    actions.register(SiteActions.checkExampleAction());
    actions.register(SiteActions.updateSituationAction());
    actions.register(SiteActions.saveCheckAction());
    actions.register(SiteActions.removeSavedAction());
    actions.register(SiteActions.openQuestionsAction());
    actions.register(SiteActions.putNoteAction());
    actions.register(SiteActions.deleteAllAction());
  }

  static readStateAction() {
    return {
      name: "get_desk_state",
      description: "Read this page now: today's date, the posting on the page with every finding (category, severity, summary, exact quote, fit), the verdict, which parts of the visitor's situation are saved (never their values), the saved checks with ids, the draft message, the page version, and what this site cannot do. Call it before you answer about the posting, the fit or the saved checks, and again in each turn that needs it: the visitor can also use the page.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.readState,
    };
  }

  static readState() {
    return App.page.getState();
  }

  static scanTextAction() {
    return {
      name: "scan_posting_text",
      description: "Read a job posting's text with this site's scanner, without changing the page. Returns the remote claim, how the headline and the fine print differ, each finding with its exact quote and line, what the text does not mention, and questions for the employer. The scanner is plain code, not a model, and reads English, Japanese, Chinese, German and Spanish. Use it to compare a second posting. To show a posting on this page, call website_check_posting instead.",
      effect: "read",
      inputSchema: SiteActions.POSTING_INPUT,
      execute: SiteActions.scanText,
    };
  }

  static scanText(args) {
    return App.page.scanText(args);
  }

  static checkPostingAction() {
    return {
      name: "check_posting",
      description: "Call it only when the visitor asks to have a posting checked. With text, it puts that text in the page's posting form. Without text, it checks what the visitor already pasted into that form. Shows the findings on the page in place of the last posting. Returns the findings as website_scan_posting_text does, with the new page version, or ok false with a reason. It does not save the check.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: SiteActions.POSTING_INPUT.properties,
      },
      execute: SiteActions.checkPosting,
    };
  }

  static checkPosting(args) {
    if (args.text === undefined) {
      return App.page.checkBox(args);
    }
    return App.page.checkPosting(args);
  }

  static checkExampleAction() {
    const ids = [];
    for (const example of Examples.LIST) {
      ids.push(example.id);
    }
    return {
      name: "check_example",
      description: "Call it only when the visitor asks to try an example. Puts one of the site's made-up postings on the page and shows its findings in place of the last posting. Say that the example is made up.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        properties: {
          id: {
            type: "string",
            enum: ids,
            description: "The example's id.",
          },
        },
      },
      execute: SiteActions.checkExample,
    };
  }

  static checkExample(args) {
    const example = Examples.get(args.id);
    if (!example) {
      return {ok: false, field: "id", reason: "There is no example with that id."};
    }
    return App.page.checkPosting({text: example.text, title: example.title, label: example.label});
  }

  static updateSituationAction() {
    return {
      name: "update_situation",
      description: "Call it only when the visitor asks you to save something about their own situation. Give only the parts they stated: the others stay. Never guess a part or take one from a posting. Saves them in this browser and marks each finding on the page as fitting or not. Returns which parts are saved (not their values) and the new verdict, or ok false with a reason.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          residence: {
            type: "string",
            maxLength: 200,
            description: "Countries the visitor lives in or works from: English names or ISO codes with commas. At most 8.",
          },
          workAuth: {
            type: "string",
            maxLength: 400,
            description: "Countries where the visitor can work without a visa, in the same form.",
          },
          engagement: {
            type: "string",
            enum: Fit.ENGAGEMENTS,
            description: "employee: employment only. contractor: contract or freelance only. either: both.",
          },
          inPerson: {
            type: "string",
            enum: Fit.IN_PERSON,
            description: "never: cannot come in person. occasional: a few trips a year. regular: office days are fine.",
          },
          utcOffset: {
            type: "number",
            minimum: -12,
            maximum: 14,
            description: "The visitor's time zone as hours from UTC, such as 7, 9, 5.75 or -5. Ask if they named no zone or city.",
          },
          hoursStart: {
            type: "number",
            minimum: 0,
            maximum: 24,
            description: "The hour they can start work, in their own time, in quarter hours, such as 9 or 13.5. Give it with hoursEnd.",
          },
          hoursEnd: {
            type: "number",
            minimum: 0,
            maximum: 24,
            description: "The hour they stop. It may be smaller than hoursStart for hours past midnight.",
          },
          anyHours: {
            type: "boolean",
            description: "true when they can work any hours.",
          },
          languages: {
            type: "string",
            maxLength: 300,
            description: "Their languages with a level each, such as \"English fluent, Japanese native\". Levels: conversational, business, fluent, native. Replaces the saved list.",
          },
          ownEquipment: {
            type: "boolean",
            description: "true when they can use their own computer, false when they need one from the company.",
          },
          clear: {
            type: "array",
            maxItems: SiteActions.CLEARABLE.length,
            items: {type: "string", enum: SiteActions.CLEARABLE},
            description: "Parts to forget, when the visitor asks.",
          },
        },
      },
      execute: SiteActions.updateSituation,
    };
  }

  /**
   * Turn the action's arguments into the change that the page's own form makes.
   *
   * :param args: The validated arguments.
   * :return: What App.page.updateSituation() returns.
   */
  static updateSituation(args) {
    const patch = {};
    for (const [key, value] of Object.entries(args)) {
      if (key !== "clear") {
        patch[key] = value;
      }
    }
    const cleared = {
      residence: {residence: []},
      workAuth: {workAuth: []},
      engagement: {engagement: ""},
      timeZone: {utcOffset: null},
      hours: {hoursStart: null, hoursEnd: null, anyHours: false},
      inPerson: {inPerson: ""},
      languages: {languages: []},
      ownEquipment: {ownEquipment: null},
    };
    for (const part of args.clear || []) {
      for (const [key, value] of Object.entries(cleared[part])) {
        if (Object.hasOwn(patch, key)) {
          return {ok: false, field: "clear", reason: `Either give a new value for ${part} or clear it, not both.`};
        }
        patch[key] = value;
      }
    }
    return App.page.updateSituation(patch);
  }

  static saveCheckAction() {
    return {
      name: "save_check",
      description: `Call it only when the visitor asks to save the check that is on the page. Adds it to the saved checks in this browser (at most ${App.MAX_SAVED}). Returns the saved list with ids, or ok false with a reason.`,
      effect: "write",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.saveCheck,
    };
  }

  static saveCheck() {
    return App.page.saveCheck();
  }

  static removeSavedAction() {
    return {
      name: "remove_saved_check",
      description: "Call it only when the visitor asks to remove one saved check. Takes its id from website_get_desk_state. Returns the updated list, or ok false with a reason.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        properties: {
          id: {
            type: "string",
            minLength: 2,
            maxLength: 12,
            description: "The saved check's id, such as c2, from website_get_desk_state.",
          },
        },
      },
      execute: SiteActions.removeSaved,
    };
  }

  static removeSaved(args) {
    return App.page.removeSaved(args.id);
  }

  static openQuestionsAction() {
    return {
      name: "get_open_questions",
      description: "Read what a message to the recruiter should ask about the posting on the page: the questions the text leaves open, each with its reason, the findings that conflict with the visitor or need checking, each with its quote, and the posting's language. Call it before you write the draft message. Returns ok false when no posting is on the page.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.openQuestions,
    };
  }

  static openQuestions() {
    return App.page.openQuestions();
  }

  static putNoteAction() {
    return {
      name: "put_note_draft",
      description: `Call it only when the visitor asks for a message to the recruiter. Puts your draft in the page's "Message to the recruiter" box, replacing what was there, so the visitor can edit and copy it. Nothing is sent to anyone. Keep the draft under ${App.NOTE_MAX} characters. Returns the new page version. To read the current draft, call website_get_desk_state.`,
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["text"],
        properties: {
          text: {
            type: "string",
            maxLength: App.NOTE_MAX,
            description: "The whole draft as plain text, with line breaks. No Markdown.",
          },
        },
      },
      execute: SiteActions.putNote,
    };
  }

  static putNote(args) {
    return App.page.setNote(args.text);
  }

  static deleteAllAction() {
    return {
      name: "delete_all_data",
      description: "Call it only when the visitor asks to delete everything this site saved in their browser: the saved situation, every saved check and the draft message. It cannot be undone. In the turn you call it, first call website_get_desk_state and wait for its result: this needs its current version, and results from earlier turns are not kept. The browser asks the visitor to confirm. The site refuses a stale expectedVersion. Returns what was deleted.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["expectedVersion"],
        properties: {
          expectedVersion: {
            type: "integer",
            minimum: 0,
            description: "The latest version in this turn: from website_get_desk_state, or from a change made after that read.",
          },
        },
      },
      execute: SiteActions.deleteAll,
    };
  }

  static deleteAll(args) {
    return App.page.deleteAll(args);
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
