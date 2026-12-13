import { describe, expect, it } from "vitest";
import { sign, verifySignature } from "../lib/whatsapp/signature";

const secret = "test-secret";
const body = JSON.stringify({ hello: "world" });

describe("verifySignature", () => {
  it("accepts a valid signature", () => {
    expect(verifySignature(body, sign(body, secret), secret)).toBe(true);
  });
  it("rejects a tampered body", () => {
    expect(verifySignature(body + " ", sign(body, secret), secret)).toBe(false);
  });
  it("rejects wrong secret, missing header, bad prefix, bad hex, wrong length", () => {
    expect(verifySignature(body, sign(body, "other"), secret)).toBe(false);
    expect(verifySignature(body, null, secret)).toBe(false);
    expect(verifySignature(body, "md5=abc", secret)).toBe(false);
    expect(verifySignature(body, "sha256=zzzz", secret)).toBe(false);
    expect(verifySignature(body, "sha256=abcd", secret)).toBe(false);
  });
});
