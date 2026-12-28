const spec = {
  openapi: "3.0.3",
  info: {
    title: "noti-news API",
    version: "1.0.0",
    description: "Daily tech news bot for Discord. Try `/api/health` here.",
  },
  servers: [{ url: "/" }],
  paths: {
    "/api/health": {
      get: {
        summary: "Health check",
        description: "Shows if the server runs and the env vars are set. Never shows their values.",
        parameters: [
          {
            name: "gemini",
            in: "query",
            required: false,
            description: "Set to 1 to also check the Gemini key and model (no tokens used).",
            schema: { type: "string", enum: ["1"] },
          },
        ],
        responses: {
          "200": { description: "All good", content: { "application/json": { schema: { $ref: "#/components/schemas/Health" } } } },
          "503": { description: "Something is missing or Gemini failed", content: { "application/json": { schema: { $ref: "#/components/schemas/Health" } } } },
        },
      },
    },
    "/api/discord": {
      post: {
        summary: "Discord interactions endpoint",
        description:
          "Called by Discord only. Every request must carry a valid Ed25519 signature, " +
          "so calling it from here returns 401. That 401 means the endpoint is up.",
        parameters: [
          { name: "x-signature-ed25519", in: "header", required: true, schema: { type: "string" } },
          { name: "x-signature-timestamp", in: "header", required: true, schema: { type: "string" } },
        ],
        requestBody: {
          required: true,
          content: { "application/json": { schema: { type: "object", example: { type: 1 } } } },
        },
        responses: {
          "200": { description: "Handled (PING -> {type:1}, /news -> {type:5} then follow-up)" },
          "401": { description: "Invalid signature" },
          "500": { description: "Server env not set" },
        },
      },
    },
    "/api/openapi": {
      get: { summary: "This OpenAPI spec", responses: { "200": { description: "OpenAPI JSON" } } },
    },
  },
  components: {
    schemas: {
      Health: {
        type: "object",
        properties: {
          ok: { type: "boolean" },
          time: { type: "string", format: "date-time" },
          commit: { type: "string", example: "657b693" },
          region: { type: "string", example: "iad1" },
          env: {
            type: "object",
            properties: {
              GEMINI_API_KEY: { type: "boolean" },
              DISCORD_PUBLIC_KEY: { type: "boolean" },
              DISCORD_APP_ID: { type: "boolean" },
            },
          },
          gemini: {
            type: "object",
            properties: {
              ok: { type: "boolean" },
              model: { type: "string" },
              ms: { type: "integer" },
              status: { type: "integer", nullable: true },
              error: { type: "string" },
            },
          },
          ms: { type: "integer" },
        },
      },
    },
  },
};

export function GET(): Response {
  return new Response(JSON.stringify(spec, null, 2), {
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}
