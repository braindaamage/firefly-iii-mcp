type LogLevel = "debug" | "info" | "warn" | "error";

const LEVELS: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

function getConfiguredLevel(): LogLevel {
  const raw = process.env.LOG_LEVEL ?? "info";
  if (raw in LEVELS) return raw as LogLevel;
  return "info";
}

function shouldLog(level: LogLevel): boolean {
  return LEVELS[level] >= LEVELS[getConfiguredLevel()];
}

function formatMessage(level: LogLevel, message: string): string {
  return `[${new Date().toISOString()}] [${level.toUpperCase()}] ${message}`;
}

export const logger = {
  debug(message: string): void {
    if (shouldLog("debug")) {
      console.error(formatMessage("debug", message));
    }
  },
  info(message: string): void {
    if (shouldLog("info")) {
      console.error(formatMessage("info", message));
    }
  },
  warn(message: string): void {
    if (shouldLog("warn")) {
      console.error(formatMessage("warn", message));
    }
  },
  error(message: string): void {
    if (shouldLog("error")) {
      console.error(formatMessage("error", message));
    }
  },
};
