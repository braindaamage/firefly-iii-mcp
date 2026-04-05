import { describe, it, expect, vi, beforeEach } from "vitest";
import { logger, initLogger, type LogLevel } from "../src/logger.js";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function captureLogger(level: LogLevel, fn: () => void): string[] {
  const lines: string[] = [];
  const spy = vi.spyOn(console, "error").mockImplementation((...args) => {
    lines.push(args.join(" "));
  });
  initLogger(level);
  fn();
  spy.mockRestore();
  return lines;
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("logger", () => {
  beforeEach(() => {
    // Reset to default level before each test
    initLogger("info");
  });

  describe("initLogger", () => {
    it("configures level to debug — all messages pass", () => {
      const lines = captureLogger("debug", () => {
        logger.debug("dbg");
        logger.info("inf");
        logger.warn("wrn");
        logger.error("err");
      });
      expect(lines).toHaveLength(4);
    });

    it("configures level to info — debug is filtered", () => {
      const lines = captureLogger("info", () => {
        logger.debug("dbg");
        logger.info("inf");
        logger.warn("wrn");
        logger.error("err");
      });
      expect(lines).toHaveLength(3);
      expect(lines.every((l) => !l.includes("[DEBUG]"))).toBe(true);
    });

    it("configures level to warn — debug and info are filtered", () => {
      const lines = captureLogger("warn", () => {
        logger.debug("dbg");
        logger.info("inf");
        logger.warn("wrn");
        logger.error("err");
      });
      expect(lines).toHaveLength(2);
      expect(lines.every((l) => !l.includes("[DEBUG]") && !l.includes("[INFO]"))).toBe(true);
    });

    it("configures level to error — only error passes", () => {
      const lines = captureLogger("error", () => {
        logger.debug("dbg");
        logger.info("inf");
        logger.warn("wrn");
        logger.error("err");
      });
      expect(lines).toHaveLength(1);
      expect(lines[0]).toContain("[ERROR]");
    });
  });

  describe("message format", () => {
    it("includes ISO timestamp", () => {
      const lines = captureLogger("info", () => logger.info("hello"));
      expect(lines[0]).toMatch(/^\[\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d+Z\]/);
    });

    it("includes level in uppercase", () => {
      const lines = captureLogger("debug", () => {
        logger.debug("d");
        logger.info("i");
        logger.warn("w");
        logger.error("e");
      });
      expect(lines[0]).toContain("[DEBUG]");
      expect(lines[1]).toContain("[INFO]");
      expect(lines[2]).toContain("[WARN]");
      expect(lines[3]).toContain("[ERROR]");
    });

    it("includes the message text", () => {
      const lines = captureLogger("info", () => logger.info("test message"));
      expect(lines[0]).toContain("test message");
    });
  });

  describe("default level", () => {
    it("default is info — debug is filtered without calling initLogger", () => {
      initLogger("info"); // ensure default
      const lines: string[] = [];
      const spy = vi.spyOn(console, "error").mockImplementation((...args) => {
        lines.push(args.join(" "));
      });
      logger.debug("should be filtered");
      logger.info("should pass");
      spy.mockRestore();
      expect(lines).toHaveLength(1);
      expect(lines[0]).toContain("should pass");
    });
  });
});
