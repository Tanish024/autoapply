import * as pdfjsLib from "pdfjs-dist";
import { arrayBufferToBase64, base64ToUint8Array } from "./base64";

export { arrayBufferToBase64, base64ToUint8Array };

export interface ParsedResumeFields {
  email: string;
  phone: string;
  githubUrl: string;
  portfolioUrl: string;
  otherUrls: string[];
  skills: string[];
  rawText: string;
}

const KNOWN_SKILLS = [
  "TypeScript",
  "JavaScript",
  "React",
  "React.js",
  "Next.js",
  "Node.js",
  "Express",
  "Express.js",
  "MERN",
  "Python",
  "Go",
  "Rust",
  "Java",
  "C++",
  "Shell Scripting",
  "SQL",
  "PostgreSQL",
  "MongoDB",
  "Redis",
  "GraphQL",
  "REST",
  "REST APIs",
  "Docker",
  "Kubernetes",
  "AWS",
  "GCP",
  "Azure",
  "Terraform",
  "Tailwind CSS",
  "HTML",
  "HTML5",
  "CSS",
  "CSS3",
  "Git",
  "GitHub",
  "Linux",
  "Postman",
  "Vercel",
  "CI/CD",
  "GitHub Actions",
  "OpenCV",
  "MediaPipe",
  "PyTorch",
  "TensorFlow",
  "TensorFlow.js",
  "FastAPI",
  "Django",
  "Vitest",
  "Jest",
  "Playwright"
];

/** Extracts plain text from PDF bytes using pdfjs-dist. */
export async function extractTextFromPdfBytes(bytes: Uint8Array): Promise<string> {
  try {
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      "pdfjs-dist/build/pdf.worker.min.mjs",
      import.meta.url
    ).toString();

    const loadingTask = pdfjsLib.getDocument({ data: bytes });
    const pdf = await loadingTask.promise;
    const pages: string[] = [];

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();
      const strings = content.items
        .map((item) => ("str" in item ? item.str : ""))
        .filter(Boolean);
      pages.push(strings.join(" "));
    }

    return pages.join("\n").trim();
  } catch (error) {
    console.error("Failed to extract text from PDF:", error);
    throw error;
  }
}

/** Rule-based extractor for email, phone, links, and skills from resume text. */
export function parseResumeText(text: string): ParsedResumeFields {
  try {
    const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    const phoneMatch = text.match(/(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]?\d{3}[\s.-]?\d{4}/);

    const urlMatches = text.match(/https?:\/\/[^\s),;]+/gi) ?? [];
    const uniqueUrls = Array.from(
      new Set(urlMatches.map((u) => u.replace(/[.,;]+$/, "")))
    ).filter((u) => !u.toLowerCase().includes("linkedin.com"));

    const githubUrl = uniqueUrls.find((u) => u.toLowerCase().includes("github.com")) ?? "";
    const otherCandidates = uniqueUrls.filter((u) => u !== githubUrl);
    const portfolioUrl = otherCandidates[0] ?? "";
    const otherUrls = otherCandidates.slice(1);

    const skillSet = new Set<string>();
    const lowerText = text.toLowerCase();
    for (const skill of KNOWN_SKILLS) {
      const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(`(?:^|[^a-z0-9])${escaped.toLowerCase()}(?:$|[^a-z0-9])`, "i");
      if (regex.test(lowerText)) {
        skillSet.add(skill);
      }
    }

    const skillsLineMatch = text.match(/(?:skills|technologies|tech stack)\s*[:-]\s*([^\n]+)/i);
    if (skillsLineMatch?.[1]) {
      const tokens = skillsLineMatch[1]
        .split(/[,|•·]/)
        .map((t) => t.trim())
        .filter((t) => t.length > 1 && t.length <= 32);
      for (const token of tokens) {
        skillSet.add(token);
      }
    }

    return {
      email: emailMatch?.[0] ?? "",
      phone: phoneMatch?.[0]?.trim() ?? "",
      githubUrl,
      portfolioUrl,
      otherUrls,
      skills: Array.from(skillSet),
      rawText: text
    };
  } catch (error) {
    console.error("Failed to parse resume text:", error);
    return {
      email: "",
      phone: "",
      githubUrl: "",
      portfolioUrl: "",
      otherUrls: [],
      skills: [],
      rawText: text
    };
  }
}
