import type { JobPosting, JobScore } from "../types";

const CLAUDE_API_URL = "https://api.anthropic.com/v1/messages";
const CLAUDE_MODEL = "claude-3-5-sonnet-latest";

/** Parses JSON array of job scores from Claude's text response. */
export function parseScoreResponse(rawText: string, jobs: JobPosting[]): JobScore[] {
  try {
    const jsonMatch = rawText.match(/\[[\s\S]*\]/);
    if (!jsonMatch) {
      throw new Error("Claude response did not contain a JSON array.");
    }
    const parsed = JSON.parse(jsonMatch[0]) as Array<{
      jobId?: string;
      score?: number;
      summary?: string;
      matchedSkills?: string[];
      missingSkills?: string[];
    }>;

    return parsed.map((item, idx) => ({
      jobId: item.jobId || jobs[idx]?.id || `job-${idx}`,
      score: Math.max(0, Math.min(100, Math.round(Number(item.score ?? 0)))),
      summary: String(item.summary ?? "No summary provided."),
      matchedSkills: Array.isArray(item.matchedSkills) ? item.matchedSkills.map(String) : [],
      missingSkills: Array.isArray(item.missingSkills) ? item.missingSkills.map(String) : []
    }));
  } catch (error) {
    console.error("Failed to parse Claude score response:", error);
    throw error;
  }
}

/** Calls the Claude API using the user's own API key to score jobs against their resume. */
export async function scoreJobsWithClaude(
  apiKey: string,
  resumeText: string,
  jobs: JobPosting[]
): Promise<JobScore[]> {
  try {
    if (!apiKey.trim()) {
      throw new Error("Claude API key is missing. Add it in Options.");
    }
    if (!resumeText.trim()) {
      throw new Error("Resume text is missing. Add your resume in Options.");
    }
    if (jobs.length === 0) {
      return [];
    }

    const compactJobs = jobs.slice(0, 10).map((job) => ({
      jobId: job.id,
      title: job.title,
      company: job.company,
      location: job.location,
      salary: job.salary ?? "",
      description: job.description.slice(0, 1200)
    }));

    const prompt = [
      "Score each job from 0 to 100 against the candidate resume.",
      "Return ONLY a JSON array of objects with keys: jobId, score, summary, matchedSkills, missingSkills.",
      "",
      `RESUME:\n${resumeText.slice(0, 4000)}`,
      "",
      `JOBS:\n${JSON.stringify(compactJobs, null, 2)}`
    ].join("\n");

    const response = await fetch(CLAUDE_API_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey.trim(),
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true"
      },
      body: JSON.stringify({
        model: CLAUDE_MODEL,
        max_tokens: 1500,
        messages: [{ role: "user", content: prompt }]
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Claude API error (${response.status}): ${errorText}`);
    }

    const data = (await response.json()) as {
      content?: Array<{ type: string; text?: string }>;
    };
    const textBlock = data.content?.find((block) => block.type === "text")?.text ?? "";
    return parseScoreResponse(textBlock, compactJobs.map((j, i) => jobs[i] ?? { ...jobs[0], id: j.jobId }));
  } catch (error) {
    console.error("Failed to score jobs with Claude:", error);
    throw error;
  }
}
