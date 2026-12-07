import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Circle,
  FolderGit2,
  GraduationCap,
  MessageSquareText,
  Plus,
  Route,
  Target,
  Upload,
  AlertTriangle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PageHeader } from '../components/ui/PageHeader';
import { Skeleton } from '../components/ui/Skeleton';
import { ErrorState } from '../components/ui/ErrorState';
import { EmptyState } from '../components/ui/EmptyState';
import { api, agentApi } from '../services/api';
import type { Profile, Roadmap, Project, RoadmapTask } from '../types';
import type { ProgressSummary } from '../services/progress';
import { useToast } from '../components/ui/Toast';

interface AcademicSummary {
  cgpa: number;
  coursesCount: number;
  overallAttendance: number;
  criticalAttendanceCount: number;
  upcomingEventsCount: number;
}

interface AcademicEvent {
  id: string;
  title: string;
  courseCode?: string;
  date: string;
}

interface Conversation {
  id: string;
  title: string;
  updatedAt: string;
}

function daysUntil(date: string): number | null {
  const target = new Date(date).getTime();
  if (Number.isNaN(target)) return null;
  return Math.ceil((target - Date.now()) / 86400000);
}

const ActivityTooltip: React.FC<any> = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-md border border-line bg-surface px-2.5 py-1.5 shadow-[var(--shadow-sm)]">
      <p className="text-[10px] text-ink-muted">{label}</p>
      <p className="mono text-[12px] font-semibold text-ink">
        {payload[0].value} {payload[0].value === 1 ? 'activity' : 'activities'}
      </p>
    </div>
  );
};

const StatCard: React.FC<{
  label: string;
  value: string;
  detail: string;
  icon: React.ReactNode;
  alert?: boolean;
}> = ({ label, value, detail, icon, alert }) => (
  <div className="rounded-lg border border-line bg-surface p-4">
    <div className="flex items-start justify-between gap-2">
      <span className="text-[11px] font-medium text-ink-muted">{label}</span>
      <span className={alert ? 'text-warning' : 'text-ink-muted'}>{icon}</span>
    </div>
    <p className={`mono mt-2 text-[22px] font-semibold leading-none ${alert ? 'text-warning' : 'text-ink'}`}>
      {value}
    </p>
    <p className="mt-1.5 text-[11px] text-ink-muted">{detail}</p>
  </div>
);

