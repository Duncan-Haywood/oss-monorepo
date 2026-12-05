import test from "node:test";
import assert from "node:assert/strict";
import {
  redact,
  checkResourceChange,
  checkOutputChange,
  checkPlan,
  parsePlan,
  SECRET_PATTERNS,
} from "./engine.mjs";

// Fake AWS key IDs, assembled at run time so the fixtures are not key-shaped literals in the tree.
const AKIA = "AKIA";
const FAKE_KEY = `${AKIA}ABCDEFGHIJKLMNOP`;

test("redact keeps only the first and last four characters", () => {
  assert.equal(redact(FAKE_KEY), `${AKIA}************MNOP`);
});

test("redact fully masks short values", () => {
  assert.equal(redact("short"), "*****");
});

test("flags an AWS access key id not marked sensitive", () => {
  const findings = checkResourceChange({
    address: "aws_ssm_parameter.example",
    change: {
      after: { value: FAKE_KEY },
      after_sensitive: {},
    },
  });
  assert.equal(findings.length, 1);
  assert.equal(findings[0].code, "aws-access-key-id");
  assert.equal(findings[0].path, "value");
  assert.equal(findings[0].side, "after");
  assert.equal(findings[0].redacted.includes(FAKE_KEY), false);
});

test("does not flag an attribute terraform already marked sensitive", () => {
  const findings = checkResourceChange({
    address: "aws_ssm_parameter.example",
    change: {
      after: { value: FAKE_KEY },
      after_sensitive: { value: true },
    },
  });
  assert.equal(findings.length, 0);
});

test("a whole-object sensitive flag (bare true) suppresses every nested leak", () => {
  const findings = checkResourceChange({
    address: "aws_secretsmanager_secret_version.example",
    change: {
      after: { secret_string: FAKE_KEY },
      after_sensitive: true,
    },
  });
  assert.equal(findings.length, 0);
});

test("finds a leak nested under an unmarked sibling of a sensitive field", () => {
  const findings = checkResourceChange({
    address: "example_widget.nested",
    change: {
      after: {
        config: {
          public_note: "endpoint is https://user:hunter2@db.example.com/main",
          token: "unrelated",
        },
      },
      after_sensitive: { config: { token: true } },
    },
  });
  assert.equal(findings.length, 1);
  assert.equal(findings[0].code, "url-embedded-credentials");
  assert.equal(findings[0].path, "config.public_note");
});

test("walks arrays and reports the index in the path", () => {
  const findings = checkResourceChange({
    address: "example_widget.list",
    change: {
      after: { rules: ["fine", FAKE_KEY] },
      after_sensitive: {},
    },
  });
  assert.equal(findings.length, 1);
  assert.equal(findings[0].path, "rules[1]");
});

test("detects a PEM private key header", () => {
  const findings = checkResourceChange({
    address: "tls_private_key.example",
    change: {
      after: { private_key_pem: "-----BEGIN RSA PRIVATE KEY-----\nMIIBogIBAAJ...\n-----END RSA PRIVATE KEY-----" },
      after_sensitive: {},
    },
  });
  assert.equal(findings.some((f) => f.code === "private-key-pem"), true);
});

test("detects a three-part JWT", () => {
  const jwt =
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
  const findings = checkResourceChange({
    address: "example_widget.auth",
    change: { after: { bearer_token: jwt }, after_sensitive: {} },
  });
  assert.equal(findings.some((f) => f.code === "jwt"), true);
});

test("checks both before and after, independently", () => {
  const findings = checkResourceChange({
    address: "example_widget.rotated",
    change: {
      before: { key: `${AKIA}OLDOLDOLDOLDOLD1` },
      before_sensitive: {},
      after: { key: `${AKIA}NEWNEWNEWNEWNEW1` },
      after_sensitive: {},
    },
  });
  assert.equal(findings.length, 2);
  assert.deepEqual(findings.map((f) => f.side).sort(), ["after", "before"]);
});

test("checkOutputChange skips an output already marked sensitive", () => {
  const findings = checkOutputChange("db_password", { after: FAKE_KEY, sensitive: true });
  assert.equal(findings.length, 0);
});

test("checkOutputChange skips an output Terraform marks sensitive (after_sensitive: true)", () => {
  // The shape terraform show -json writes for `output "u" { sensitive = true }`.
  const findings = checkOutputChange("u", {
    before: null,
    after: "postgres://a:pw@db:5432/x",
    before_sensitive: false,
    after_sensitive: true,
  });
  assert.equal(findings.length, 0);
});

