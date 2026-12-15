// Smoke test after a deploy: is the app answering, and is it the version Git asks for?
// Runs in the cluster as an Argo CD PostSync hook (chart/templates/smoke-test.yaml).
// By hand: BASE_URL=http://localhost:8080 EXPECTED_VERSION=0.2.1 node chart/files/smoke-test.mjs
// Exit code 0 = passed, 1 = failed. Argo CD looks only at that.

const { BASE_URL, EXPECTED_VERSION } = process.env;
const ATTEMPTS = 10; // old Pods can still answer for a moment after a rollout, so try more than once
const WAIT_MS = 3000; // pause between attempts
const TIMEOUT_MS = 3000; // longest wait for one answer

if (!BASE_URL || !EXPECTED_VERSION) {
  console.error("FAIL: set BASE_URL and EXPECTED_VERSION");
  process.exit(1);
}

// Images 0.1.0 and 0.2.0 report "v0.1.0" and "v0.2.0"; from 0.2.1 on there is no "v".
const withoutV = (version) => String(version).replace(/^v/, "");

async function check() {
  const res = await fetch(`${BASE_URL}/health`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (res.status !== 200) throw new Error(`GET /health answered ${res.status}, expected 200`);
  const { status, version } = await res.json();
  if (status !== "ok") throw new Error(`status is "${status}", expected "ok"`);
  if (withoutV(version) !== withoutV(EXPECTED_VERSION)) {
    throw new Error(`version is "${version}", expected "${EXPECTED_VERSION}"`);
  }
}

for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
  try {
    await check();
    console.log(`PASS: ${BASE_URL} runs ${EXPECTED_VERSION} (attempt ${attempt})`);
    process.exit(0);
  } catch (error) {
    console.error(`attempt ${attempt}/${ATTEMPTS}: ${error.message}`);
    if (attempt < ATTEMPTS) await new Promise((resolve) => setTimeout(resolve, WAIT_MS));
  }
}

console.error("FAIL: the smoke test didn't pass");
process.exit(1);
