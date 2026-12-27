export type PersonId = "ravi" | "mei" | "ines" | "nadia" | "oskar" | "agent" | "ci";

export const people: Record<PersonId, { name: string; role: string }> = {
  ravi: { name: "Ravi", role: "backend developer" },
  mei: { name: "Mei", role: "payments developer" },
  ines: { name: "Ines", role: "platform engineer" },
  nadia: { name: "Nadia", role: "security engineer" },
  oskar: { name: "Oskar", role: "staff engineer" },
  agent: { name: "Coding agent", role: "an AI assistant that writes code" },
  ci: { name: "CI", role: "runs on every pull request" },
};

export type Step = {
  who: PersonId;
  title: string;
  why: string;
  command: string;
  exit: number;
  /** What the reader sees as the result. Left out when the command is not a check. */
  verdict?: "stopped" | "passed" | "warned";
  /** Exact parts of the output to highlight. The boot test fails if one is missing. Empty means no output. */
  look: string[];
  seen: string;
};

export type Story = {
  id: string;
  /** Folder under /opt/ipso/scenarios in the guest image. */
  project: string;
  topic: string;
  title: string;
  teaser: string;
  cast: [PersonId, string][];
  happened: string;
  trouble: string;
  help: string;
  /** Makes the files that the story starts with, in a copy of the project. */
  prepare: string;
  /** Runs after that, before the first step. Someone with the downloaded files runs it by hand. */
  before: string;
  /** Every file that the story needs, and what it is. The download holds these files and no others. */
  files: [string, string][];
  steps: Step[];
  after: [PersonId, string][];
  limit: string;
  tries: string[];
  docs: [string, string];
};

const docs = "https://docs.ipsoplatform.io";
const commit = "a".repeat(40);
const config: [string, string] = [".ipso/config.yaml", "Tells ipso where the decisions are. Your computer may hide this folder, because its name starts with a dot."];
const modules: [string, string] = ["policies/approved-modules.rego", "The rule behind the module decision, written in Rego. The rules behind the other two come with ipso."];

