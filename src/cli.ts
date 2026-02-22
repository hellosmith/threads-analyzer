#!/usr/bin/env node

/**
 * Threads 인기글 분석 CLI
 *
 * 사용법:
 *   threads-analyzer analyze             # 전체 분석 리포트
 *   threads-analyzer top --count 20      # 인기글 TOP 20
 *   threads-analyzer search "#keyword"   # 키워드 검색
 *   threads-analyzer export              # JSON 리포트 내보내기
 *   threads-analyzer profile             # 프로필 정보
 */

import { Command } from "commander";
import chalk from "chalk";
import ora from "ora";
import * as fs from "node:fs";
import * as path from "node:path";
import dayjs from "dayjs";
import dotenv from "dotenv";
import { ThreadsAPI } from "./api.js";
import { analyze } from "./analyzer.js";
import { displayReport, displayPostList } from "./display.js";

dotenv.config();

function getToken(): string {
  const token = process.env.THREADS_ACCESS_TOKEN;
  if (!token) {
    console.error(chalk.red("\n❌ THREADS_ACCESS_TOKEN 환경변수가 설정되지 않았습니다."));
    console.error(chalk.dim("\n설정 방법:"));
    console.error(chalk.dim("  1. https://developers.facebook.com 에서 앱 생성"));
    console.error(chalk.dim("  2. Threads API 액세스 토큰 발급"));
    console.error(chalk.dim("  3. export THREADS_ACCESS_TOKEN=your_token"));
    console.error(chalk.dim("     또는 .env 파일에 THREADS_ACCESS_TOKEN=your_token"));
    console.error();
    process.exit(1);
  }
  return token;
}

const program = new Command();

program
  .name("threads-analyzer")
  .description("📊 Threads 인기글 분석 툴")
  .version("1.0.0");

// ─── analyze ─────────────────────────────────────────────────
program
  .command("analyze")
  .description("전체 분석 리포트 생성")
  .option("-n, --count <number>", "분석할 게시글 수", "50")
  .option("-t, --top <number>", "표시할 인기글 수", "10")
  .action(async (opts) => {
    const token = getToken();
    const api = new ThreadsAPI(token);
    const spinner = ora("프로필 정보 조회 중...").start();

    try {
      const profile = await api.getProfile();
      spinner.text = `@${profile.username} | 게시글 분석 중... (최대 ${opts.count}개)`;

      const posts = await api.analyzePosts(parseInt(opts.count), profile.followers_count);
      spinner.succeed(`@${profile.username} | ${posts.length}개 게시글 분석 완료`);

      const report = analyze(posts, parseInt(opts.top));
      displayReport(report);
    } catch (err: any) {
      spinner.fail("분석 실패");
      console.error(chalk.red(err.response?.data?.error?.message || err.message));
      process.exit(1);
    }
  });

// ─── top ─────────────────────────────────────────────────────
program
  .command("top")
  .description("인기글 목록 조회")
  .option("-n, --count <number>", "표시할 게시글 수", "10")
  .option("-f, --fetch <number>", "분석할 전체 게시글 수", "50")
  .action(async (opts) => {
    const token = getToken();
    const api = new ThreadsAPI(token);
    const spinner = ora("인기글 분석 중...").start();

    try {
      const posts = await api.analyzePosts(parseInt(opts.fetch));
      spinner.succeed(`${posts.length}개 분석 완료`);

      const topPosts = posts.slice(0, parseInt(opts.count));
      displayPostList(topPosts);
    } catch (err: any) {
      spinner.fail("조회 실패");
      console.error(chalk.red(err.response?.data?.error?.message || err.message));
      process.exit(1);
    }
  });

// ─── search ──────────────────────────────────────────────────
program
  .command("search <keyword>")
  .description("키워드/해시태그로 게시글 검색")
  .option("-n, --count <number>", "분석할 게시글 수", "50")
  .action(async (keyword, opts) => {
    const token = getToken();
    const api = new ThreadsAPI(token);
    const spinner = ora(`"${keyword}" 검색 중...`).start();

    try {
      const posts = await api.searchPosts(keyword, parseInt(opts.count));
      spinner.succeed(`"${keyword}" 검색 결과: ${posts.length}개`);

      if (posts.length === 0) {
        console.log(chalk.yellow("\n  검색 결과가 없습니다.\n"));
        return;
      }

      displayPostList(posts);
    } catch (err: any) {
      spinner.fail("검색 실패");
      console.error(chalk.red(err.response?.data?.error?.message || err.message));
      process.exit(1);
    }
  });

// ─── export ──────────────────────────────────────────────────
program
  .command("export")
  .description("JSON 리포트 파일로 내보내기")
  .option("-n, --count <number>", "분석할 게시글 수", "50")
  .option("-o, --output <path>", "출력 파일 경로")
  .action(async (opts) => {
    const token = getToken();
    const api = new ThreadsAPI(token);
    const spinner = ora("분석 리포트 생성 중...").start();

    try {
      const profile = await api.getProfile();
      const posts = await api.analyzePosts(parseInt(opts.count), profile.followers_count);
      const report = analyze(posts);

      const output = opts.output || `threads-report-${dayjs().format("YYYYMMDD-HHmmss")}.json`;
      const exportData = {
        generatedAt: new Date().toISOString(),
        profile: {
          username: profile.username,
          name: profile.name,
          followers: profile.followers_count,
        },
        report,
        posts: posts.map((p) => ({
          id: p.id,
          text: p.text,
          timestamp: p.timestamp,
          permalink: p.permalink,
          media_type: p.media_type,
          insights: p.insights,
          engagement_score: p.engagement_score,
          engagement_rate: p.engagement_rate,
        })),
      };

      fs.writeFileSync(output, JSON.stringify(exportData, null, 2), "utf-8");
      spinner.succeed(`리포트 저장: ${chalk.bold(path.resolve(output))}`);
    } catch (err: any) {
      spinner.fail("내보내기 실패");
      console.error(chalk.red(err.response?.data?.error?.message || err.message));
      process.exit(1);
    }
  });

// ─── profile ─────────────────────────────────────────────────
program
  .command("profile")
  .description("프로필 정보 조회")
  .action(async () => {
    const token = getToken();
    const api = new ThreadsAPI(token);
    const spinner = ora("프로필 조회 중...").start();

    try {
      const profile = await api.getProfile();
      spinner.succeed("프로필 조회 완료");

      console.log();
      console.log(chalk.bold.cyan("  👤 프로필 정보"));
      console.log(chalk.dim("  " + "─".repeat(30)));
      console.log(`  아이디       @${chalk.bold(profile.username)}`);
      if (profile.name) console.log(`  이름         ${profile.name}`);
      if (profile.followers_count !== undefined) {
        console.log(`  팔로워       ${chalk.bold(profile.followers_count.toLocaleString("ko-KR"))}명`);
      }
      if (profile.threads_biography) {
        console.log(`  소개         ${profile.threads_biography}`);
      }
      console.log();
    } catch (err: any) {
      spinner.fail("프로필 조회 실패");
      console.error(chalk.red(err.response?.data?.error?.message || err.message));
      process.exit(1);
    }
  });

program.parse();
