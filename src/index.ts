import { config } from "./config.js";
import { createServer } from "./server.js";
import { logger } from "./utils/logger.js";

// 应用入口：创建 Express 服务并监听端口。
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

// Docker / 云服务器停止容器时会发 SIGTERM，这里做优雅关闭，避免请求中断得太突然。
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