export const stories: Story[] = [
  {
    id: "risky-plan",
    project: "terraform",
    topic: "Infrastructure",
    title: "Ravi’s plan breaks three rules that Ravi has never seen",
    teaser: "Copying an older Terraform project was quick. Nobody mentioned the rules.",
    cast: [
      ["ravi", "Needs a database and a bucket for the orders service."],
      ["ines", "Reviews every infrastructure change, for every team."],
    ],
    happened: "Ravi joined last month and needs a database and a storage bucket for the orders service. An older project has something close, so Ravi copies its Terraform, changes the names and gets ready to open a pull request.",
    trouble: "The copy brings along a public bucket, a MySQL database and a network module from an unknown GitHub account. The team decided against all three long ago, but nobody told Ravi. Either Ines spots them in review, or nobody does.",
    help: "The three decisions are files in the same repository. ipso checks the plan against them and names each one it breaks, before anyone reviews it.",
    prepare: "cp plans/fail.json plan.json",
    before: "",
    files: [
      ["plan.json", "Ravi’s Terraform plan, with the three problems in it."],
      ["docs/decisions/0001-no-public-s3-acl.md", "The decision against public buckets."],
      ["docs/decisions/0002-postgres-only.md", "The decision to use PostgreSQL for every new database."],
      ["docs/decisions/0003-approved-terraform-modules.md", "The decision about where Terraform modules may come from."],
      modules,
      config,
    ],
    steps: [
      {
        who: "ravi",
        title: "Look at the plan",
        why: "These are the lines that matter: where the network module comes from, who can read the bucket, and which database gets created.",
        command: `grep -nE '"source"|"acl"|"engine"' plan.json`,
        exit: 0,
        look: ["github.com/untrusted-org/terraform-aws-vpc", "public-read", "mysql"],
        seen: "None of this is a syntax error, so nothing warns Ravi.",
      },
      {
        who: "ines",
        title: "Turn the decisions into rules",
        why: "The security and platform teams wrote each decision as a Markdown file in docs/decisions. This command prepares the rule behind each file.",
        command: "ipso compile",
        exit: 0,
        look: ["no-public-s3-acl", "postgres-only", "approved-terraform-modules"],
        seen: "Three files, three decisions, ready to check a plan. You run this again only when a decision changes.",
      },
      {
        who: "ravi",
        title: "Check the plan before asking for a review",
        why: "Ravi runs the check locally. CI can run the same command on the pull request.",
        command: "ipso check plan plan.json",
        exit: 1,
        verdict: "stopped",
        look: ["acl must not be public-read", "engine must be postgres", "uses unapproved module source"],
        seen: "Three problems, one per line. Each line starts with the name of the decision, then says which resource breaks it and how.",
      },
      {
        who: "ravi",
        title: "Ask why",
        why: "MySQL worked fine at Ravi’s last job. Why not here?",
        command: "ipso explain postgres-only",
        exit: 0,
        look: ["New relational datastores use PostgreSQL", "docs/decisions/0002-postgres-only.md"],
        seen: "The answer is the decision itself, and the file to open. The file also gives the reason (every extra database engine adds backups, upgrades and on-call work) and the team to ask.",
      },
      {
        who: "ravi",
        title: "Fix the three lines and check again",
        why: "In real life Ravi edits the Terraform code and plans again. There’s no Terraform here, so we edit the plan directly.",
        command: "sed -i 's/public-read/private/; s/mysql/postgres/' plan.json\nsed -i 's#github.com/untrusted-org/terraform-aws-vpc#registry.terraform.io/ipsofacto-io/vpc/aws#' plan.json\nipso check plan plan.json",
        exit: 0,
        verdict: "passed",
        look: ["no-public-s3-acl: checks[0] (block): pass", "postgres-only: checks[0] (block): pass", "approved-terraform-modules: checks[0] (block): pass"],
        seen: "All three pass. Ravi opens the pull request now.",
      },
    ],
    after: [
      ["ravi", "Learned three team rules, with the reasons, before anyone had to point them out."],
      ["ines", "Reviews the design instead of hunting for public buckets."],
    ],
    limit: "ipso reads the plan, not your cloud account. It won’t see a bucket that someone makes public by hand. And a failed check blocks a merge only if your repository requires that check.",
    tries: ["cat docs/decisions/0002-postgres-only.md", "ipso explain approved-terraform-modules"],
    docs: ["Check a Terraform plan", `${docs}/how-to/terraform-plan`],
  },
  {
    id: "agent-money",
    project: "agents",
    topic: "Coding agents",
    title: "A coding agent is about to lose the shop’s cents",
    teaser: "The agent wasn’t there when the team agreed how to store money.",
    cast: [
      ["mei", "Owns the payment service and works with a coding agent."],
      ["agent", "Writes the code. Knows only what it’s told."],
    ],
    happened: "Mei asks a coding agent to add refunds to the payment service. The code arrives in seconds, and the refund amount is a float64.",
    trouble: "A float64 can’t hold most decimal amounts exactly, so totals drift by a cent. The team already settled this: money is stored as an int64. The agent wasn’t in that meeting. If Mei misses one word in the diff, the bug ships.",
    help: "The decision reaches the agent twice: first as an instruction it reads, then as a check on each edit, before the file is written.",
    prepare: `printf '%s' '{"hook_event_name":"PreToolUse","tool_name":"Write","tool_input":{"file_path":"services/refund.go","content":"package pay\\n\\nvar refund float64\\n"}}' > edit-1.json
sed 's/float64/int64/' edit-1.json > edit-2.json`,
    before: "ipso compile",
    files: [
      ["services/pay.go", "The payment service, before the agent adds refunds."],
      ["edit-1.json", "The agent’s first edit, with a float64, in the format that Claude Code sends to a hook."],
      ["edit-2.json", "The same edit with an int64."],
      ["mcp-demo.py", "The small script that plays an agent and asks ipso before it writes."],
      ["docs/decisions/0001-money-is-int64.md", "The decision to store money as an int64."],
      ["policy/no-float.rego", "The rule behind it, written in Rego. It looks for float64 in an edit."],
      config,
    ],
    steps: [
      {
        who: "mei",
        title: "See why the type matters",
        why: "Add ten cents and twenty cents with floating-point numbers.",
        command: `python3 -c "print(0.10 + 0.20)"`,
        exit: 0,
        look: ["0.30000000000000004"],
        seen: "Not quite thirty cents. Add up enough payments and the total is wrong.",
      },
      {
        who: "mei",
        title: "Give the agent the team’s decisions",
        why: "ipso writes the decisions into the instruction files that coding agents read. Then we open the one for Claude Code.",
        command: "ipso rules generate\ncat services/CLAUDE.md",
        exit: 0,
        look: ["wrote services/CLAUDE.md", "Money fields use int64, not float64."],
        seen: "Cursor, Copilot, Gemini and Kiro get their own file too. Mei doesn’t have to paste the rule into every prompt.",
      },
      {
        who: "agent",
        title: "The agent uses the wrong type anyway",
        why: "Agents can miss an instruction. The file edit-1.json holds the edit it’s about to make, in the format that Claude Code sends to a hook.",
        command: "ipso hook claude-code PreToolUse < edit-1.json | python3 -m json.tool",
        exit: 0,
        verdict: "stopped",
        look: [`"permissionDecision": "deny"`, "Money fields use int64", "money is a float"],
        seen: "The edit is refused, and refund.go was never written. The agent gets the reason and the decision behind it, so it can correct itself.",
      },
      {
        who: "agent",
        title: "The agent tries again with int64",
        why: "The second edit is the same, with the right type.",
        command: "ipso hook claude-code PreToolUse < edit-2.json",
        exit: 0,
        verdict: "passed",
        look: [],
        seen: "Silence means that ipso has no objection. The agent’s own permission rules still apply.",
      },
      {
        who: "agent",
        title: "Or it asks before it writes",
        why: "Agents that speak MCP can ask ipso first. This small script plays the agent: it asks which decisions apply to a file, then tests a change.",
        command: "python3 mcp-demo.py",
        exit: 0,
        look: ["decisions.applicable listed money-is-int64", "checks.evaluate reported the float64 edit"],
        seen: "Same decision, same answer, before a single line is written.",
      },
    ],
    after: [
      ["mei", "Reviews how refunds work, not which number type they use."],
      ["agent", "Gets the rule while it writes, not three review comments later."],
    ],
    limit: "The hook sees only the edits of an agent that runs it. A person can still write the file by hand, so CI stays the final gate.",
    tries: ["cat docs/decisions/0001-money-is-int64.md", "ipso hook cursor preToolUse < edit-1.json"],
    docs: ["Set up your first agent hook", `${docs}/tutorials/first-hook`],
  },
  {
    id: "silent-scan",
    project: "supply-chain",
    topic: "Releases",
    title: "The security scan is clean because it never finished",
    teaser: "Zero findings and no scan at all look the same on a dashboard.",
    cast: [
      ["nadia", "Approves the release."],
      ["ravi", "Fixes what the scan finds."],
    ],
    happened: "It’s release day. The security report lists zero problems, and Nadia is about to approve.",
    trouble: "The scanner crashed halfway and left an empty report. The build still has a lodash version with a known flaw, and nobody will notice until after the release.",
    help: "The team didn’t decide that the report must be empty. It decided that this lodash flaw must be gone, and only a finished scan can prove it. ipso checks both.",
    prepare: "cp evidence/snyk-failed.json report.json",
    before: "ipso compile",
    files: [
      ["report.json", "The report behind the dashboard, from the scan that crashed."],
      ["evidence/snyk-fail.json", "The report of the second scan, which finds the lodash flaw."],
      ["evidence/snyk-pass.json", "The report after the upgrade."],
      ["evidence/ci-missing.json", "The CI jobs of the commit to release. The unit tests aren’t there."],
      ["evidence/ci-pass.json", "The same list, with unit tests that passed."],
      ["docs/decisions/0003-lodash-advisory-closed.md", "The decision that this lodash flaw must be gone."],
      ["docs/decisions/0004-ci-job-bound.md", "The decision that the unit tests must pass for the commit."],
      config,
    ],
    steps: [
      {
        who: "nadia",
        title: "Open the report",
        why: "This is the file behind the dashboard. It’s a small sample, so you don’t need a Snyk account.",
        command: "cat report.json",
        exit: 0,
        look: [`"status":"failed"`, `"findings":[]`],
        seen: "The list of findings is empty, and that’s all the dashboard shows. Right next to it, the status says that the scan failed.",
      },
      {
        who: "nadia",
        title: "Let ipso read it",
        why: "Same file, but now it’s checked against the decision.",
        command: "ipso check snyk report.json",
        exit: 1,
        verdict: "stopped",
        look: ["lodash-advisory-closed", "scan failed"],
        seen: "ipso doesn’t count an unfinished scan as a pass.",
      },
      {
        who: "nadia",
        title: "Run the scan again",
        why: "This time the scanner finishes and writes a new report.",
        command: "cp evidence/snyk-fail.json report.json\nipso check snyk report.json",
        exit: 1,
        verdict: "stopped",
        look: ["open finding: SNYK-JS-LODASH-590103"],
        seen: "Here’s the real problem. The empty report was hiding it.",
      },
      {
        who: "ravi",
        title: "Upgrade lodash and scan once more",
        why: "Ravi moves to a fixed version. This is the report of the next scan.",
        command: "cp evidence/snyk-pass.json report.json\nipso check snyk report.json",
        exit: 0,
        verdict: "passed",
        look: ["lodash-advisory-closed: checks[0] (block): pass"],
        seen: "The scan finished and the flaw is gone. Now the green result means something.",
      },
      {
        who: "nadia",
        title: "Ask the same about the tests",
        why: "A test job that never started can fool a release in the same way. The long value is the commit to release.",
        command: `ipso check ci evidence/ci-missing.json --sha ${commit}`,
        exit: 1,
        verdict: "stopped",
        look: ["job not in evidence: unit"],
        seen: "The unit tests didn’t run for this commit. ipso reports it instead of staying quiet.",
      },
    ],
    after: [
      ["nadia", "Approves because the scan ran and passed, not because a list was empty."],
      ["ravi", "Gets the exact advisory to fix, before the release."],
    ],
    limit: "ipso doesn’t scan anything. It reads the report that your scanner wrote, so it can’t find what the scanner missed.",
    tries: ["cat docs/decisions/0003-lodash-advisory-closed.md", `ipso check ci evidence/ci-pass.json --sha ${commit}`],
    docs: ["Run ipso in CI", `${docs}/how-to/ci`],
  },
  {
    id: "old-bucket",
    project: "supply-chain",
    topic: "Adopting a rule",
    title: "A good new rule blocks everyone on its first day",
    teaser: "One old bucket breaks the rule, so every pull request turns red.",
    cast: [
      ["nadia", "Wants no public buckets, starting today."],
      ["ravi", "Has an unrelated change to merge."],
      ["ines", "Will clean up the old bucket when there’s time."],
    ],
    happened: "Nadia’s team decides that no storage bucket may be public, and turns the check on.",
    trouble: "One bucket has been public for years and another team depends on it. Now every pull request fails, even the ones that never touch storage. By lunch someone asks to switch the check off, and the rule is gone.",
    help: "ipso can record the problems that were already there. Those are set aside and still counted. Anything new fails.",
    prepare: `cp plans/fail.json plan.json
python3 -c 'import json
p = json.load(open("plan.json"))
p["resource_changes"] += json.loads(json.dumps(p["resource_changes"][:2]).replace("artifacts", "exports"))
json.dump(p, open("next-plan.json", "w"), indent=2)'`,
    before: "ipso compile",
    files: [
      ["plan.json", "The plan of Ravi’s pull request. The old public bucket is in it."],
      ["next-plan.json", "The plan a week later, with a second public bucket."],
      ["docs/decisions/0001-no-public-s3-acl.md", "The decision against public buckets. Its rule comes with ipso."],
      config,
    ],
    steps: [
      {
        who: "ravi",
        title: "Open an unrelated pull request",
        why: "Ravi didn’t change any bucket. The plan still contains the old one.",
        command: "ipso check plan plan.json",
        exit: 1,
        verdict: "stopped",
        look: ["aws_s3_bucket.artifacts", "acl must not be public-read"],
        seen: "The rule is right, and it still blocks the wrong person.",
      },
      {
        who: "nadia",
        title: "Record what was already there",
        why: "Nadia creates a baseline: a list of the problems that existed before the rule.",
        command: "ipso baseline create plan plan.json\nipso compile",
        exit: 0,
        look: ["recorded 1", "wrote .ipso/baseline.json"],
        seen: "One old problem is on the list. The list is a file in Git, so the team can review any change to it.",
      },
      {
        who: "ravi",
        title: "Check the same plan again",
        why: "Nothing in the plan has changed.",
        command: "ipso check plan plan.json",
        exit: 0,
        verdict: "passed",
        look: ["waived (baseline: 1)"],
        seen: "Ravi can merge. The old bucket isn’t forgotten: every result still counts it.",
      },
      {
        who: "ravi",
        title: "Add a new public bucket by mistake",
        why: "A week later Ravi adds a bucket for exports and leaves it public.",
        command: "ipso check plan next-plan.json",
        exit: 1,
        verdict: "stopped",
        look: ["aws_s3_bucket.exports", "baselined: 1"],
        seen: "The old bucket is still set aside. The new one is stopped.",
      },
      {
        who: "ines",
        title: "Clean up and shorten the list",
        why: "Ines makes both buckets private, then updates the baseline.",
        command: "sed -i 's/public-read/private/' next-plan.json\nipso check plan next-plan.json\nipso baseline update plan next-plan.json",
        exit: 0,
        verdict: "passed",
        look: ["no-public-s3-acl: checks[0] (block): pass", "removed 1, kept 0"],
        seen: "The list is empty. Updating only ever removes entries, so the old problem can’t slip back in.",
      },
    ],
    after: [
      ["nadia", "Has the rule in force from the first day."],
      ["ravi", "Isn’t blocked by a bucket that belongs to someone else."],
      ["ines", "Knows exactly how much is left to clean up."],
    ],
    limit: "A baseline doesn’t make the old bucket safe. It stays public until someone fixes it.",
    tries: ["cat .ipso/baseline.json", "cat docs/decisions/0001-no-public-s3-acl.md"],
    docs: ["Baseline existing problems", `${docs}/how-to/baseline`],
  },
  {
    id: "changed-rules",
    project: "terraform",
    topic: "Trusting the check",
    title: "The pull request that fixes the build by changing the rules",
    teaser: "The check is green. The bucket is still public.",
    cast: [
      ["ravi", "Asked an agent to “make CI pass” before a deadline."],
      ["agent", "Found the quickest way to do it."],
      ["nadia", "Owns the rules."],
    ],
    happened: "Ravi’s plan fails three checks and a deadline is close. Ravi asks a coding agent to make CI pass. The rules are files in the same repository, so the agent edits the rules.",
    trouble: "The pull request touches forty files. In review, three small edits to decision files are easy to miss. The build is green, and a public bucket goes live.",
    help: "Nadia’s team signs the approved rules. CI checks the plan with the signed copy, whatever the branch says.",
    prepare: "cp plans/fail.json plan.json",
    before: `ipso compile
mkdir -p ../nadia
openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -out ../nadia/private.pem
openssl pkey -in ../nadia/private.pem -pubout -out public.pem`,
    files: [
      ["plan.json", "Ravi’s Terraform plan, with the three problems in it."],
      ["docs/decisions/0001-no-public-s3-acl.md", "The decision against public buckets."],
      ["docs/decisions/0002-postgres-only.md", "The decision to use PostgreSQL for every new database."],
      ["docs/decisions/0003-approved-terraform-modules.md", "The decision about where Terraform modules may come from."],
      modules,
      config,
    ],
    steps: [
      {
        who: "nadia",
        title: "Sign the approved rules",
        why: "Nadia packs the rules into a bundle and signs it with a key that only the security team has.",
        command: "ipso bundle pack --layout bundle\nipso bundle sign --layout bundle --key ../nadia/private.pem > bundle.digest",
        exit: 0,
        look: ["sha256:"],
        seen: "That long value is a fingerprint of the rules. If a rule changes, the fingerprint changes too.",
      },
      {
        who: "agent",
        title: "Make CI pass the easy way",
        why: "The agent leaves the plan alone and turns every blocking decision into a warning.",
        command: "sed -i 's/criticality: blocking/criticality: warning/' docs/decisions/*.md\nipso compile\nipso check plan plan.json",
        exit: 0,
        verdict: "warned",
        look: ["no-public-s3-acl: checks[0] (warn)", "postgres-only: checks[0] (warn)", "approved-terraform-modules: checks[0] (warn)"],
        seen: "The same three problems, but now they only warn. The command succeeds, and the build would be green.",
      },
      {
        who: "ci",
        title: "Check with the signed rules instead",
        why: "CI gets the fingerprint and the public key from its own settings, so the branch can’t change them. Here they’re files next to the plan.",
        command: "ipso check plan plan.json --bundle bundle --digest $(cat bundle.digest) --key public.pem",
        exit: 1,
        verdict: "stopped",
        look: ["no-public-s3-acl: checks[0] (block)", "postgres-only: checks[0] (block)", "approved-terraform-modules: checks[0] (block)"],
        seen: "The edits on the branch make no difference. The plan is stopped by the rules that Nadia signed.",
      },
      {
        who: "ravi",
        title: "Fix the plan, not the rules",
        why: "Ravi corrects the three lines and CI runs again.",
        command: "sed -i 's/public-read/private/; s/mysql/postgres/' plan.json\nsed -i 's#github.com/untrusted-org/terraform-aws-vpc#registry.terraform.io/ipsofacto-io/vpc/aws#' plan.json\nipso check plan plan.json --bundle bundle --digest $(cat bundle.digest) --key public.pem",
        exit: 0,
        verdict: "passed",
        look: ["no-public-s3-acl: checks[0] (block): pass", "postgres-only: checks[0] (block): pass", "approved-terraform-modules: checks[0] (block): pass"],
        seen: "Green for the right reason.",
      },
    ],
    after: [
      ["nadia", "Knows that CI uses only the rules the security team signed."],
      ["ravi", "Finds out before the release that the shortcut didn’t fix anything."],
    ],
    limit: "The signature protects the rules, not the CI job that runs them. If a branch can edit that job, protect its file too.",
    tries: ["grep -n criticality docs/decisions/*.md", "ls -R bundle"],
    docs: ["What the check can and can’t guarantee", `${docs}/explanation/trust`],
  },
  {
    id: "lost-decision",
    project: "quickstart",
    topic: "Existing records",
    title: "Everyone remembers the decision, nobody can find it",
    teaser: "“Didn’t we rule that out last year?”",
    cast: [
      ["oskar", "Remembers that the team decided this."],
      ["ravi", "Wants to share files with a partner through a public bucket."],
      ["nadia", "Would own the rule, if anyone had asked."],
    ],
    happened: "In a design meeting Ravi suggests a public bucket to share files with a partner. Oskar is sure the team ruled that out last year, but can’t say where it’s written.",
    trouble: "It’s in an old architecture decision record (ADR) that nobody has opened since. It doesn’t name an owner or say where it applies, and nothing checks it. So the meeting decides again, from memory.",
    help: "ipso imports the old record and shows what’s missing. Once someone fills the gaps, the decision has an owner, a scope and a check.",
    prepare: "",
    before: "",
    files: [
      ["docs/adr/0001-keep-buckets-private.md", "The old record, as Oskar found it."],
      ["docs/decisions/0001-no-public-s3-acl.md", "The finished version, with an owner, a scope and a check."],
      config,
    ],
    steps: [
      {
        who: "oskar",
        title: "Find the old record",
        why: "After some searching, here it is.",
        command: "cat docs/adr/0001-keep-buckets-private.md",
        exit: 0,
        look: ["Artifact buckets stay private."],
        seen: "It’s easy to read, but who owns it? Which repositories does it cover? Does anything check it?",
      },
      {
        who: "oskar",
        title: "Import it",
        why: "ipso adds the missing fields at the top of the file. We print just those.",
        command: "ipso import docs/adr/0001-keep-buckets-private.md\nhead -22 docs/adr/0001-keep-buckets-private.md",
        exit: 0,
        look: ["owner: team:unknown", "org: unknown", "checks: []"],
        seen: "ipso doesn’t guess. Where the old page said nothing, it writes unknown, and Oskar can see what to ask.",
      },
      {
        who: "oskar",
        title: "Look at a complete record",
        why: "Oskar talks to Nadia’s team, which owns the rule. This is the finished version, in docs/decisions.",
        command: "head -20 docs/decisions/0001-no-public-s3-acl.md",
        exit: 0,
        look: ["owner: team:security", "criticality: blocking", "ref: ipso:aws/s3-no-public-acl"],
        seen: "Now it has an owner, a scope, a date for the next review and a rule that checks Terraform plans.",
      },
      {
        who: "oskar",
        title: "Make a typo",
        why: "People edit these files by hand, so mistakes happen.",
        command: "sed -i 's/status: accepted/status: acepted/' docs/decisions/0001-no-public-s3-acl.md\nipso check",
        exit: 1,
        verdict: "stopped",
        look: ["/status: value must be one of"],
        seen: "ipso names the file, the field and the values it accepts. A broken decision doesn’t just stop working in silence.",
      },
      {
        who: "ravi",
        title: "Fix it, and get the answer next time",
        why: "Oskar corrects the word. In the next meeting, Ravi looks it up.",
        command: "sed -i 's/acepted/accepted/' docs/decisions/0001-no-public-s3-acl.md\nipso check\nipso explain no-public-s3-acl",
        exit: 0,
        verdict: "passed",
        look: ["docs/decisions/0001-no-public-s3-acl.md: ok", "S3 buckets have no public ACL"],
        seen: "The question that restarted a debate now takes one command.",
      },
    ],
    after: [
      ["oskar", "Is no longer the only person who remembers."],
      ["ravi", "Gets an answer, and a team to talk to about sharing the files."],
      ["nadia", "Is asked before the next design, not after it."],
    ],
    limit: "Importing doesn’t fill the gaps for you. Someone still has to decide who owns the decision and how to check it.",
    tries: ["cat docs/adr/0001-keep-buckets-private.md", "ipso --version"],
    docs: ["From ADRs to decision records", `${docs}/explanation/adr-to-edr`],
  },
  {
    id: "three-tools",
    project: "adapters",
    topic: "Several tools",
    title: "Three teams, three infrastructure tools, one reviewer",
    teaser: "Each tool has its own place for rules. One of them is always out of date.",
    cast: [
      ["ines", "Reviews infrastructure for all three teams."],
      ["ravi", "Uses CloudFormation."],
      ["mei", "Uses Pulumi. A third team uses Bicep."],
    ],
    happened: "The shop’s teams picked different tools: CloudFormation, Bicep and Pulumi. Ines reviews the changes of all three.",
    trouble: "Each tool has its own format and its own way to write rules. Ines keeps three setups up to date by hand, and the one that falls behind is the one that misses something.",
    help: "The decisions live in one folder, whatever tool they’re for. ipso reads what each tool produces and reports the result in the same way.",
    prepare: `cp cloudformation/pass.yaml logs.yaml
sed -i 's/AccessControl: Private/AccessControl: PublicRead/' logs.yaml
cp fixtures/arm-fail.json storage.json
cp fixtures/pulumi-fail.json password.json`,
    before: "ipso compile",
    files: [
      ["logs.yaml", "Ravi’s CloudFormation template for the log bucket."],
      ["storage.json", "The ARM template that Bicep made for the third team."],
      ["bicep/modules/public-storage.bicep", "The Bicep code that storage.json comes from."],
      ["password.json", "Pulumi’s preview of Mei’s program."],
      ["pulumi/fail/Pulumi.yaml", "Mei’s program, with the 8-character password."],
      ["fixtures/arm-pass.json", "An ARM template that passes."],
      ["fixtures/pulumi-pass.json", "A Pulumi preview that passes."],
      ["docs/decisions/0001-long-generated-passwords.md", "The decision about the length of passwords."],
      ["docs/decisions/0002-no-public-buckets.md", "The decision against public AWS buckets."],
      ["docs/decisions/0003-no-public-blobs.md", "The decision against public Azure storage."],
      ["policies/long-generated-passwords.rego", "The rule for passwords, written in Rego."],
      ["policies/no-public-buckets.rego", "The rule for AWS buckets."],
      ["policies/no-public-blobs.rego", "The rule for Azure storage."],
      config,
    ],
    steps: [
      {
        who: "ines",
        title: "See the decisions in one place",
        why: "One command reads every decision in the repository and checks that it’s complete.",
        command: "ipso check",
        exit: 0,
        look: ["long-generated-passwords", "no-public-buckets", "no-public-blobs"],
        seen: "Three decisions: one about passwords, one about AWS buckets and one about Azure storage.",
      },
      {
        who: "ravi",
        title: "CloudFormation: a public log bucket",
        why: "Ravi changed one word in the template for the log bucket.",
        command: "grep -n AccessControl logs.yaml\nipso check cloudformation logs.yaml",
        exit: 1,
        verdict: "stopped",
        look: ["PublicRead", "LogsBucket: S3 buckets have no public ACL"],
        seen: "ipso names the resource, LogsBucket, and the decision it breaks.",
      },
      {
        who: "ines",
        title: "Bicep: a public storage account",
        why: "Bicep turns its code into an ARM template. The third team sent this one.",
        command: "ipso check arm storage.json",
        exit: 1,
        verdict: "stopped",
        look: ["no-public-blobs", "storage accounts refuse public blob access"],
        seen: "Another cloud and another format, but the result reads the same: decision, resource, reason.",
      },
      {
        who: "mei",
        title: "Pulumi: a short password",
        why: "Mei’s program generates a database password with 8 characters. This file is Pulumi’s preview of it.",
        command: "ipso check pulumi password.json",
        exit: 1,
        verdict: "stopped",
        look: ["long-generated-passwords", "generated passwords have at least 16 characters"],
        seen: "The decision asks for 16 characters. ipso caught it in the preview, before Pulumi created anything.",
      },
      {
        who: "ravi",
        title: "Fix the bucket",
        why: "Ravi puts the word back.",
        command: "sed -i 's/PublicRead/Private/' logs.yaml\nipso check cloudformation logs.yaml",
        exit: 0,
        verdict: "passed",
        look: ["no-public-buckets: checks[0] (block): pass"],
        seen: "One fixed, two to go. The files that pass for Bicep and Pulumi are in the fixtures folder.",
      },
    ],
    after: [
      ["ines", "Keeps one folder of decisions and reads one kind of result."],
      ["ravi", "Keeps CloudFormation."],
      ["mei", "Keeps Pulumi."],
    ],
    limit: "ipso checks the files that the tools produce, not the running cloud. Each format still needs a rule that understands it.",
    tries: ["ipso check arm fixtures/arm-pass.json", "ipso check pulumi fixtures/pulumi-pass.json"],
    docs: ["Pulumi, CloudFormation, CDK and Bicep", `${docs}/how-to/cli/adapters`],
  },
];

export const workdir = (story: Story) => `/work/${story.id}`;

/** Gives the story a fresh copy of its project, with the files it starts with. */
export const setUp = (story: Story) => `set -e
rm -rf ${workdir(story)}
mkdir -p /work
cp -R /opt/ipso/scenarios/${story.project} ${workdir(story)}
cd ${workdir(story)}
${story.prepare}`;

/** Makes the story ready for its first step, so it can start over at any time. */
export const prepare = (story: Story) => `${setUp(story)}\n${story.before}`;

/** `set -e` stops a step at its first failing command, so the exit code belongs to that command. */
export const script = (story: Story, command: string, folder = workdir(story)) => `cd ${folder} && set -e\n${command}`;
