// Scans a job posting from the command line with the site's own scanner.
// Run: node tools/scan.mjs posting.txt
//      node tools/scan.mjs posting.txt --label "Remote - Worldwide" --title "Backend Engineer"
//      cat posting.txt | node tools/scan.mjs -
//      node tools/scan.mjs posting.txt --json
// Nothing leaves your computer: the scanner is plain code with no network calls.
import { readFile } from "node:fs/promises";
import { Fit } from "../js/fit.js";
import { Report } from "../js/report.js";
import { Scanner } from "../js/scanner.js";

/**
 * The command-line front end of the scanner.
 */
class ScanTool {
  /**
   * Read the whole of standard input as text.
   */
  static async readInput() {
    const parts = [];
    for await (const chunk of process.stdin) {
      parts.push(chunk);
    }
    return Buffer.concat(parts).toString("utf8");
  }

  /**
   * Read the options that follow the file name.
   *
   * :return: {file, label, title, json}.
   * :raises Error: When an option is unknown or has no value.
   */
  static options(args) {
    const options = {file: "", label: "", title: "", json: false};
    for (let index = 0; index < args.length; index += 1) {
      const arg = args[index];
      if (arg === "--json") {
        options.json = true;
      } else if (arg === "--label" || arg === "--title") {
        index += 1;
        if (args[index] === undefined) {
          throw new Error(`${arg} needs a value.`);
        }
        options[arg.slice(2)] = args[index];
      } else if (arg.startsWith("--")) {
        throw new Error(`Unknown option ${arg}.`);
      } else if (!options.file) {
        options.file = arg;
      } else {
        throw new Error("Give one file, or - for standard input.");
      }
    }
    if (!options.file) {
      throw new Error("Usage: node tools/scan.mjs <posting.txt | -> [--label <location line>] [--title <job title>] [--json]");
    }
    return options;
  }

  static async run() {
    let options = null;
    try {
      options = ScanTool.options(process.argv.slice(2));
    } catch (error) {
      console.error(error.message);
      process.exitCode = 2;
      return;
    }
    const text = options.file === "-" ? await ScanTool.readInput() : await readFile(options.file, "utf8");
    const scan = Scanner.scan(text, {label: options.label, title: options.title});
    if (!scan.ok) {
      console.error(scan.reason);
      process.exitCode = 1;
      return;
    }
    const fit = Fit.evaluate(scan, Fit.empty());
    if (options.json) {
      console.log(JSON.stringify(Report.forAgent(scan, fit), null, 2));
      return;
    }
    console.log(Report.markdown(scan, fit, new Date().toISOString().slice(0, 10)));
  }
}

await ScanTool.run();
