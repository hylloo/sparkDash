/**
 * Trivy DS-0002: an image must not default to the root user. The Dockerfiles
 * therefore end with a non-root USER, and the privileged compose stacks that
 * need root for the host namespaces (nsenter, host file repair) say so
 * explicitly instead of inheriting it from the image.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

/** The USER in effect at the end of the image is the last USER instruction. */
function lastUser(dockerfile) {
  const text = fs.readFileSync(path.join(ROOT, dockerfile), "utf8");
  const users = [...text.matchAll(/^\s*USER\s+(\S+)\s*$/gim)].map((match) => match[1]);
  return users.at(-1) ?? null;
}

function isRoot(user) {
  return /^root(:|$)/i.test(user) || /^0(:|$)/.test(user);
}

for (const dockerfile of ["Dockerfile", "Dockerfile.dev"]) {
  test(`${dockerfile}: the final stage runs as a non-root user (DS-0002)`, () => {
    const user = lastUser(dockerfile);
    assert.ok(user, `${dockerfile} has no USER instruction, so the image runs as root`);
    assert.ok(!isRoot(user), `${dockerfile} ends as root (USER ${user})`);
  });
}

test("privileged compose stacks keep root explicitly, not by inheriting the image default", () => {
  const composeFiles = ["docker-compose.yml", "docker-compose.dev.yml", "docker-compose.image.yml"];
  for (const file of composeFiles) {
    const compose = fs.readFileSync(path.join(ROOT, file), "utf8");
    // Canary: these really are the host-namespace stacks this test is about.
    assert.match(compose, /^\s*privileged:\s*true\s*$/m, `${file}: privileged stack expected`);
    assert.match(
      compose,
      /^\s*user:\s*["']?0:0["']?\s*$/m,
      `${file}: needs an explicit user: "0:0" for the nsenter/chown host access`
    );
  }
});
