/**
 * 터미널 출력 포매터
 */

import chalk from "chalk";
import Table from "cli-table3";
import dayjs from "dayjs";
import type { AnalyzedPost } from "./api.js";
import { type AnalysisReport, getDayName } from "./analyzer.js";

function truncate(text: string | undefined, max: number): string {
  if (!text) return "(내용 없음)";
  const clean = text.replace(/\n/g, " ").trim();
  return clean.length > max ? clean.slice(0, max) + "…" : clean;
}

function num(n: number): string {
  return n.toLocaleString("ko-KR");
}

export function displayReport(report: AnalysisReport): void {
  const { summary, topPosts, bestTimeSlots, contentAnalysis, trends } = report;

  // ─── 헤더 ──────────────────────────────────────────────────
  console.log();
  console.log(chalk.bold.cyan("━".repeat(60)));
  console.log(chalk.bold.cyan("  📊 Threads 인기글 분석 리포트"));
  console.log(chalk.bold.cyan("━".repeat(60)));

  // ─── 요약 ──────────────────────────────────────────────────
  console.log();
  console.log(chalk.bold.white("📋 요약"));
  console.log(chalk.dim("─".repeat(40)));
  console.log(`  게시글 수     ${chalk.bold(num(summary.totalPosts))}`);
  console.log(`  총 조회수     ${chalk.bold(num(summary.totalViews))}`);
  console.log(`  총 좋아요     ${chalk.bold.red("♥ " + num(summary.totalLikes))}`);
  console.log(`  총 답글       ${chalk.bold.blue("💬 " + num(summary.totalReplies))}`);
  console.log(`  총 리포스트   ${chalk.bold.green("🔄 " + num(summary.totalReposts))}`);
  console.log(`  평균 점수     ${chalk.bold.yellow("⚡ " + num(summary.avgEngagementScore))}`);
  if (summary.avgEngagementRate !== undefined) {
    console.log(`  평균 참여율   ${chalk.bold.magenta(summary.avgEngagementRate.toFixed(2) + "%")}`);
  }

  // ─── 트렌드 ────────────────────────────────────────────────
  console.log();
  console.log(chalk.bold.white("📈 트렌드"));
  console.log(chalk.dim("─".repeat(40)));
  const arrow = trends.direction === "up" ? chalk.green("↑ 상승") :
                trends.direction === "down" ? chalk.red("↓ 하락") :
                chalk.yellow("→ 유지");
  console.log(`  방향          ${arrow} (${trends.changePercent > 0 ? "+" : ""}${trends.changePercent}%)`);
  console.log(`  최근 평균     ${chalk.bold(num(trends.recentAvg))}`);
  console.log(`  이전 평균     ${chalk.bold(num(trends.olderAvg))}`);

  // ─── 인기글 TOP ────────────────────────────────────────────
  console.log();
  console.log(chalk.bold.white(`🏆 인기글 TOP ${topPosts.length}`));
  console.log(chalk.dim("─".repeat(40)));

  const table = new Table({
    head: [
      chalk.dim("#"),
      chalk.dim("내용"),
      chalk.dim("👁"),
      chalk.dim("♥"),
      chalk.dim("💬"),
      chalk.dim("🔄"),
      chalk.dim("⚡"),
      chalk.dim("날짜"),
    ],
    colWidths: [4, 35, 9, 7, 6, 6, 7, 12],
    wordWrap: true,
    style: { head: [], border: ["dim"] },
  });

  topPosts.forEach((post, i) => {
    table.push([
      chalk.bold(`${i + 1}`),
      truncate(post.text, 30),
      num(post.insights.views ?? 0),
      chalk.red(num(post.insights.likes ?? 0)),
      chalk.blue(num(post.insights.replies ?? 0)),
      chalk.green(num(post.insights.reposts ?? 0)),
      chalk.yellow(num(post.engagement_score)),
      dayjs(post.timestamp).format("MM/DD HH:mm"),
    ]);
  });

  console.log(table.toString());

  // ─── 최적 시간대 ──────────────────────────────────────────
  console.log();
  console.log(chalk.bold.white("⏰ 최적 게시 시간대"));
  console.log(chalk.dim("─".repeat(40)));

  const timeTable = new Table({
    head: [chalk.dim("#"), chalk.dim("요일"), chalk.dim("시간"), chalk.dim("평균 점수"), chalk.dim("게시글 수")],
    style: { head: [], border: ["dim"] },
  });

  bestTimeSlots.forEach((slot, i) => {
    const bar = "█".repeat(Math.min(Math.round(slot.avgEngagement / (bestTimeSlots[0]?.avgEngagement || 1) * 10), 20));
    timeTable.push([
      chalk.bold(`${i + 1}`),
      chalk.cyan(getDayName(slot.dayOfWeek) + "요일"),
      chalk.white(`${slot.hour.toString().padStart(2, "0")}:00`),
      chalk.yellow(`${num(Math.round(slot.avgEngagement))} ${chalk.dim(bar)}`),
      `${slot.postCount}개`,
    ]);
  });

  console.log(timeTable.toString());

  // ─── 콘텐츠 분석 ──────────────────────────────────────────
  console.log();
  console.log(chalk.bold.white("📝 콘텐츠 분석"));
  console.log(chalk.dim("─".repeat(40)));
  console.log(`  평균 글자 수    ${chalk.bold(num(contentAnalysis.avgLength) + "자")}`);
  console.log(`  텍스트만        ${chalk.bold(num(contentAnalysis.textOnly.count) + "개")} (평균 ⚡${num(contentAnalysis.textOnly.avgEngagement)})`);
  console.log(`  미디어 포함     ${chalk.bold(num(contentAnalysis.withMedia.count) + "개")} (평균 ⚡${num(contentAnalysis.withMedia.avgEngagement)})`);
  console.log(`  인용 포함       ${chalk.bold(num(contentAnalysis.withQuote.count) + "개")} (평균 ⚡${num(contentAnalysis.withQuote.avgEngagement)})`);

  if (contentAnalysis.topHashtags.length > 0) {
    console.log();
    console.log(chalk.bold.white("  🏷️ 인기 해시태그"));
    for (const tag of contentAnalysis.topHashtags.slice(0, 5)) {
      console.log(`    ${chalk.cyan(tag.tag)} × ${tag.count}회 (평균 ⚡${num(Math.round(tag.avgEngagement))})`);
    }
  }

  // ─── 인사이트 ──────────────────────────────────────────────
  console.log();
  console.log(chalk.bold.white("💡 인사이트"));
  console.log(chalk.dim("─".repeat(40)));

  // 미디어 vs 텍스트 비교
  if (contentAnalysis.withMedia.count > 0 && contentAnalysis.textOnly.count > 0) {
    const mediaWins = contentAnalysis.withMedia.avgEngagement > contentAnalysis.textOnly.avgEngagement;
    const diff = Math.abs(contentAnalysis.withMedia.avgEngagement - contentAnalysis.textOnly.avgEngagement);
    console.log(
      mediaWins
        ? chalk.green(`  ✓ 미디어 포함 게시글이 텍스트만보다 평균 ⚡${num(diff)} 더 높음`)
        : chalk.blue(`  ✓ 텍스트 전용 게시글이 미디어 포함보다 평균 ⚡${num(diff)} 더 높음`)
    );
  }

  // 최적 시간
  if (bestTimeSlots.length > 0) {
    const best = bestTimeSlots[0];
    console.log(
      chalk.green(`  ✓ 최고 반응 시간: ${getDayName(best.dayOfWeek)}요일 ${best.hour}시 (평균 ⚡${num(Math.round(best.avgEngagement))})`)
    );
  }

  // 트렌드 인사이트
  if (trends.direction === "up") {
    console.log(chalk.green(`  ✓ 최근 게시글 반응이 ${trends.changePercent}% 상승 추세! 🚀`));
  } else if (trends.direction === "down") {
    console.log(chalk.red(`  ⚠ 최근 게시글 반응이 ${Math.abs(trends.changePercent)}% 하락 추세`));
  }

  // 베스트 포스트
  if (summary.bestPost) {
    console.log();
    console.log(chalk.bold.white("  🥇 최고 인기글"));
    console.log(chalk.dim(`     "${truncate(summary.bestPost.text, 50)}"`));
    console.log(chalk.dim(`     ⚡${num(summary.bestPost.engagement_score)} | ♥${num(summary.bestPost.insights.likes ?? 0)} | 👁${num(summary.bestPost.insights.views ?? 0)}`));
    if (summary.bestPost.permalink) {
      console.log(chalk.dim(`     ${summary.bestPost.permalink}`));
    }
  }

  console.log();
  console.log(chalk.bold.cyan("━".repeat(60)));
  console.log();
}

export function displayPostList(posts: AnalyzedPost[]): void {
  console.log();
  console.log(chalk.bold(`총 ${posts.length}개 게시글`));

  for (const [i, post] of posts.entries()) {
    console.log();
    console.log(chalk.bold.white(`#${i + 1}`), chalk.dim(dayjs(post.timestamp).format("YYYY-MM-DD HH:mm")));
    console.log(chalk.white(truncate(post.text, 80)));
    console.log(
      chalk.dim("  ") +
      chalk.dim(`👁 ${num(post.insights.views ?? 0)}`) + "  " +
      chalk.red(`♥ ${num(post.insights.likes ?? 0)}`) + "  " +
      chalk.blue(`💬 ${num(post.insights.replies ?? 0)}`) + "  " +
      chalk.green(`🔄 ${num(post.insights.reposts ?? 0)}`) + "  " +
      chalk.yellow(`⚡ ${num(post.engagement_score)}`)
    );
    if (post.permalink) console.log(chalk.dim(`  ${post.permalink}`));
  }
  console.log();
}
