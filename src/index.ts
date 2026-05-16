import { config } from "./config.js";
import { createServer } from "./server.js";
import { logger } from "./utils/logger.js";

const app = createServer();

const server = app.listen(config.PORT, () => {
  logger.info(
    {
      port: config.PORT,
      baseUrl: config.PUBLIC_BASE_URL,
    },
    "Prism Reviewer is listening",
  );
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    logger.info({ signal }, "Shutting down Prism Reviewer");
    server.close((error) => {
      if (error) {
        logger.error({ error }, "Failed to shut down cleanly");
        process.exit(1);
      }
      process.exit(0);
    });
  });
}
