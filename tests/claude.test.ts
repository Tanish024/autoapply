import { describe, expect, it } from "vitest";
import { parseScoreResponse } from "../src/lib/claude";
import type { JobPosting } from "../src/types";

const SAMPLE_JOBS: JobPosting[] = [
  {
    id: "wf-0",
    title: "Frontend Engineer",
    company: "Acme",
    location: "Remote",
    description: "React and TypeScript",
    url: "https://wellfound.com/jobs/1",
    platform: "wellfound"
  }
];

describe("parseScoreResponse", () => {
  it("parses valid JSON score array from Claude response", () => {
    const raw = `Here are the scores:\n[{"jobId":"wf-0","score":92,"summary":"Strong React/TS match","matchedSkills":["React","TypeScript"],"missingSkills":[]}]`;
    const parsed = parseScoreResponse(raw, SAMPLE_JOBS);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].score).toBe(92);
    expect(parsed[0].matchedSkills).toEqual(["React", "TypeScript"]);
  });

  it("clamps out-of-range scores between 0 and 100", () => {
    const raw = `[{"jobId":"wf-0","score":145,"summary":"Over"}]`;
    const parsed = parseScoreResponse(raw, SAMPLE_JOBS);
    expect(parsed[0].score).toBe(100);
  });
});
