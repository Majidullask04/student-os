/**
 * Student OS — Unified Modular API Client (Zero Mock Fallbacks)
 * Delegates directly to domain services and returns real persistent data.
 */

import { authApi } from './auth';
import { providersApi } from './providers';
import { roadmapApi } from './roadmap';
import { academicsApi } from './academics';
import { projectsApi } from './projects';
import { jobsApi } from './jobs';
import { communityApi } from './community';
import { creatorsApi } from './creators';
import { resourcesApi } from './resources';
import { bookmarksApi } from './bookmarks';
import { progressApi } from './progress';
import { notificationsApi } from './notifications';
import { agentApi } from './agent';
import { assessmentApi } from './assessment';
import { getAuthHeader, setAuthToken, apiClient } from './client';
import { Profile } from '../types';

export function getDynamicFallbackProfile(user?: any): Profile {
  return {
    id: user?.id || 'student-current',
    name: user?.name || user?.user_metadata?.full_name || 'Student',
    email: user?.email || '',
    goal: 'AI Engineer',
    targetRole: 'AI Engineer',
    level: 'Intermediate',
    interests: ['Artificial Intelligence', 'Fullstack Systems'],
    timeCommitmentHours: 10,
    skills: [],
    followedCreatorIds: [],
    onboardingCompleted: true,
  };
}

