# Remote, Really?

**The job says remote. What does the text say?**

Paste a "remote" job posting. Plain code reads its fine print and quotes every line it
found: where you may live, which hours you must keep, when you must show up, how you are
engaged, which work permits and languages it asks for, and who provides the computer.
Save your own situation, and each finding is marked as fitting you or not.

It is an **open agentic website**, built for the
[Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/). Its agent
network is published as plain JSON next to the page and runs in the visitor's browser,
on the model the visitor chooses. Other agent sites can call it.

- Live site: `https://<your-user>.github.io/remote-really/` (fill in after publishing)
- Network address: `https://<your-user>.github.io/remote-really/remote_really`

## Why

Job boards label a posting "Remote - Worldwide" and the text then asks for residence in
one country, four hours of overlap with US Eastern Time, an office day each month or a
laptop pick-up at headquarters. Reading that out of every posting by hand is slow, and
asking a chat model to do it gives answers that nobody can check.

Here the reading is done by code, so the same text always gives the same findings, each
with the sentence it came from. The agents explain the findings in the visitor's
language and draft the message to the recruiter. They cannot add a limit that the
scanner did not find.

## What it does

| | |
| --- | --- |
| Scans | English, Japanese, Chinese, German and Spanish postings, 40 to 20,000 characters |
| Finds | residence and hiring countries, excluded countries, time zone windows and overlap hours, fixed hours, office days, onboarding and equipment pick-up, travel and offsites, employee or contractor, employer of record, citizenship and clearance, work permits and sponsorship, languages with levels, own or company equipment, on-call and shifts, location-based pay |
| Says | whether the headline ("remote", "worldwide") and the fine print agree |
| Marks | each finding against your saved situation: fits, conflicts, check, or needs your details |
| Lists | what the text does not mention, as questions to ask before you apply |
| Keeps | your situation and saved checks in your browser only (`localStorage`) |

What it does not do: open links or fetch postings, apply for jobs, contact anyone, read
application forms, judge the company or the pay, or give legal, tax or immigration advice.

## The agents

Two agents, defined in [`remote_really.hocon`](remote_really.hocon):

- `remote_really_guide` talks to the visitor. It reads the page, checks a posting, saves
  what the visitor tells it about their situation, and keeps the saved checks.
- `recruiter_note_writer` writes the draft message to the recruiter from the open
  questions and puts it in the page. It cannot see the chat, and it sends nothing.

They work through ten site actions ([`site-actions.js`](site-actions.js)). Each one calls
the same method as the page's own buttons, so the assistant and the page follow one set
of rules:

| Action | Effect | What it does |
| --- | --- | --- |
| `get_desk_state` | read | The posting, findings, fit marks, saved checks, draft and page version |
| `scan_posting_text` | read | Scans a text without changing the page |
| `check_posting` | write | Shows a posting and its findings on the page |
| `check_example` | write | Loads one of six made-up example postings |
| `update_situation` | write | Saves or clears parts of the visitor's situation |
| `save_check` | write | Keeps the current check in the list |
| `remove_saved_check` | write | Removes one saved check |
| `get_open_questions` | read | What a message to the recruiter should ask |
| `put_note_draft` | write | Puts a draft in the message box |
| `delete_all_data` | irreversible | Deletes everything saved in the browser, after the visitor confirms |

### Privacy by construction

The visitor's saved situation never goes into an action result. Agents see which parts
are saved and how each finding fits ("conflicts with what you saved"), never the country,
the time zone or the hours. A test saves a situation, runs every action and fails if any
result holds a saved value. What a visitor types into the chat goes to the model
provider they chose, as any chat message does, and the page says so.

### Shared with other agent sites

The site shares one read with every site, through its action bridge
([`bridge/bridge-actions.js`](bridge/bridge-actions.js)): `scan_posting_text`. A job
board's assistant, or any other agent site, can hand it a posting's text and get the
findings back, after its own visitor agrees. The shared read imports only the scanner.
It reads nothing from this page and nothing a visitor saved here.

To call this network from another agent site, add its network address to your agent's
`tools` and its origin to `allowed_peers`, as the
[specification](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md)
describes.

## Use the scanner without the site

The scanner is a JavaScript module with no dependencies:

```js
import { Scanner } from "./js/scanner.js";

const result = Scanner.scan(postingText, {label: "Remote - Worldwide", title: "Backend Engineer"});
console.log(result.scope.headline);
for (const finding of result.findings) {
  console.log(finding.severity, finding.summary, "<-", finding.quote);
}
```

From the command line:

```shell
node tools/scan.mjs posting.txt --label "Remote - Worldwide"
cat posting.txt | node tools/scan.mjs - --json
```

## Run it on your computer

It needs Node.js 22 or newer, and no packages.

```shell
node tools/serve.mjs          # then open http://localhost:8080/
node --test "tests/*.test.mjs"
```

The assistant needs a key for a model provider, which you enter in the chat's settings.
The default router is hosted Otari. The page works without the assistant.

## Check it against the specification

Stage 1 of the challenge is the official conformance check. Run it from a clone of
[cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web):

```shell
node conformance/check_site.mjs https://<your-user>.github.io/remote-really/
node conformance/check_site.mjs http://localhost:8080/ --local-site     # before publishing
```

The page check needs Chrome or Chromium on the computer that runs it.

## Rebuild the network

`remote_really.hocon` is the source. After you change it, or the manifest, build again
with the skill's script from the same repository, then run the tests:

```shell
node <agentic-web>/skills/agentify-website/scripts/build_network.mjs remote_really.hocon --manifest agent-manifest.json
node --test "tests/*.test.mjs"
```

## Publish it

The site is a folder of static files. On GitHub Pages: push this folder to a public
repository, then in Settings > Pages choose "Deploy from a branch", branch `main`, folder
`/ (root)`. The empty `.nojekyll` file makes Pages serve the `.well-known/` folder.
Netlify and Cloudflare Pages read the `_headers` file.

## Files

```text
index.html, styles.css, favicon.svg   the page
script.js                             the page's state and operations (App.page)
js/scanner.js                         the posting scanner
js/geo.js, js/zones.js                countries, regions, time zones and clock windows
js/fit.js                             compares findings with the visitor's situation
js/report.js, js/examples.js          reports and the six example postings
site-actions.js                       the ten actions the agents can call
site.js                               mounts the assistant and its confirmation dialog
remote_really.hocon                   the agent network (source)
remote_really.network.json            the agent network (built, published)
agent-manifest.json, links.json       the site's public agent files
bridge/                               what other agent sites may call
runtime/                              the Open Agentic Web reference runtime, unchanged
tests/                                38 tests: the scanner, and the site with the real runtime and a scripted model
tools/                                a local server and a command-line scanner
```

## Limits to know

- The scanner works by rules, so it can miss a limit that is worded in a way it has not
  seen, and it can flag a sentence that only sounds like a limit. Every finding shows its
  sentence so you can judge.
- "Not mentioned" means the text is silent. Application forms often ask for a country or
  a work permit that the posting never names.
- A time with no zone in a Japanese, Chinese or German posting is read as that country's
  time, and the finding says so.

## Licence

The site's own code is under the [MIT licence](LICENSE). The runtime in `runtime/` is
under the Apache License 2.0. See [NOTICE](NOTICE). The example postings are made up.