test("checkOutputChange flags an unmarked output", () => {
  const findings = checkOutputChange("connection_url", {
    after: "postgres://app:hunter2@db.internal:5432/main",
    before_sensitive: false,
    after_sensitive: false,
  });
  assert.equal(findings.length, 1);
  assert.equal(findings[0].code, "url-embedded-credentials");
  assert.equal(findings[0].resourceAddress, "output.connection_url");
});

test("parsePlan rejects non-JSON with a pointer to the right command", () => {
  assert.throws(() => parsePlan("Terraform will perform the following actions:"), /terraform show -json/);
});

test("parsePlan rejects JSON missing resource_changes", () => {
  assert.throws(() => parsePlan('{"format_version": "1.2"}'), /resource_changes/);
});

test("checkPlan aggregates resource and output findings", () => {
  const plan = parsePlan(
    JSON.stringify({
      format_version: "1.2",
      resource_changes: [
        {
          address: "aws_ssm_parameter.example",
          change: { after: { value: FAKE_KEY }, after_sensitive: {} },
        },
      ],
      output_changes: {
        db_url: { after: "postgres://app:hunter2@db.internal/main", before_sensitive: false, after_sensitive: false },
      },
    }),
  );
  const result = checkPlan(plan);
  assert.equal(result.resourcesChecked, 1);
  assert.equal(result.outputsChecked, 1);
  assert.equal(result.findings.length, 2);
});

test("checkPlan reports zero findings on a clean plan", () => {
  const plan = parsePlan(
    JSON.stringify({
      format_version: "1.2",
      resource_changes: [
        {
          address: "aws_instance.web",
          change: { after: { instance_type: "t3.micro", ami: "ami-0abcd1234" }, after_sensitive: {} },
        },
      ],
      output_changes: {},
    }),
  );
  assert.equal(checkPlan(plan).findings.length, 0);
});

test("SECRET_PATTERNS each carry a code and label", () => {
  for (const p of SECRET_PATTERNS) {
    assert.equal(typeof p.code, "string");
    assert.equal(typeof p.label, "string");
    assert.equal(p.re instanceof RegExp, true);
  }
});

// --- Red-team run 2026-11-17: boundaries and two real defects -----------------

const urlFinding = (value) =>
  checkResourceChange({ address: "a.b", change: { after: { value }, after_sensitive: {} } });

test("redact keeps at most a quarter of a 9-12 character value on each side", () => {
  // Was: keep 4 + 4 of a 9-character value, so 8 of 9 characters were echoed.
  assert.equal(redact("ABCDEFGHI"), "AB*****HI");
  assert.equal(redact("ABCDEFGHIJKL"), "ABC******JKL");
  assert.equal(redact("ABCDEFGH"), "********");
});

test("a URL credential's password never reaches the report, however short the host", () => {
  // Real defect: the generic first-4/last-4 redaction kept the end of the
  // password when the host was short ("hunter2@db" -> "...2@db").
  for (const [value, password] of [
    ["postgres://admin:hunter2@db", "hunter2"],
    ["x://u:pass@h", "pass"],
    ["mysql://app:Tr0ub4dor@10.0.0.5:3306/app", "Tr0ub4dor"],
  ]) {
    const findings = urlFinding(value);
    assert.equal(findings.length, 1, value);
    const shown = findings[0].redacted;
    for (let i = 0; i + 2 <= password.length; i++) {
      assert.equal(shown.includes(password.slice(i, i + 2)), false, `${shown} echoes part of ${password}`);
    }
    assert.match(shown, /^[a-z]+:\/\/[^:]*:\*+@/, "keeps scheme and user so the value is identifiable");
  }
});

test("flags a password-only URL (redis://:password@host), the usual Redis form", () => {
  const findings = urlFinding("redis://:Sup3rS3cret@cache:6379/0");
  assert.equal(findings.length, 1);
  assert.equal(findings[0].code, "url-embedded-credentials");
  assert.equal(findings[0].redacted.includes("Sup3r"), false);
});

test("flags credentials in a URL whose scheme contains a digit (s3://)", () => {
  const findings = urlFinding("s3://minio:secretkey99@minio.internal");
  assert.equal(findings.length, 1);
  assert.equal(findings[0].code, "url-embedded-credentials");
});

test("a JWT whose signature is exactly ten characters is still flagged", () => {
  const jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0In0.abcdefghij";
  const codes = urlFinding(jwt).map((f) => f.code);
  assert.deepEqual(codes, ["jwt"]);
});

test("after_sensitive: false (nothing sensitive) still checks every value", () => {
  const findings = checkResourceChange({
    address: "aws_ssm_parameter.x",
    change: { after: { value: FAKE_KEY }, after_sensitive: false },
  });
  assert.equal(findings.length, 1);
});
