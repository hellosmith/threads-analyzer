/**
 * 인기글 분석 엔진
 */

import dayjs from "dayjs";
import type { AnalyzedPost } from "./api.js";

export interface TimeSlot {
  hour: number;
  dayOfWeek: number;  // 0=일, 6=토
  avgEngagement: number;
  postCount: number;
}

export interface ContentAnalysis {
  avgLength: number;
  withMedia: { count: number; avgEngagement: number };
  textOnly: { count: number; avgEngagement: number };
  withQuote: { count: number; avgEngagement: number };
  topHashtags: { tag: string; count: number; avgEngagement: number }[];
}

export interface AnalysisReport {
  summary: {
    totalPosts: number;
    totalViews: number;
    totalLikes: number;
    totalReplies: number;
    totalReposts: number;
    avgEngagementScore: number;
    avgEngagementRate?: number;
    bestPost: AnalyzedPost | null;
    worstPost: AnalyzedPost | null;
  };
  topPosts: AnalyzedPost[];
  bestTimeSlots: TimeSlot[];
  contentAnalysis: ContentAnalysis;
  trends: {
    direction: "up" | "down" | "stable";
    recentAvg: number;
    olderAvg: number;
    changePercent: number;
  };
}

const DAY_NAMES = ["일", "월", "화", "수", "목", "금", "토"];

export function getDayName(dayOfWeek: number): string {
  return DAY_NAMES[dayOfWeek] ?? "?";
}

export function analyze(posts: AnalyzedPost[], topN = 10): AnalysisReport {
  if (posts.length === 0) {
    return {
      summary: {
        totalPosts: 0, totalViews: 0, totalLikes: 0, totalReplies: 0,
        totalReposts: 0, avgEngagementScore: 0, bestPost: null, worstPost: null,
      },
      topPosts: [],
      bestTimeSlots: [],
      contentAnalysis: {
        avgLength: 0,
        withMedia: { count: 0, avgEngagement: 0 },
        textOnly: { count: 0, avgEngagement: 0 },
        withQuote: { count: 0, avgEngagement: 0 },
        topHashtags: [],
      },
      trends: { direction: "stable", recentAvg: 0, olderAvg: 0, changePercent: 0 },
    };
  }

  // ─── 요약 ──────────────────────────────────────────────────
  const totalViews = posts.reduce((s, p) => s + (p.insights.views ?? 0), 0);
  const totalLikes = posts.reduce((s, p) => s + (p.insights.likes ?? 0), 0);
  const totalReplies = posts.reduce((s, p) => s + (p.insights.replies ?? 0), 0);
  const totalReposts = posts.reduce((s, p) => s + (p.insights.reposts ?? 0), 0);
  const avgScore = posts.reduce((s, p) => s + p.engagement_score, 0) / posts.length;
  const rates = posts.filter((p) => p.engagement_rate !== undefined);
  const avgRate = rates.length > 0
    ? rates.reduce((s, p) => s + (p.engagement_rate ?? 0), 0) / rates.length
    : undefined;

  const sorted = [...posts].sort((a, b) => b.engagement_score - a.engagement_score);
  const bestPost = sorted[0] ?? null;
  const worstPost = sorted[sorted.length - 1] ?? null;

  // ─── 탑 게시글 ────────────────────────────────────────────
  const topPosts = sorted.slice(0, topN);

  // ─── 최적 시간대 분석 ─────────────────────────────────────
  const timeMap = new Map<string, { total: number; count: number; hour: number; dow: number }>();
  for (const post of posts) {
    const d = dayjs(post.timestamp);
    const hour = d.hour();
    const dow = d.day();
    const key = `${dow}-${hour}`;
    const entry = timeMap.get(key) ?? { total: 0, count: 0, hour, dow };
    entry.total += post.engagement_score;
    entry.count++;
    timeMap.set(key, entry);
  }

  const bestTimeSlots: TimeSlot[] = [...timeMap.values()]
    .map((e) => ({
      hour: e.hour,
      dayOfWeek: e.dow,
      avgEngagement: e.total / e.count,
      postCount: e.count,
    }))
    .sort((a, b) => b.avgEngagement - a.avgEngagement)
    .slice(0, 5);

  // ─── 콘텐츠 분석 ──────────────────────────────────────────
  const textLengths = posts.map((p) => (p.text?.length ?? 0));
  const avgLength = textLengths.reduce((a, b) => a + b, 0) / textLengths.length;

  const mediaPosts = posts.filter((p) => p.media_type && p.media_type !== "TEXT_POST");
  const textOnlyPosts = posts.filter((p) => !p.media_type || p.media_type === "TEXT_POST");
  const quotePosts = posts.filter((p) => p.is_quote_post);

  const avgEng = (list: AnalyzedPost[]) =>
    list.length > 0 ? list.reduce((s, p) => s + p.engagement_score, 0) / list.length : 0;

  // 해시태그 분석
  const tagMap = new Map<string, { count: number; totalEng: number }>();
  for (const post of posts) {
    const tags = post.text?.match(/#[\w가-힣]+/g) ?? [];
    for (const tag of tags) {
      const lower = tag.toLowerCase();
      const entry = tagMap.get(lower) ?? { count: 0, totalEng: 0 };
      entry.count++;
      entry.totalEng += post.engagement_score;
      tagMap.set(lower, entry);
    }
  }

  const topHashtags = [...tagMap.entries()]
    .map(([tag, e]) => ({ tag, count: e.count, avgEngagement: e.totalEng / e.count }))
    .sort((a, b) => b.avgEngagement - a.avgEngagement)
    .slice(0, 10);

  // ─── 트렌드 분석 ──────────────────────────────────────────
  const half = Math.floor(posts.length / 2);
  const byTime = [...posts].sort(
    (a, b) => dayjs(b.timestamp).unix() - dayjs(a.timestamp).unix()
  );
  const recentPosts = byTime.slice(0, half);
  const olderPosts = byTime.slice(half);

  const recentAvg = avgEng(recentPosts);
  const olderAvg = avgEng(olderPosts);
  const changePercent = olderAvg > 0 ? ((recentAvg - olderAvg) / olderAvg) * 100 : 0;
  const direction: "up" | "down" | "stable" =
    changePercent > 10 ? "up" : changePercent < -10 ? "down" : "stable";

  return {
    summary: {
      totalPosts: posts.length,
      totalViews,
      totalLikes,
      totalReplies,
      totalReposts,
      avgEngagementScore: Math.round(avgScore),
      avgEngagementRate: avgRate,
      bestPost,
      worstPost,
    },
    topPosts,
    bestTimeSlots,
    contentAnalysis: {
      avgLength: Math.round(avgLength),
      withMedia: { count: mediaPosts.length, avgEngagement: Math.round(avgEng(mediaPosts)) },
      textOnly: { count: textOnlyPosts.length, avgEngagement: Math.round(avgEng(textOnlyPosts)) },
      withQuote: { count: quotePosts.length, avgEngagement: Math.round(avgEng(quotePosts)) },
      topHashtags,
    },
    trends: { direction, recentAvg: Math.round(recentAvg), olderAvg: Math.round(olderAvg), changePercent: Math.round(changePercent) },
  };
}
