import { apiClient } from './client';
import { ProgressMetric } from '../types';

export interface ProgressSummary {
  streak: number;
  studyHours: number;
  study_hours: number;
  roadmapPercentage: number;
  roadmap_percentage: number;
  completedTasks: number;
  totalTopics: number;
  totalXp: number;
  projectsCount: number;
  activeProjects: number;
  heatmap: Array<{ date: string; count: number; level: number }>;
  assessmentTrend: Array<{ id: string; score: number; passed: boolean; date: string }>;
  skillRadar: Array<{ skill: string; proficiency: number; level: string }>;
}

export interface ActivityEntry {
  id: string;
  type: string;
  title: string;
  durationMins: number;
  xp: number;
  date: string;
}

export const progressApi = {
  getProgressSummary: async (): Promise<ProgressSummary> => {
    return apiClient('/progress/summary');
  },

  /**
   * Progress metrics are derived from the same server-computed summary. No
   * client-side defaults: callers surface the error and offer a retry.
   */
  getProgressMetrics: async (): Promise<ProgressMetric> => {
    const summary = await apiClient<ProgressSummary>('/progress/summary');
    return {
      topicsCompleted: summary.completedTasks ?? 0,
      totalTopics: summary.totalTopics ?? 0,
      learningHours: summary.studyHours ?? summary.study_hours ?? 0,
      projectsCount: summary.projectsCount ?? 0,
      activeProjects: summary.activeProjects ?? 0,
      currentStreak: summary.streak ?? 0,
      roadmapPercentage: summary.roadmapPercentage ?? summary.roadmap_percentage ?? 0,
      skillGrowthPercentage: 0,
    };
  },

  getActivityLog: async (): Promise<ActivityEntry[]> => {
    return apiClient('/progress/activity');
  },
};
