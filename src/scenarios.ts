export type Scenario = {
  id: string;
  title: string;
  cwd: string;
  summary: string;
  steps: string[];
  breakFix: string;
  verify: string;
};

export const scenarios: Scenario[] = [
  {
    id: "01-quickstart-edr",
    title: "Quickstart EDR",
    cwd: "/opt/ipso/scenarios/quickstart",
    summary: "Validate a decision, compile it, explain it, and import a MADR record.",
    steps: [
      "ipso check",
      "ipso compile",
      "ipso explain no-public-s3-acl",
      "ipso import docs/adr/0001-keep-buckets-private.md",
    ],
    breakFix: "Change status: accepted to status: nonsense in docs/decisions/0001-no-public-s3-acl.md, run ipso check, then restore accepted.",
    verify: "cd /opt/ipso/scenarios/quickstart && ipso check && ipso compile && ipso explain no-public-s3-acl",
  },
  {
    id: "02-terraform-opa",
    title: "Terraform plans",
    cwd: "/opt/ipso/scenarios/terraform",
    summary: "Compile the Terraform decisions and evaluate passing and failing plan JSON.",
    steps: [
      "ipso check",
      "ipso compile",
      "ipso check plan plans/pass.json",
      "ipso check plan plans/fail.json --report /tmp/fail.json --sarif /tmp/fail.sarif",
    ],
    breakFix: "plans/fail.json opens a public ACL, uses MySQL, and names an unapproved module. plans/pass.json returns to green.",
    verify: "cd /opt/ipso/scenarios/terraform && ipso check && ipso compile && ipso check plan plans/pass.json",
  },
  {
    id: "03-iac-adapters-offline",
    title: "Offline IaC adapters",
    cwd: "/opt/ipso/scenarios/adapters",
    summary: "Check pre-synthesized Pulumi, CloudFormation, and ARM fixtures with no cloud account.",
    steps: [
      "ipso check",
      "ipso compile",
      "ipso check pulumi fixtures/pulumi-pass.json",
      "ipso check cloudformation cloudformation/pass.yaml",
      "ipso check arm fixtures/arm-pass.json",
    ],
    breakFix: "Run the matching fail fixture. Each command exits 1. The pass fixture returns to green.",
    verify: "cd /opt/ipso/scenarios/adapters && ipso check && ipso compile && ipso check cloudformation cloudformation/pass.yaml && ipso check pulumi fixtures/pulumi-pass.json && ipso check arm fixtures/arm-pass.json",
  },
  {
    id: "04-baselines-and-bundles",
    title: "Baselines and bundles",
    cwd: "/opt/ipso/scenarios/supply-chain",
    summary: "Absorb known debt with a baseline, then pack, sign, and verify a throwaway P-256 bundle.",
    steps: [
      "ipso check",
      "ipso compile",
      "ipso baseline create plan plans/fail.json",
      "ipso bundle pack --layout bundle",
    ],
    breakFix: "A failing plan becomes a pass after the baseline. A tampered bundle fails verify.",
    verify: "cd /opt/ipso/scenarios/supply-chain && ipso check && ipso compile && ipso check plan plans/pass.json",
  },
  {
    id: "05-evidence-gates",
    title: "Evidence gates",
    cwd: "/opt/ipso/scenarios/supply-chain",
    summary: "Evaluate local CI, Checkov, Snyk, Wiz, SonarQube, and Dependabot evidence, including fail-closed files.",
    steps: [
      "ipso check ci evidence/ci-pass.json --sha aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "ipso check snyk evidence/snyk-failed.json",
      "ipso check checkov evidence/checkov-pass.json",
    ],
    breakFix: "evidence/snyk-failed.json and a missing CI job exit 1. The pass fixtures return to green.",
    verify: "cd /opt/ipso/scenarios/supply-chain && ipso check && ipso compile && ipso check ci evidence/ci-pass.json --sha aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa && ipso check checkov evidence/checkov-pass.json",
  },
  {
    id: "06-agent-guardrails",
    title: "Agent guardrails",
    cwd: "/opt/ipso/scenarios/agents",
    summary: "Generate agent-edit rules, deny a float64 hook write, and drive ipso mcp over stdio.",
    steps: [
      "ipso compile",
      "ipso rules generate",
      "ipso rules check",
      "bash hook-sim.sh",
      "python3 mcp-demo.py",
    ],
    breakFix: "hook-sim.sh denies a float64 write and allows an int64 write. mcp-demo.py evaluates a violating diff.",
    verify: "cd /opt/ipso/scenarios/agents && ipso compile && ipso rules generate && ipso rules check && bash hook-sim.sh && python3 mcp-demo.py",
  },
];