export const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const { error: toastError } = useToast();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [roadmap, setRoadmap] = useState<Roadmap | null>(null);
  const [summary, setSummary] = useState<ProgressSummary | null>(null);
  const [academics, setAcademics] = useState<AcademicSummary | null>(null);
  const [exams, setExams] = useState<AcademicEvent[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);

  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [togglingTask, setTogglingTask] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const nextErrors: Record<string, string> = {};

    const results = await Promise.allSettled([
      api.getProfile(),
      api.getRoadmap(),
      api.getProgressSummary(),
      api.getAcademicsSummary(),
      api.getAcademicExams(),
      api.getProjects(),
      agentApi.listConversations(),
    ]);

    const [profileResult, roadmapResult, summaryResult, academicsResult, examsResult, projectsResult, conversationsResult] =
      results;

    if (profileResult.status === 'fulfilled') setProfile(profileResult.value);
    else nextErrors.profile = profileResult.reason?.message || 'Profile unavailable.';

    if (roadmapResult.status === 'fulfilled') setRoadmap(roadmapResult.value);
    else nextErrors.roadmap = roadmapResult.reason?.message || 'Roadmap unavailable.';

    if (summaryResult.status === 'fulfilled') setSummary(summaryResult.value);
    else nextErrors.progress = summaryResult.reason?.message || 'Progress unavailable.';

    if (academicsResult.status === 'fulfilled') setAcademics(academicsResult.value);
    else nextErrors.academics = academicsResult.reason?.message || 'Academics unavailable.';

    if (examsResult.status === 'fulfilled') setExams(examsResult.value || []);
    else nextErrors.academics = examsResult.reason?.message || 'Exam schedule unavailable.';

    if (projectsResult.status === 'fulfilled') setProjects(projectsResult.value || []);
    else nextErrors.projects = projectsResult.reason?.message || 'Projects unavailable.';

    if (conversationsResult.status === 'fulfilled') {
      setConversations((conversationsResult.value || []).slice(0, 4));
    } else {
      nextErrors.assistant = conversationsResult.reason?.message || 'Assistant history unavailable.';
    }

    setErrors(nextErrors);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const activeModule = useMemo(
    () =>
      roadmap?.modules?.find((module) => module.percentage < 100) ||
      roadmap?.modules?.[0],
    [roadmap]
  );

  const activeTasks = useMemo(
    () => activeModule?.tasks || [],
    [activeModule]
  );

  const nextExam = useMemo(() => {
    const sorted = [...exams]
      .filter((exam) => exam.date)
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    return sorted.find((exam) => (daysUntil(exam.date) ?? -1) >= 0) || sorted[0];
  }, [exams]);

  const activity = useMemo(() => {
    const heatmap = summary?.heatmap || [];
    return heatmap.slice(-14).map((day) => ({
      label: new Date(`${day.date}T00:00:00`).toLocaleDateString(undefined, {
        day: 'numeric',
        month: 'short',
      }),
      count: day.count,
    }));
  }, [summary]);

  const activeProjects = projects.filter((project) => project.status === 'In Progress');

  const activeModuleNum = useMemo(() => {
    if (!activeModule) return null;
    if (typeof activeModule.number === 'number') return activeModule.number;
    const idx = roadmap?.modules?.findIndex((m) => m.id === activeModule.id) ?? -1;
    return idx >= 0 ? idx + 1 : 1;
  }, [activeModule, roadmap]);
  const courseCount = academics?.coursesCount ?? 0;
  const roadmapPercentage = roadmap?.overallPercentage ?? summary?.roadmapPercentage ?? 0;
  const completedTopics =
    roadmap?.modules?.reduce((total, module) => total + module.completedTasks, 0) ?? 0;
  const totalTopics =
    roadmap?.modules?.reduce((total, module) => total + module.totalTasks, 0) ?? 0;
  const attendance = academics?.overallAttendance ?? 0;

  const handleToggleTask = async (task: RoadmapTask) => {
    if (!roadmap) return;
    setTogglingTask(task.id);
    const completed = !task.completed;

    setRoadmap({
      ...roadmap,
      modules: roadmap.modules.map((module) =>
        module.id !== activeModule?.id
          ? module
          : {
              ...module,
              tasks: module.tasks.map((candidate) =>
                candidate.id === task.id ? { ...candidate, completed } : candidate
              ),
              completedTasks: Math.max(
                0,
                module.completedTasks + (completed ? 1 : -1)
              ),
            }
      ),
    });

    try {
      const result = await api.markTaskProgress({ taskId: task.id, completed });
      if (result?.roadmap) setRoadmap(result.roadmap);
      const refreshed = await api.getProgressSummary();
      setSummary(refreshed);
    } catch (err) {
      toastError(
        'Task not saved',
        err instanceof Error ? err.message : 'The server rejected the update.'
      );
      await load();
    } finally {
      setTogglingTask(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="space-y-2">
          <Skeleton className="h-7 w-64" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {[0, 1, 2, 3, 4].map((index) => (
            <Skeleton key={index} className="h-[104px]" />
          ))}
        </div>
        <div className="grid gap-5 lg:grid-cols-12">
          <Skeleton className="h-[420px] lg:col-span-8" />
          <div className="space-y-4 lg:col-span-4">
            <Skeleton className="h-40" />
            <Skeleton className="h-40" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={profile?.targetRole || profile?.goal || 'Workspace'}
        subtitle={`${new Date().toLocaleDateString(undefined, {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
        })} · ${profile?.name ? `${profile.name} — ` : ''}Your next milestone and everything due around it.`}
        actions={
          <>
            <button type="button" onClick={() => navigate('/roadmap?upload=1')} className="btn-secondary">
              <Upload className="h-3.5 w-3.5" strokeWidth={1.75} />
              Upload syllabus
            </button>
            <button type="button" onClick={() => navigate('/roadmap')} className="btn-primary">
              Continue roadmap
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          </>
        }
      />

      {errors.profile && (
        <ErrorState
          title="Profile unavailable"
          message={errors.profile}
          onRetry={load}
          compact
        />
      )}

      {/* Metrics */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard
          label="Roadmap"
          value={`${Math.round(roadmapPercentage)}%`}
          detail={`${completedTopics} of ${totalTopics} topics complete`}
          icon={<Route className="h-4 w-4" strokeWidth={1.75} />}
        />
        <StatCard
          label="Active milestone"
          value={activeModuleNum !== null ? String(activeModuleNum).padStart(2, '0') : '—'}
          detail={activeModule?.title || 'No roadmap selected'}
          icon={<Target className="h-4 w-4" strokeWidth={1.75} />}
        />
        <StatCard
          label="Study streak"
          value={`${summary?.streak ?? 0}d`}
          detail={`${summary?.studyHours ?? 0} hours logged`}
          icon={<CalendarDays className="h-4 w-4" strokeWidth={1.75} />}
        />
        <StatCard
          label="Attendance"
          value={`${attendance}%`}
          detail={
            academics?.criticalAttendanceCount
              ? `${academics.criticalAttendanceCount} ${
                  academics.criticalAttendanceCount === 1 ? 'course' : 'courses'
                } below minimum`
              : `${courseCount} ${courseCount === 1 ? 'course' : 'courses'} tracked`
          }
          icon={<GraduationCap className="h-4 w-4" strokeWidth={1.75} />}
          alert={Boolean(academics?.criticalAttendanceCount)}
        />
        <StatCard
          label="Projects"
          value={String(activeProjects.length)}
          detail={`${projects.length} total in portfolio`}
          icon={<FolderGit2 className="h-4 w-4" strokeWidth={1.75} />}
        />
      </section>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Main column */}
        <div className="space-y-5 lg:col-span-8">
          {/* Current milestone */}
          <section className="surface overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
              <div>
                <h2 className="text-[14px] font-semibold text-ink">Current milestone</h2>
                <p className="text-[11px] text-ink-muted">
                  {activeModule
                    ? `${activeModule.completedTasks} of ${activeModule.totalTasks} tasks complete`
                    : 'Select a roadmap to begin'}
                </p>
              </div>
              <Link
                to="/roadmap"
                className="inline-flex items-center gap-1 text-[12px] font-semibold text-accent hover:text-accent-hover"
              >
                Open roadmap
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
              </Link>
            </div>

            {errors.roadmap && (
              <div className="p-4">
                <ErrorState title="Roadmap unavailable" message={errors.roadmap} onRetry={load} compact />
              </div>
            )}

            {!errors.roadmap && !activeModule && (
              <div className="p-4">
                <EmptyState
                  title="No roadmap yet"
                  description="Upload a syllabus or pick a career track to generate your first paced roadmap."
                  action={
                    <Link to="/roadmap" className="btn-primary">
                      Create a roadmap
                    </Link>
                  }
                  figure="plot"
                />
              </div>
            )}

            {!errors.roadmap && activeModule && (
              <div className="grid gap-0 md:grid-cols-12">
                <div className="p-5 md:col-span-7">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-medium text-ink-muted">
                        Module {activeModule.number}
                      </p>
                      <h3 className="mt-0.5 text-[15px] font-semibold text-ink">
                        {activeModule.title}
                      </h3>
                    </div>
                    <span className="mono text-[12px] font-semibold text-accent">
                      {activeModule.percentage}%
                    </span>
                  </div>
                  <div className="progress-track mt-3">
                    <div
                      className="progress-fill"
                      style={{ width: `${activeModule.percentage}%` }}
                    />
                  </div>

                  <ul className="mt-4 divide-y divide-line">
                    {activeTasks.slice(0, 5).map((task) => (
                      <li key={task.id}>
                        <button
                          type="button"
                          onClick={() => handleToggleTask(task)}
                          disabled={togglingTask === task.id}
                          className="flex w-full items-center gap-2.5 py-2.5 text-left transition-opacity hover:opacity-80 disabled:opacity-50"
                        >
                          {task.completed ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-success" strokeWidth={1.75} />
                          ) : (
                            <Circle className="h-4 w-4 shrink-0 text-line-strong" strokeWidth={1.75} />
                          )}
                          <span
                            className={`min-w-0 flex-1 truncate text-[12px] ${
                              task.completed
                                ? 'text-ink-muted line-through'
                                : 'font-medium text-ink'
                            }`}
                          >
                            {task.title}
                          </span>
                          <span className="mono shrink-0 text-[10px] text-ink-muted">
                            {task.estimatedHours}h
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>

                  {activeTasks.length === 0 && (
                    <p className="mt-4 text-[12px] text-ink-muted">
                      All tasks in this module are complete. Move to the next milestone.
                    </p>
                  )}
                </div>

                <div className="border-t border-line p-5 md:col-span-5 md:border-l md:border-t-0">
                  <h3 className="text-[12px] font-semibold text-ink">Stage progress</h3>
                  <ol className="mt-3 space-y-2.5">
                    {(roadmap?.stages || []).slice(0, 6).map((stage) => {
                      const state =
                        stage.status === 'Completed'
                          ? 'done'
                          : stage.status === 'In Progress'
                            ? 'current'
                            : 'next';
                      return (
                        <li key={stage.id || stage.stageNumber} className="flex items-center gap-2.5">
                          <span
                            className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border text-[10px] font-semibold ${
                              state === 'done'
                                ? 'border-success/25 bg-success-soft text-success'
                                : state === 'current'
                                  ? 'border-accent bg-accent text-white'
                                  : 'border-line bg-surface text-ink-muted'
                            }`}
                          >
                            {state === 'done' ? (
                              <CheckCircle2 className="h-3 w-3" strokeWidth={2} />
                            ) : (
                              stage.stageNumber
                            )}
                          </span>
                          <span
                            className={`min-w-0 flex-1 truncate text-[12px] ${
                              state === 'current'
                                ? 'font-semibold text-ink'
                                : 'text-ink-soft'
                            }`}
                          >
                            {stage.title}
                          </span>
                          <span className="text-[10px] text-ink-muted">
                            {stage.status === 'In Progress' ? 'Now' : stage.status}
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              </div>
            )}
          </section>

          {/* Activity */}
          <section className="surface">
            <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
              <div>
                <h2 className="text-[14px] font-semibold text-ink">Study activity</h2>
                <p className="text-[11px] text-ink-muted">Logged activity over the last 14 days</p>
              </div>
              <Link to="/progress" className="text-[12px] font-semibold text-accent hover:text-accent-hover">
                Full report
              </Link>
            </div>
            <div className="px-3 pb-3 pt-4">
              {errors.progress ? (
                <ErrorState title="Progress unavailable" message={errors.progress} onRetry={load} compact />
              ) : activity.every((day) => day.count === 0) ? (
                <EmptyState
                  title="No activity logged yet"
                  description="Complete a roadmap task or start an assessment. Activity appears here the same day."
                  figure="plot"
                  compact
                />
              ) : (
                <div className="h-[150px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={activity} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
                      <CartesianGrid vertical={false} stroke="var(--border-subtle)" strokeDasharray="2 4" />
                      <XAxis
                        dataKey="label"
                        tickLine={false}
                        axisLine={false}
                        interval={2}
                        tick={{ fill: 'var(--text-muted)', fontSize: 10 }}
                      />
                      <YAxis hide allowDecimals={false} />
                      <Tooltip content={<ActivityTooltip />} cursor={{ fill: 'var(--bg-subtle)' }} />
                      <Bar
                        dataKey="count"
                        fill="var(--accent-primary)"
                        radius={[2, 2, 0, 0]}
                        maxBarSize={18}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Side column */}
        <div className="space-y-5 lg:col-span-4">
          {/* Academics */}
          <section className="surface">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <h2 className="text-[13px] font-semibold text-ink">Academics</h2>
              <Link to="/academics" className="text-[11px] font-medium text-accent hover:text-accent-hover">
                Open
              </Link>
            </div>
            <div className="p-4">
              {errors.academics ? (
                <ErrorState title="Academics unavailable" message={errors.academics} onRetry={load} compact />
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <p className="text-[10px] text-ink-muted">CGPA</p>
                      <p className="mono mt-0.5 text-[18px] font-semibold text-ink">
                        {academics?.cgpa?.toFixed(2) ?? '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-ink-muted">Attendance</p>
                      <p
                        className={`mono mt-0.5 text-[18px] font-semibold ${
                          academics?.criticalAttendanceCount ? 'text-warning' : 'text-ink'
                        }`}
                      >
                        {attendance}%
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 border-t border-line pt-3">
                    <p className="text-[10px] text-ink-muted">Next assessment</p>
                    {nextExam ? (
                      <div className="mt-1 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-[12px] font-medium text-ink">{nextExam.title}</p>
                          <p className="text-[11px] text-ink-muted">
                            {new Date(nextExam.date).toLocaleDateString(undefined, {
                              day: 'numeric',
                              month: 'short',
                            })}
                            {nextExam.courseCode ? ` · ${nextExam.courseCode}` : ''}
                          </p>
                        </div>
                        <span className="badge">
                          {daysUntil(nextExam.date) ?? 0}d
                        </span>
                      </div>
                    ) : (
                      <p className="mt-1 text-[12px] text-ink-soft">No assessments scheduled.</p>
                    )}
                  </div>

                  {Boolean(academics?.criticalAttendanceCount) && (
                    <div className="mt-3 flex items-start gap-2 rounded border border-warning/20 bg-warning-soft px-2.5 py-2">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" strokeWidth={1.75} />
                      <p className="text-[11px] leading-snug text-warning">
                        {academics?.criticalAttendanceCount} course
                        {academics?.criticalAttendanceCount === 1 ? '' : 's'} below the attendance minimum.
                      </p>
                    </div>
                  )}
                </>
              )}
            </div>
          </section>

          {/* Projects */}
          <section className="surface">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <h2 className="text-[13px] font-semibold text-ink">Active projects</h2>
              <Link to="/projects" className="text-[11px] font-medium text-accent hover:text-accent-hover">
                All projects
              </Link>
            </div>
            <div className="p-2">
              {errors.projects ? (
                <div className="p-2">
                  <ErrorState title="Projects unavailable" message={errors.projects} onRetry={load} compact />
                </div>
              ) : activeProjects.length === 0 ? (
                <div className="px-2 py-3">
                  <p className="text-[12px] text-ink-soft">No project in progress.</p>
                  <Link to="/projects" className="mt-2 inline-flex items-center gap-1 text-[12px] font-semibold text-accent">
                    <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
                    Start a project
                  </Link>
                </div>
              ) : (
                activeProjects.slice(0, 3).map((project) => (
                  <Link
                    key={project.id}
                    to="/projects"
                    className="block rounded-md px-2 py-2 transition-colors hover:bg-well"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-[12px] font-medium text-ink">{project.title}</p>
                      <span className="mono text-[10px] text-ink-muted">{project.progress}%</span>
                    </div>
                    <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-inset">
                      <div className="h-full rounded-full bg-accent" style={{ width: `${project.progress}%` }} />
                    </div>
                  </Link>
                ))
              )}
            </div>
          </section>

          {/* Assistant */}
          <section className="surface">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <h2 className="text-[13px] font-semibold text-ink">Assistant threads</h2>
              <Link to="/assistant" className="text-[11px] font-medium text-accent hover:text-accent-hover">
                New
              </Link>
            </div>
            <div className="p-2">
              {errors.assistant ? (
                <div className="p-2">
                  <ErrorState title="Assistant unavailable" message={errors.assistant} onRetry={load} compact />
                </div>
              ) : conversations.length === 0 ? (
                <div className="px-2 py-3">
                  <p className="text-[12px] text-ink-soft">No conversations yet.</p>
                  <Link
                    to="/assistant"
                    className="mt-2 inline-flex items-center gap-1 text-[12px] font-semibold text-accent"
                  >
                    <MessageSquareText className="h-3.5 w-3.5" strokeWidth={1.75} />
                    Ask about your next step
                  </Link>
                </div>
              ) : (
                conversations.map((conversation) => (
                  <Link
                    key={conversation.id}
                    to={`/assistant?conversation=${conversation.id}`}
                    className="flex items-start gap-2 rounded-md px-2 py-2 transition-colors hover:bg-well"
                  >
                    <MessageSquareText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-muted" strokeWidth={1.75} />
                    <span className="min-w-0">
                      <span className="block truncate text-[12px] font-medium text-ink">
                        {conversation.title || 'Untitled conversation'}
                      </span>
                      <span className="block text-[10px] text-ink-muted">
                        {new Date(conversation.updatedAt).toLocaleDateString(undefined, {
                          day: 'numeric',
                          month: 'short',
                        })}
                      </span>
                    </span>
                  </Link>
                ))
              )}
            </div>
          </section>
        </div>
      </div>

      {/* Quiet footer with library shortcuts */}
      <section className="flex flex-col justify-between gap-3 rounded-lg border border-line bg-surface px-4 py-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2 text-[11px] text-ink-muted">
          <BookOpen className="h-3.5 w-3.5" strokeWidth={1.75} />
          Curated resources and creators are linked from every roadmap milestone.
        </div>
        <div className="flex items-center gap-3 text-[11px] font-medium">
          <Link to="/resources" className="text-accent hover:text-accent-hover">
            Resources
          </Link>
          <Link to="/creators" className="text-accent hover:text-accent-hover">
            Creators
          </Link>
          <Link to="/community" className="text-accent hover:text-accent-hover">
            Community
          </Link>
        </div>
      </section>
    </div>
  );
};
