import { afterEach, describe, expect, it, vi } from "vitest";
import {
  answerCustomQuestion,
  generateCoverLetter,
  parseScoreResponse
} from "../src/lib/claude";
import { DEFAULT_PROFILE } from "../src/lib/storage";
import type { JobPosting, Profile } from "../src/types";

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

const SAMPLE_PROFILE: Profile = {
  ...DEFAULT_PROFILE,
  fullName: "Ada Lovelace",
  location: "London",
  yearsOfExperience: "5",
  skills: ["TypeScript", "React"]
};

describe("Claude AI helpers (mocked API)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("parses valid JSON score array from Claude response", () => {
    const raw = `Here are the scores:\n[{"jobId":"wf-0","score":92,"summary":"Strong React/TS match","matchedSkills":["React","TypeScript"],"missingSkills":[]}]`;
    const parsed = parseScoreResponse(raw, SAMPLE_JOBS);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].score).toBe(92);
    expect(parsed[0].matchedSkills).toEqual(["React", "TypeScript"]);
  });

  it("generates cover letter with no-fabrication & <=250 words prompt", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        content: [{ type: "text", text: "Hi Acme team, I have 5 years of TypeScript and React experience." }]
      })
    });
    vi.stubGlobal("fetch", fetchMock);

    const text = await generateCoverLetter({
      apiKey: "sk-ant-test",
      model: "claude-3-5-sonnet-latest",
      profile: SAMPLE_PROFILE,
      resumeText: "TypeScript and React engineer",
      jobTitle: "Frontend Engineer",
      company: "Acme",
      jobDescription: "Build React UIs"
    });

    expect(text).toContain("Acme");
    const callBody = JSON.parse(fetchMock.mock.calls[0][1].body as string) as {
      messages: Array<{ content: string }>;
      model: string;
    };
    expect(callBody.model).toBe("claude-3-5-sonnet-latest");
    expect(callBody.messages[0].content).toContain("NEVER invent or fabricate");
    expect(callBody.messages[0].content).toContain("250 words or less");
  });

  it("maps missing key, rate limit (429), and network failure to clear messages", async () => {
    await expect(
      answerCustomQuestion({
        apiKey: "",
        profile: SAMPLE_PROFILE,
        resumeText: "",
        jobTitle: "Eng",
        company: "Acme",
        jobDescription: "Build stuff",
        question: "Why here?"
      })
    ).rejects.toThrow(/Missing Claude API key/i);

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 429,
        statusText: "Too Many Requests",
        text: async () => "rate limit"
      })
    );
    await expect(
      answerCustomQuestion({
        apiKey: "sk-ant-test",
        profile: SAMPLE_PROFILE,
        resumeText: "",
        jobTitle: "Eng",
        company: "Acme",
        jobDescription: "Build stuff",
        question: "Why here?"
      })
    ).rejects.toThrow(/rate limit/i);

    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(
      answerCustomQuestion({
        apiKey: "sk-ant-test",
        profile: SAMPLE_PROFILE,
        resumeText: "",
        jobTitle: "Eng",
        company: "Acme",
        jobDescription: "Build stuff",
        question: "Why here?"
      })
    ).rejects.toThrow(/Network error/i);
  });
});
