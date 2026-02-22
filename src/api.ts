/**
 * Threads API 클라이언트
 * Meta Threads API (v1.0) 사용
 * https://developers.facebook.com/docs/threads
 */

import axios, { type AxiosInstance } from "axios";

const BASE_URL = "https://graph.threads.net/v1.0";

export interface ThreadsPost {
  id: string;
  text?: string;
  timestamp: string;
  media_type?: "TEXT_POST" | "IMAGE" | "VIDEO" | "CAROUSEL_ALBUM" | "REPOST_FACADE";
  media_url?: string;
  permalink?: string;
  username?: string;
  is_quote_post?: boolean;
  has_replies?: boolean;
  is_reply?: boolean;
  root_post?: { id: string };
  replied_to?: { id: string };
  children?: { data: { id: string }[] };
}

export interface ThreadsInsights {
  id: string;
  views?: number;
  likes?: number;
  replies?: number;
  reposts?: number;
  quotes?: number;
  shares?: number;
}

export interface ThreadsProfile {
  id: string;
  username: string;
  name?: string;
  threads_profile_picture_url?: string;
  threads_biography?: string;
  followers_count?: number;
}

export interface AnalyzedPost extends ThreadsPost {
  insights: ThreadsInsights;
  engagement_score: number;
  engagement_rate?: number;
}

export class ThreadsAPI {
  private client: AxiosInstance;
  private userId: string | null = null;

  constructor(private accessToken: string) {
    this.client = axios.create({
      baseURL: BASE_URL,
      params: { access_token: accessToken },
    });
  }

  /** 현재 사용자 프로필 조회 */
  async getProfile(): Promise<ThreadsProfile> {
    const { data } = await this.client.get("/me", {
      params: {
        fields: "id,username,name,threads_profile_picture_url,threads_biography,followers_count",
      },
    });
    this.userId = data.id;
    return data;
  }

  /** 사용자 ID 가져오기 */
  async getUserId(): Promise<string> {
    if (this.userId) return this.userId;
    const profile = await this.getProfile();
    return profile.id;
  }

  /** 내 게시글 목록 조회 */
  async getMyPosts(limit = 50): Promise<ThreadsPost[]> {
    const userId = await this.getUserId();
    const posts: ThreadsPost[] = [];
    let url = `/${userId}/threads`;
    const fields = "id,text,timestamp,media_type,permalink,is_quote_post,username";

    while (posts.length < limit) {
      const { data } = await this.client.get(url, {
        params: { fields, limit: Math.min(limit - posts.length, 25) },
      });

      if (!data.data || data.data.length === 0) break;
      posts.push(...data.data);

      if (!data.paging?.cursors?.after) break;
      url = `/${userId}/threads`;
      this.client.defaults.params.after = data.paging.cursors.after;
    }

    // cleanup
    delete this.client.defaults.params.after;
    return posts.slice(0, limit);
  }

  /** 특정 게시글 인사이트 조회 */
  async getPostInsights(postId: string): Promise<ThreadsInsights> {
    try {
      const { data } = await this.client.get(`/${postId}/insights`, {
        params: {
          metric: "views,likes,replies,reposts,quotes,shares",
        },
      });

      const insights: ThreadsInsights = { id: postId };

      if (data.data) {
        for (const metric of data.data) {
          const name = metric.name as keyof ThreadsInsights;
          if (name !== "id") {
            (insights as any)[name] = metric.values?.[0]?.value ?? 0;
          }
        }
      }

      return insights;
    } catch {
      return { id: postId, views: 0, likes: 0, replies: 0, reposts: 0, quotes: 0, shares: 0 };
    }
  }

  /** 게시글 + 인사이트 결합 분석 */
  async analyzePosts(limit = 50, followersCount?: number): Promise<AnalyzedPost[]> {
    const posts = await this.getMyPosts(limit);
    const analyzed: AnalyzedPost[] = [];

    for (const post of posts) {
      const insights = await this.getPostInsights(post.id);

      const likes = insights.likes ?? 0;
      const replies = insights.replies ?? 0;
      const reposts = insights.reposts ?? 0;
      const quotes = insights.quotes ?? 0;
      const shares = insights.shares ?? 0;
      const views = insights.views ?? 0;

      // 엔게이지먼트 스코어: 가중 합산
      const engagement_score =
        likes * 1 +
        replies * 3 +
        reposts * 5 +
        quotes * 5 +
        shares * 4;

      // 엔게이지먼트 레이트 (팔로워 대비)
      const engagement_rate = followersCount && followersCount > 0
        ? ((likes + replies + reposts + quotes + shares) / followersCount) * 100
        : views > 0
          ? ((likes + replies + reposts + quotes + shares) / views) * 100
          : undefined;

      analyzed.push({
        ...post,
        insights,
        engagement_score,
        engagement_rate,
      });
    }

    // 엔게이지먼트 스코어 기준 내림차순 정렬
    analyzed.sort((a, b) => b.engagement_score - a.engagement_score);
    return analyzed;
  }

  /** 키워드/해시태그 검색 (텍스트 필터링) */
  async searchPosts(keyword: string, limit = 50): Promise<AnalyzedPost[]> {
    const allPosts = await this.analyzePosts(limit);
    const lower = keyword.toLowerCase();
    return allPosts.filter((p) => p.text?.toLowerCase().includes(lower));
  }
}