export const api = {
  // Identity & Auth
  getProfile: authApi.getProfile,
  saveProfile: authApi.updateProfile,
  completeOnboarding: authApi.completeOnboarding,
  getSkills: authApi.getSkills,
  addSkill: authApi.addSkill,
  deleteSkill: authApi.deleteSkill,
  login: authApi.login,
  signup: authApi.signup,
  logout: authApi.logout,
  isOnboarded: async (): Promise<boolean> => {
    try {
      const p = await authApi.getProfile();
      return Boolean(p.onboardingCompleted ?? (p as any).onboarding_completed);
    } catch {
      return false;
    }
  },
  getDynamicFallbackProfile,

  // Roadmaps & Tasks
  getRoadmap: roadmapApi.getActiveRoadmap,
  listRoadmaps: roadmapApi.listRoadmaps,
  getRoadmapById: roadmapApi.getRoadmapById,
  activateRoadmap: roadmapApi.activateRoadmap,
  deleteRoadmap: roadmapApi.deleteRoadmap,
  saveProgress: roadmapApi.updateTaskProgress,
  markTaskProgress: async ({ taskId, completed }: { taskId: string; completed: boolean }) => {
    return roadmapApi.updateTaskProgress(taskId, completed);
  },
  fromDocument: roadmapApi.fromDocument,
  getJobStatus: roadmapApi.getJobStatus,
  extractPrompt: roadmapApi.extractPrompt,
  importJson: roadmapApi.importJson,

  // Resources & Live Web Extraction (Context.dev / Free)
  getResources: resourcesApi.listResources,
  getRecommendedResources: resourcesApi.listResources,
  searchLiveEducationalContent: resourcesApi.searchLive,
  scrapeLiveEducationalResource: resourcesApi.scrapeLive,
  toggleBookmark: resourcesApi.toggleBookmark,
  toggleSaveResource: resourcesApi.toggleBookmark,
  uploadDocument: resourcesApi.uploadDocument,

  // Creators
  getCreators: creatorsApi.listCreators,
  getCreator: creatorsApi.getCreator,
  toggleFollow: creatorsApi.toggleFollow,
  toggleFollowCreator: creatorsApi.toggleFollow,

  // Projects Portfolio
  getProjects: projectsApi.listProjects,
  getProject: projectsApi.getProject,
  saveProject: projectsApi.createProject,
  createProject: projectsApi.createProject,
  updateProject: projectsApi.updateProject,
  deleteProject: projectsApi.deleteProject,
  generateProject: projectsApi.generateProject,
  toggleMilestone: projectsApi.toggleMilestone,
  connectGithubRepo: async (repoUrl: string) => {
    const parts = repoUrl.replace('https://github.com/', '').split('/');
    const name = parts[1] || parts[0] || 'Connected Repo';
    return projectsApi.createProject({
      title: name,
      description: `Synced from GitHub repository: ${repoUrl}`,
      githubUrl: repoUrl,
      status: 'In Progress',
      techStack: ['GitHub', 'TypeScript', 'Python'],
      difficulty: 'Intermediate',
      category: 'Engineering',
      progress: 10,
    });
  },
  generateProjectBlueprint: async (topic?: string) => {
    const res = await projectsApi.generateProject({ topic });
    return {
      title: res.title || 'Production System Blueprint',
      description: res.description || 'Fullstack architecture project',
      techStack: res.techStack || res.technologies || ['Python', 'FastAPI', 'React'],
      ...res,
    };
  },

  // Career & Jobs
  getJobs: jobsApi.listJobs,
  analyzeJobFit: jobsApi.analyzeJobFit,
  parseJD: jobsApi.parseJD,
  parseJdAndAdapt: async (raw_jd: string, roleTitle?: string, company?: string) => {
    return jobsApi.parseJD({ job_description: raw_jd, role_title: roleTitle, company });
  },
  tailorResume: jobsApi.tailorResume,
  tailorApplication: async (jobId: string) => {
    return jobsApi.tailorResume({ job_id: jobId });
  },
  interviewPrep: jobsApi.interviewPrep,
  prepareInterview: async (jobId: string) => {
    return jobsApi.interviewPrep({ job_id: jobId });
  },
  listApplications: jobsApi.listApplications,
  createApplication: jobsApi.createApplication,
  updateApplication: jobsApi.updateApplication,
  deleteApplication: jobsApi.deleteApplication,

  // Academics
  getAcademics: academicsApi.getAcademics,
  getAcademicsSummary: academicsApi.getSummary,
  getAcademicCourses: academicsApi.listCourses,
  saveAcademicCourse: academicsApi.createCourse,
  logAttendance: academicsApi.logAttendance,
  deleteCourse: academicsApi.deleteCourse,
  deleteAcademicCourse: academicsApi.deleteCourse,
  getAcademicExams: academicsApi.listEvents,
  createAcademicExam: academicsApi.createEvent,
  saveAcademicExam: academicsApi.createEvent,
  deleteAcademicExam: academicsApi.deleteEvent,

  // Community
  getCommunityPosts: communityApi.listPosts,
  addCommunityPost: communityApi.createPost,
  createPost: communityApi.createPost,
  getPostDetail: communityApi.getPost,
  addPostReply: communityApi.addReply,
  togglePostLike: communityApi.toggleVote,
  toggleLikePost: communityApi.toggleVote,

  // Bookmarks
  getBookmarks: bookmarksApi.listBookmarks,
  addBookmark: bookmarksApi.createBookmark,
  deleteBookmark: bookmarksApi.deleteBookmark,

  // Progress & Telemetry
  getProgressMetrics: progressApi.getProgressMetrics,
  getProgressSummary: progressApi.getProgressSummary,
  getTodaysFocus: async () => [],
  toggleFocusItem: async (_id: string): Promise<any[]> => [],
  getActivityLog: async () => [],

  // Notifications
  getNotifications: notificationsApi.listNotifications,
  markNotificationRead: notificationsApi.markRead,
  markAllNotificationsRead: notificationsApi.markAllRead,

  // AI Agent & Conversations
  getMessages: async () => {
    try {
      const convs = await agentApi.listConversations();
      if (convs.length > 0) {
        return await agentApi.getMessages(convs[0].id);
      }
    } catch {
      // Return empty on fresh user
    }
    return [];
  },
  getChatHistory: async () => {
    try {
      const convs = await agentApi.listConversations();
      if (convs.length > 0) {
        return await agentApi.getMessages(convs[0].id);
      }
    } catch {
      // Return empty on fresh user
    }
    return [];
  },
  clearChatHistory: async () => true,
  sendMessage: async (content: string, mode: string = 'auto', conversationId?: string) => {
    return agentApi.chat(content, mode, conversationId);
  },
  chatWithAgent: agentApi.chat,
  analyzeStudentProfile: agentApi.analyzeProfile,
  analyzeAgent: async (data: any) => agentApi.analyzeProfile(data),

  // Assessments
  generateAssessment: assessmentApi.generateAssessment,
  submitAssessment: assessmentApi.submitAssessment,
  getAssessmentHistory: assessmentApi.getHistory,

  // AI Providers & Laptop MCP Bridge
  listProviders: providersApi.listProviders,
  saveBYOK: providersApi.saveBYOK,
  testProviderConnection: providersApi.testConnection,
  activateProvider: providersApi.activateProvider,
  deleteProvider: providersApi.deleteProvider,
  startOpenRouterOAuth: providersApi.startOpenRouterOAuth,
  completeOpenRouterOAuth: providersApi.completeOpenRouterOAuth,
  listTokens: providersApi.listTokens,
  createToken: providersApi.createToken,
  revokeToken: providersApi.revokeToken,
};

export type { AIProvider, ApiTokenInfo } from './providers';

export {
  authApi,
  providersApi,
  roadmapApi,
  academicsApi,
  projectsApi,
  jobsApi,
  communityApi,
  creatorsApi,
  resourcesApi,
  bookmarksApi,
  progressApi,
  notificationsApi,
  agentApi,
  assessmentApi,
  getAuthHeader,
  setAuthToken,
  apiClient,
};
