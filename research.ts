import Anthropic from "@anthropic-ai/sdk";
import { writeFileSync, mkdirSync } from "fs";
import { join } from "path";

const SYSTEM_PROMPT = `You are a senior management consultant preparing a pre-meeting research brief.
Use web search to find current, accurate information about the company.
Be specific with numbers, names, and dates — no vague generalities.
If you cannot find specific data, say so rather than fabricating.`;

function buildPrompt(company: string, date: string): string {
  return `Research "${company}" and produce a structured brief in this exact format:

# ${company} — Research Brief
Generated: ${date}

## Company Overview
Industry, headquarters location, approximate annual revenue, number of employees, and a 2-3 sentence description of what they do.

## Recent News
3-5 bullet points of recent developments, announcements, or press coverage. Include approximate dates.

## Key Challenges / Strategic Priorities
What the company is currently focused on — transformation initiatives, market pressures, strategic bets, or operational challenges.

## Consulting Angles
Where a GBS/transformation/strategy consultant could add value. Be specific about pain points and opportunities.

## Key People
CEO, CFO, and other relevant C-suite or senior leaders. Include name and title.

Output the brief in clean markdown. No preamble, no sign-off — just the brief.`;
}

async function research(company: string): Promise<string> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    console.error("Error: ANTHROPIC_API_KEY environment variable is not set.");
    console.error("Copy .env.example to .env and add your key.");
    process.exit(1);
  }

  const client = new Anthropic({ apiKey });
  const date = new Date().toISOString().split("T")[0];

  console.log(`\nResearching ${company}...\n`);

  const response = await client.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 4096,
    system: SYSTEM_PROMPT,
    tools: [
      {
        type: "web_search_20250305" as any,
        name: "web_search",
        max_uses: 5,
      },
    ],
    messages: [
      {
        role: "user",
        content: buildPrompt(company, date),
      },
    ],
  });

  const textBlocks = response.content.filter((block) => block.type === "text");
  const brief = textBlocks.map((block) => block.text).join("\n\n");

  if (!brief.trim()) {
    throw new Error("No text content returned from API");
  }

  return brief;
}

function saveBrief(company: string, brief: string): string {
  const date = new Date().toISOString().split("T")[0];
  const slug = company
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  const filename = `${slug}-${date}.md`;
  const dir = join(import.meta.dirname ?? ".", "briefs");

  mkdirSync(dir, { recursive: true });

  const filepath = join(dir, filename);
  writeFileSync(filepath, brief, "utf-8");

  return filepath;
}

async function main() {
  const company = process.argv[2];

  if (!company) {
    console.error('Usage: npx tsx research.ts "Company Name"');
    process.exit(1);
  }

  try {
    const brief = await research(company);
    console.log(brief);

    const filepath = saveBrief(company, brief);
    console.log(`\nBrief saved to: ${filepath}`);
  } catch (err: any) {
    if (err?.status === 401) {
      console.error("Invalid API key. Check your ANTHROPIC_API_KEY.");
    } else if (err?.status === 429) {
      console.error("Rate limited. Wait a moment and try again.");
    } else {
      console.error(
        "Research failed:",
        err instanceof Error ? err.message : err
      );
    }
    process.exit(1);
  }
}

main();
