import { apiClient } from './client';

export type ProblemStatus = 'todo' | 'attempted' | 'solved';

export interface SheetStats {
  totalProblems: number;
  solvedCount: number;
  attemptedCount: number;
  percent: number;
}

export interface SheetSummary extends SheetStats {
  sheetId: string;
  title: string;
  description: string;
  totalSprints?: number | null;
  totalTopics?: number | null;
}

export interface SheetProblemProgress {
  status: ProblemStatus;
  notes: string;
  completedAt: string | null;
}

export interface SheetProblem {
  id: string;
  number: number;
  topic: string;
  title: string;
  difficulty: string;
  sprint?: number;
  sprint_title?: string;
  statement?: string;
  example_input?: string;
  example_output?: string;
  hint?: string;
  concepts?: string[];
  estimated_minutes?: number;
  platform?: string;
  url?: string;
}

export interface SheetTopicMeta {
  topic?: string;
  name?: string;
  problem_count?: number;
  count?: number;
  reading_guides?: Array<{ title: string; url: string }>;
}

export interface SheetDetail {
  sheet_id: string;
  title: string;
  description?: string;
  source_note?: string;
  total_problems: number;
  total_sprints?: number;
  total_topics?: number;
  sprints?: Array<{
    sprint: number;
    title: string;
    problem_count: number;
    topics: Array<{ name: string; count: number }>;
  }>;
  topics?: SheetTopicMeta[];
  problems: SheetProblem[];
  video_courses?: Array<{
    title: string;
    creator: string;
    platform: string;
    url: string;
  }>;
  explore_url?: string;
  progress: Record<string, SheetProblemProgress>;
  stats: SheetStats;
}

export const sheetsApi = {
  listSheets: async (): Promise<SheetSummary[]> => {
    return apiClient('/sheets');
  },

  getSheet: async (sheetId: string): Promise<SheetDetail> => {
    return apiClient(`/sheets/${encodeURIComponent(sheetId)}`);
  },

  updateProblemProgress: async (
    sheetId: string,
    problemId: string,
    payload: { status: ProblemStatus; notes?: string }
  ): Promise<{
    problemId: string;
    status: ProblemStatus;
    notes: string;
    completedAt: string | null;
    stats: SheetStats;
  }> => {
    return apiClient(
      `/sheets/${encodeURIComponent(sheetId)}/problems/${encodeURIComponent(problemId)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    );
  },
};
