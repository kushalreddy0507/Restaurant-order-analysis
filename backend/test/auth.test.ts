import assert from "node:assert/strict";
import test from "node:test";
import bcrypt from "bcryptjs";
import { hashPassword, tokenDigest } from "../src/services/auth.service";

test("passwords are stored as bcrypt hashes and can be verified", async () => {
  const password = "CorrectHorseBattery!";
  const stored = await hashPassword(password);
  assert.notEqual(stored, password);
  assert.equal(await bcrypt.compare(password, stored), true);
  assert.equal(await bcrypt.compare("incorrect", stored), false);
});

test("refresh/reset token digests are one-way and stable", () => {
  const raw = "one-time-secret-token";
  const digest = tokenDigest(raw);
  assert.notEqual(digest, raw);
  assert.equal(digest, tokenDigest(raw));
  assert.notEqual(digest, tokenDigest(`${raw}-different`));
});
