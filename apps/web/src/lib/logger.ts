type LogLevel = "info" | "warn" | "error" | "debug";

function log(level: LogLevel, message: string, meta?: Record<string, unknown>): void {
  if (process.env.NODE_ENV === "production") {
    process.stdout.write(
      JSON.stringify({ level, message, timestamp: new Date().toISOString(), ...meta }) + "\n",
    );
  } else {
    console[level](`[${level.toUpperCase()}] ${message}`, meta ?? "");
  }
}

export const logger = {
  info: (message: string, meta?: Record<string, unknown>) => log("info", message, meta),
  warn: (message: string, meta?: Record<string, unknown>) => log("warn", message, meta),
  error: (message: string, meta?: Record<string, unknown>) => log("error", message, meta),
  debug: (message: string, meta?: Record<string, unknown>) => log("debug", message, meta),
};
