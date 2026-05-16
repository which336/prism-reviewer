import pino from "pino";

// 统一日志实例。生产环境输出 JSON，开发环境用 pino-pretty 方便阅读。
export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  transport:
    process.env.NODE_ENV === "production"
      ? undefined
      : {
          target: "pino-pretty",
          options: {
            colorize: true,
            translateTime: "SYS:standard",
          },
        },
});
