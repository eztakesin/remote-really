// The one action this site shares with other agent sites, through its action bridge.
// The build names this file in bridge/agent-manifest.json. When another site's assistant
// calls this site, the bridge loads it in a hidden frame on this site's origin, which has
// no page. Only the names in the manifest's "actions.agentTools" reach a caller's agents.
//
// This module imports the scanner and nothing else of the site: not script.js, not the
// page, not the visitor's storage. The read works on the text the caller sends.
import { Fit } from "../js/fit.js";
import { Report } from "../js/report.js";
import { Scanner } from "../js/scanner.js";

/**
 * Shares the posting scan with the sites that call this site's network.
 *
 * A caller's agent runs it from the caller's page. It runs here, in a hidden frame on
 * this site's origin, with this site's own scanner. It never reads what a visitor saved
 * on this site: the frame shares the origin's storage, so this file must not touch it.
 */
export class BridgeActions {
  /**
   * Every site on the web. The scan returns only what follows from the text the caller
   * sends, so there is nothing of this site's or of a visitor's to protect.
   */
  static EVERY_SITE = ["*"];

  /**
   * Register the shared read.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(BridgeActions.scanTextAction());
  }

  /**
   * Describe the shared read. The page's own action has the same name and input, so the
   * network's instructions fit both.
   *
   * :return: The action definition.
   */
  static scanTextAction() {
    return {
      name: "scan_posting_text",
      description: "Read a job posting's text with this site's scanner and return what it found: the remote claim, the tension between the headline and the fine print, each finding with its exact quote and line, what the text does not mention, and questions to ask the employer. The scanner is plain code, not a model, and reads English, Japanese, Chinese, German and Spanish. It changes nothing and keeps nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["text"],
        properties: {
          text: {
            type: "string",
            minLength: Scanner.MIN_TEXT,
            maxLength: Scanner.MAX_TEXT,
            description: "The posting's full text, exactly as it was given, in its own language. Do not translate, shorten or tidy it: the quotes in the result come from this text.",
          },
          title: {
            type: "string",
            maxLength: 160,
            description: "The job title, if it is known.",
          },
          label: {
            type: "string",
            maxLength: 160,
            description: "The short location line shown beside the title on the job board, such as \"Remote - Worldwide\", if it is known.",
          },
        },
      },
      execute: BridgeActions.scanText,
    };
  }

  /**
   * Scan the caller's text. No situation is compared: the caller's visitor saved none
   * here, and one saved on this site by the same person is not read.
   *
   * :param args: The validated arguments with text and the optional title and label.
   * :return: {ok: true, result} with the findings, or {ok: false, reason, field}.
   */
  static scanText(args) {
    const scan = Scanner.scan(args.text, {title: args.title || "", label: args.label || ""});
    if (!scan.ok) {
      return scan;
    }
    return {
      ok: true,
      result: Report.forAgent(scan, Fit.evaluate(scan, Fit.empty())),
    };
  }
}

// The bridge calls the module's registerActions export.
export const registerActions = BridgeActions.registerActions;
