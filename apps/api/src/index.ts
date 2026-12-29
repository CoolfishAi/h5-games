import { z } from "zod";
import { createApiServer } from "./app.js";

const EnvSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3100),
  HOST: z.string().trim().min(1).default("0.0.0.0"),
});

async function main(): Promise<void> {
  const env = EnvSchema.parse({
    PORT: process.env.PORT,
    HOST: process.env.HOST,
  });

  const app = await createApiServer({ logger: true });

  const shutdown = async (signal: string): Promise<void> => {
    app.log.info({ signal }, "Shutting down API server");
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
      { port: env.PORT, host: env.HOST },
      "H5 Games API server listening",
    );
  } catch (err) {
    app.log.error({ err }, "Failed to start H5 Games API server");
    process.exit(1);
  }
}

void main();
