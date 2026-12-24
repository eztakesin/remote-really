// Turns a scan and its verdict into what an agent reads, and into a Markdown report.
import { Scanner } from "./scanner.js";

/**
 * Shapes scan results for agents and for the downloadable report.
 */
export class Report {
  static SEVERITY = {
    limit: "Hard limit",
    condition: "Condition",
    note: "Note",
  };

  static FIT = {
    fits: "Fits you",
    conflict: "Conflicts with what you saved",
    check: "Check this",
    unknown: "Add your situation to judge this",
    info: "",
  };

  /**
   * Find a category's label.
   */
  static categoryLabel(key) {
    for (const category of Scanner.CATEGORIES) {
      if (category.key === key) {
        return category.label;
      }
    }
    return key;
  }

  /**
   * Build the plain data an agent gets for a scan: the findings with their quotes and,
   * for each, whether it fits the visitor. It never holds the visitor's saved values.
   *
   * :param scan: A result from Scanner.scan() with ok true.
   * :param fit: The result of Fit.evaluate() for that scan.
   * :return: Plain JSON data.
   */
  static forAgent(scan, fit) {
    const findings = [];
    for (const finding of scan.findings) {
      const judged = fit.byId[finding.id];
      findings.push({
        id: finding.id,
        category: Report.categoryLabel(finding.category),
        kind: finding.kind,
        severity: finding.severity,
        summary: finding.summary,
        quote: finding.quote,
        line: finding.line,
        fit: judged.state,
        fitReason: judged.reason,
      });
    }
    const questions = [];
    for (const question of scan.questions) {
      questions.push({ask: question.text, why: question.reason});
    }
    return {
      title: scan.title,
      locationLine: scan.label,
      language: scan.languageName,
      characters: scan.characters,
      headline: scan.scope.headline,
      remoteClaim: scan.scope.says,
      tension: scan.scope.tension,
      scopeSummary: scan.scope.summary,
      verdict: {
        state: fit.verdict.state,
        headline: fit.verdict.headline,
        detail: fit.verdict.detail,
      },
      counts: scan.counts,
      findings: findings,
      notMentioned: scan.notMentioned,
      questionsToAsk: questions,
      limitsOfThisScan: scan.tips,
    };
  }

  /**
   * Write the questions as numbered lines, for the clipboard.
   */
  static questionsText(scan) {
    const lines = [];
    let number = 0;
    for (const question of scan.questions) {
      number += 1;
      lines.push(`${number}. ${question.text}`);
    }
    return lines.join("\n");
  }

  /**
   * Write a scan as a Markdown report.
   *
   * :param scan: A result from Scanner.scan() with ok true.
   * :param fit: The result of Fit.evaluate() for that scan.
   * :param checkedOn: The date of the check, as text.
   * :return: The report's Markdown.
   */
  static markdown(scan, fit, checkedOn) {
    const lines = [];
    lines.push(`# Remote, Really? ${scan.title || "Posting"}`);
    lines.push("");
    if (scan.label) {
      lines.push(`- Location line on the posting: ${scan.label}`);
    }
    lines.push(`- Checked on: ${checkedOn}`);
    lines.push(`- Language of the text: ${scan.languageName}`);
    lines.push("");
    lines.push(`## ${scan.scope.headline}`);
    lines.push("");
    lines.push(scan.scope.summary);
    lines.push("");
    const judged = fit.verdict.state !== "no_situation";
    lines.push(judged ? `**${fit.verdict.headline}** ${fit.verdict.detail}` : `**${fit.verdict.headline}**`);
    let category = "";
    for (const finding of scan.findings) {
      if (finding.category !== category) {
        category = finding.category;
        lines.push("");
        lines.push(`### ${Report.categoryLabel(category)}`);
        lines.push("");
      }
      const mark = fit.byId[finding.id];
      lines.push(`- **${Report.SEVERITY[finding.severity]}:** ${finding.summary}`);
      lines.push(`  > ${finding.quote.replace(/\n/g, " ")} (${finding.line ? `line ${finding.line}` : "location line"})`);
      if (judged && Report.FIT[mark.state]) {
        lines.push(`  ${Report.FIT[mark.state]}. ${mark.reason}`.trimEnd());
      }
    }
    lines.push("");
    if (scan.notMentioned.length) {
      lines.push(`Not mentioned in the text: ${scan.notMentioned.join(", ")}.`);
      lines.push("");
    }
    if (scan.questions.length) {
      lines.push("## Ask before you apply");
      lines.push("");
      lines.push(Report.questionsText(scan));
      lines.push("");
    }
    for (const tip of scan.tips) {
      lines.push(`_${tip}_`);
      lines.push("");
    }
    return lines.join("\n");
  }
}
