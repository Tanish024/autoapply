import { describe, expect, it } from "vitest";
import {
  arrayBufferToBase64,
  base64ToUint8Array,
  parseResumeText
} from "../src/lib/resumeParser";

describe("resumeParser", () => {
  it("extracts email, phone, non-LinkedIn links, and skills from resume text", () => {
    const sample = `
      Ada Lovelace
      ada.lovelace@example.com | (415) 555-0199
      https://github.com/adalovelace
      https://adalovelace.dev
      https://www.linkedin.com/in/adalovelace
      Skills: TypeScript, React, PostgreSQL, Docker, GraphQL
    `;

    const parsed = parseResumeText(sample);
    expect(parsed.email).toBe("ada.lovelace@example.com");
    expect(parsed.phone).toBe("(415) 555-0199");
    expect(parsed.githubUrl).toBe("https://github.com/adalovelace");
    expect(parsed.portfolioUrl).toBe("https://adalovelace.dev");
    expect(parsed.otherUrls).not.toContain("https://www.linkedin.com/in/adalovelace");
    expect(parsed.skills).toContain("TypeScript");
    expect(parsed.skills).toContain("React");
    expect(parsed.skills).toContain("PostgreSQL");
  });

  it("round-trips ArrayBuffer to base64 and back to Uint8Array", () => {
    const input = new Uint8Array([10, 20, 30, 40, 255]);
    const b64 = arrayBufferToBase64(input.buffer);
    const decoded = base64ToUint8Array(b64);
    expect(Array.from(decoded)).toEqual([10, 20, 30, 40, 255]);
  });
});
