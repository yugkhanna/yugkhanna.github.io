import { type ComponentType, lazy } from "react";

/**
 * Live visuals for articles. In a post's Markdown, a fenced block marked `figure` holds the name on
 * its first line, and a caption that also describes the visual in words below it.
 * Each one loads only on a post that uses it.
 */
export const figures: Record<string, ComponentType> = {
  "blog-without-its-newest-post": lazy(() => import("./Evidence")),
  "one-block": lazy(() => import("./OneBlock")),
  "one-board": lazy(() => import("./OneBoard")),
  "layers-in-time": lazy(() => import("./LayersInTime")),
  "falling-question": lazy(() => import("./FallingQuestion")),
  "surface-limit-chart": lazy(() => import("./SurfaceLimitChart")),
  "break-the-blog": lazy(() => import("./BreakTheBlog")),
  "one-frame": lazy(() => import("./OneFrame")),
  "cost-chart": lazy(() => import("./CostChart")),
  "whole-stack": lazy(() => import("./WholeStack")),
  "every-alarm": lazy(async () => ({
    default: (await import("./UpdateWall")).EveryAlarm,
  })),
  "quiet-alarm": lazy(async () => ({
    default: (await import("./UpdateWall")).QuietAlarm,
  })),
  "glass-box": lazy(() => import("./GlassBox")),
  "open-the-box": lazy(() => import("./OpenTheBox")),
  "play-the-reviewer": lazy(() => import("./PlayTheReviewer")),
  "who-stopped-what": lazy(() => import("./WhoStoppedWhat")),
  "woke-up": lazy(() => import("./WokeUp")),
  "approval-rule": lazy(() => import("./ApprovalRule")),
};
