import { apiClient } from './client';
import { ProgressMetric } from '../types';

export interface ProgressSummary {
  streak: number;
  studyHours: number;
  study_hours: number;
  roadmapPercentage: number;
  roadmap_percentage: number;
  completedTasks: number;
  totalXp: number;
  heatmap: Array<{ date: string; count: number; level: number }>;
  assessmentTrend: Array<{ id: string; score: number; passed: boolean; date: string }>;
  skillRadar: Array<{ skill: string; proficiency: number; level: string }>;
}

export const progressApi = {
  getProgressSummary: async (): Promise<ProgressSummary> => {
    return apiClient('/progress/summary');
  },

  getProgressMetrics: async (): Promise<ProgressMetric> => {
    try {
      const sum = await apiClient('/progress/summary');
      return {
        topicsCompleted: sum.completedTasks || 0,
        totalTopics: sum.totalTopics || 20,
        learningHours: sum.studyHours || sum.study_hours || 0,
        projectsCount: sum.projectsCount || 0,
        activeProjects: sum.activeProjects || 0,
        currentStreak: sum.streak || 0,
        roadmapPercentage: sum.roadmapPercentage || sum.roadmap_percentage || 0,
        skillGrowthPercentage: sum.skillGrowthPercentage || 15,
      };
    } catch {
      return {
        topicsCompleted: 0,
        totalTopics: 10,
        learningHours: 0,
        projectsCount: 0,
        activeProjects: 0,
        currentStreak: 0,
        roadmapPercentage: 0,
        skillGrowthPercentage: 0,
      };
    }
  },
};
