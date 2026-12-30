import { z } from "zod";
import { createApiServer } from "./app.js";
import { resolveAdminApiKeyFromEnv } from "./http/auth.js";
import {
  resolveParticipantAuthModeFromEnv,
  resolveParticipantTokenSecretFromEnv,
} from "./http/participant-token.js";
import { createStoreFromEnv } from "./store/create-store.js";

const EnvSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3100),
  HOST: z.string().trim().min(1).default("0.0.0.0"),
});

async function main(): Promise<void> {
  const env = EnvSchema.parse({
    PORT: process.env.PORT,
    HOST: process.env.HOST,
  });

  const adminApiKey = resolveAdminApiKeyFromEnv(process.env);
  const participantTokenSecret = resolveParticipantTokenSecretFromEnv(
    process.env,
  );
  const participantAuthMode = resolveParticipantAuthModeFromEnv(process.env);
  const trustProxy = process.env.TRUST_PROXY === "true";
  const { store, driver, rateLimiter } = await createStoreFromEnv(process.env);
  const app = await createApiServer({
    store,
    ownStore: true,
    logger: true,
    adminApiKey,
    participantTokenSecret,
    participantAuthMode,
    rateLimiter,
    trustProxy,
  });

  const shutdown = async (signal: string): Promise<void> => {
    app.log.info({ signal, driver }, "Shutting down API server");
    await app.close();
    process.exit(0);
  };

  process.once("SIGINT", () => {
    void shutdown("SIGINT");
  });
  process.once("SIGTERM", () => {
    void shutdown("SIGTERM");
  });

  try {
    await app.listen({ port: env.PORT, host: env.HOST });
    app.log.info(
      { port: env.PORT, host: env.HOST, driver, authMode: participantAuthMode },
      "H5 Games API server listening",
    );
  } catch (err) {
    app.log.error({ err, driver }, "Failed to start H5 Games API server");
    await app.close();
    process.exit(1);
  }
}

void main();
