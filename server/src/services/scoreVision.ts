import Anthropic from "@anthropic-ai/sdk";
import { env } from "../env.js";

let client: Anthropic | null = null;

function anthropicClient(): Anthropic {
  if (!env.anthropicApiKey) throw new Error("AI scoreboard analysis is not configured");
  if (!client) client = new Anthropic({ apiKey: env.anthropicApiKey });
  return client;
}

const MEDIA_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
type MediaType = (typeof MEDIA_TYPES)[number];

export function isSupportedMediaType(m: string): m is MediaType {
  return (MEDIA_TYPES as readonly string[]).includes(m);
}

interface TeamContext {
  tag: string;
  name: string;
  gamertags: string[];
}

export interface VisionResult {
  winner: "challenger" | "challenged" | "unclear";
  score_challenger: string | null;
  score_challenged: string | null;
  confidence: "high" | "medium" | "low";
  reasoning: string;
}

/**
 * Reads an end-of-match scoreboard screenshot and figures out who won by
 * matching the gamertags/names visible in the image against each team's
 * known roster (passed in as context — the model can't otherwise tell which
 * side is "challenger" vs "challenged").
 */
export async function analyzeScoreboard(params: {
  imageBase64: string;
  mediaType: MediaType;
  challenger: TeamContext;
  challenged: TeamContext;
}): Promise<VisionResult> {
  const anthropic = anthropicClient();

  const prompt = `You are reading an end-of-match scoreboard screenshot from a competitive Call of Duty: Black Ops match.

Team "challenger" = [${params.challenger.tag}] ${params.challenger.name}. Roster gamertags: ${params.challenger.gamertags.join(", ") || "unknown"}.
Team "challenged" = [${params.challenged.tag}] ${params.challenged.name}. Roster gamertags: ${params.challenged.gamertags.join(", ") || "unknown"}.

Match the player names visible in the screenshot against these two rosters to work out which side of the scoreboard is which team, then use the score/rounds/kills shown to determine the winner. If the names don't clearly match either roster, or the image isn't a readable scoreboard, say "unclear" rather than guessing.

Respond with ONLY a JSON object and nothing else, no markdown fences:
{"winner":"challenger"|"challenged"|"unclear","score_challenger":"<score as shown, or null>","score_challenged":"<score as shown, or null>","confidence":"high"|"medium"|"low","reasoning":"<one short sentence>"}`;

  const msg = await anthropic.messages.create({
    model: "claude-sonnet-5",
    max_tokens: 400,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: { type: "base64", media_type: params.mediaType, data: params.imageBase64 },
          },
          { type: "text", text: prompt },
        ],
      },
    ],
  });

  const textBlock = msg.content.find((b) => b.type === "text");
  const raw = textBlock && "text" in textBlock ? textBlock.text : "";
  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error("AI response did not contain a JSON object");

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(jsonMatch[0]);
  } catch {
    throw new Error("AI response was not valid JSON");
  }

  const winner =
    parsed.winner === "challenger" || parsed.winner === "challenged" ? parsed.winner : "unclear";
  const confidence =
    parsed.confidence === "high" || parsed.confidence === "medium" || parsed.confidence === "low"
      ? parsed.confidence
      : "low";

  return {
    winner,
    score_challenger: typeof parsed.score_challenger === "string" ? parsed.score_challenger : null,
    score_challenged: typeof parsed.score_challenged === "string" ? parsed.score_challenged : null,
    confidence,
    reasoning: typeof parsed.reasoning === "string" ? parsed.reasoning.slice(0, 500) : "",
  };
}
