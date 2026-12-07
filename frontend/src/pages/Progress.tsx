import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Clock,
  Flame,
  FolderGit2,
  TrendingUp,
  Zap,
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
import { api } from '../services/api';
import type { ActivityLogEntry } from '../types';
import type { ProgressSummary } from '../services/progress';
import { PageHeader } from '../components/ui/PageHeader';
import { Skeleton } from '../components/ui/Skeleton';
import { ErrorState } from '../components/ui/ErrorState';
import { EmptyState } from '../components/ui/EmptyState';

const HEATMAP_LEVELS = [
  'bg-inset',
  'bg-accent/20',
  'bg-accent/40',
  'bg-accent/60',
  'bg-accent',
];

function clampPercent(value: unknown): number {
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric)) return 0;
  return Math.min(100, Math.max(0, Math.round(numeric)));
}

function clampLevel(value: unknown): number {
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric)) return 0;
  return Math.min(4, Math.max(0, Math.round(numeric)));
}

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

function formatDuration(minutes: unknown): string {
  const numeric = typeof minutes === 'number' ? minutes : Number(minutes);
  if (!Number.isFinite(numeric) || numeric <= 0) return '—';
  const rounded = Math.round(numeric);
  if (rounded < 60) return `${rounded}m`;
  const hours = Math.floor(rounded / 60);
  const rest = rounded % 60;
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
}

function formatDate(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

function formatFullDate(value: string): string {
  const parsed = new Date(`${value}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function activityTypeLabel(type: string): string {
  const cleaned = (type || 'activity').replace(/[_-]+/g, ' ').trim();
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

const ActivityTooltip: React.FC<any> = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  const datum = payload[0]?.payload;
  return (
    <div className="rounded-md border border-line bg-surface px-2.5 py-1.5 shadow-[var(--shadow-sm)]">
      <p className="text-[10px] text-ink-muted">{datum?.fullDate}</p>
      <p className="mono text-[12px] font-semibold text-ink">
        {datum?.hours ?? 0} {datum?.hours === 1 ? 'hour' : 'hours'} logged
      </p>
    </div>
  );
};

const StatCard: React.FC<{
  label: string;
  value: string;
  detail: string;
  icon: React.ReactNode;
}> = ({ label, value, detail, icon }) => (
  <div className="rounded-lg border border-line bg-surface p-4">
    <div className="flex items-start justify-between gap-2">
      <span className="text-[11px] font-medium text-ink-muted">{label}</span>
      <span className="text-ink-muted">{icon}</span>
    </div>
    <p className="mono mt-2 text-[20px] font-semibold leading-none text-ink">{value}</p>
    <p className="mt-1.5 text-[11px] leading-snug text-ink-muted">{detail}</p>
  </div>
);

export const Progress: React.FC = () => {
  const [summary, setSummary] = useState<ProgressSummary | null>(null);
  const [activity, setActivity] = useState<ActivityLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [activityError, setActivityError] = useState<string | null>(null);
  const [showAllActivity, setShowAllActivity] = useState(false);

  const loadActivity = useCallback(async () => {
    setActivityError(null);
    try {
      const rows = await api.getActivityLog();
      setActivity(Array.isArray(rows) ? rows : []);
    } catch (err) {
      setActivity([]);
      setActivityError(errorMessage(err, 'Activity log unavailable.'));
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setSummaryError(null);
    setActivityError(null);

    const results = await Promise.allSettled([
      api.getProgressSummary(),
      api.getActivityLog(),
    ]);
    const [summaryResult, activityResult] = results;

    if (summaryResult.status === 'fulfilled') {
      setSummary(summaryResult.value);
    } else {
      setSummary(null);
      setSummaryError(errorMessage(summaryResult.reason, 'Progress summary unavailable.'));
    }

    if (activityResult.status === 'fulfilled') {
      setActivity(Array.isArray(activityResult.value) ? activityResult.value : []);
    } else {
      setActivity([]);
      setActivityError(errorMessage(activityResult.reason, 'Activity log unavailable.'));
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const weeklyActivity = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const days = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(today);
      date.setDate(today.getDate() - (6 - index));
      return date;
    });
    const minutes = days.map(() => 0);

    activity.forEach((entry) => {
      const parsed = new Date(entry.date);
      if (Number.isNaN(parsed.getTime())) return;
      const day = new Date(parsed);
      day.setHours(0, 0, 0, 0);
      const index = days.findIndex((candidate) => candidate.getTime() === day.getTime());
      if (index < 0) return;
      const duration = Number(entry.durationMins);
      minutes[index] += Number.isFinite(duration) && duration > 0 ? duration : 0;
    });

    return days.map((date, index) => ({
      day: date.toLocaleDateString(undefined, { weekday: 'short' }),
      fullDate: date.toLocaleDateString(undefined, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
      }),
      minutes: minutes[index],
      hours: Math.round((minutes[index] / 60) * 10) / 10,
    }));
  }, [activity]);

  const weekMinutes = weeklyActivity.reduce((total, day) => total + day.minutes, 0);
  const weekAverage = Math.round((weekMinutes / 60 / 7) * 10) / 10;

  const heatmap = summary?.heatmap ?? [];
  const activeDays = heatmap.filter((day) => day.count > 0).length;
  const skills = summary?.skillRadar ?? [];
  const assessments = useMemo(
    () => [...(summary?.assessmentTrend ?? [])].reverse(),
    [summary]
  );
  const visibleActivity = showAllActivity ? activity : activity.slice(0, 10);

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="space-y-2">
          <Skeleton className="h-7 w-40" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[0, 1, 2, 3, 4, 5].map((index) => (
            <Skeleton key={index} className="h-[104px]" />
          ))}
        </div>
        <div className="grid gap-5 lg:grid-cols-12">
          <Skeleton className="h-[320px] lg:col-span-7" />
          <Skeleton className="h-[320px] lg:col-span-5" />
        </div>
        <div className="grid gap-5 lg:grid-cols-12">
          <Skeleton className="h-[280px] lg:col-span-7" />
          <Skeleton className="h-[280px] lg:col-span-5" />
        </div>
        <Skeleton className="h-[360px]" />
      </div>
    );
  }

  if (summaryError || !summary) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Progress"
          subtitle="Server-computed study telemetry from your roadmap, assessments and logged activity."
        />
        <ErrorState
          title="Progress unavailable"
          message={summaryError || 'The server did not return progress data.'}
          onRetry={load}
        />
      </div>
    );
  }

  const completedTasks = summary.completedTasks ?? 0;
  const totalTopics = summary.totalTopics ?? 0;
  const studyHours = summary.studyHours ?? summary.study_hours ?? 0;
  const roadmapPercentage = Math.round(
    summary.roadmapPercentage ?? summary.roadmap_percentage ?? 0
  );
  const streak = summary.streak ?? 0;
  const projectsCount = summary.projectsCount ?? 0;
  const activeProjects = summary.activeProjects ?? 0;
  const totalXp = summary.totalXp ?? 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Progress"
        subtitle="Server-computed study telemetry from your roadmap, assessments and logged activity."
        badge={`${roadmapPercentage}% roadmap · ${streak}d streak`}
      />

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <StatCard
          label="Topics done"
          value={`${completedTasks}/${totalTopics}`}
          detail="Roadmap tasks checked off"
          icon={<CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />}
        />
        <StatCard
          label="Study hours"
          value={`${studyHours}h`}
          detail="From logged activity"
          icon={<Clock className="h-4 w-4" strokeWidth={1.75} />}
        />
        <StatCard
          label="Current streak"
          value={`${streak}d`}
          detail={streak > 0 ? 'Consecutive active days' : 'No activity logged yet'}
          icon={<Flame className="h-4 w-4" strokeWidth={1.75} />}
        />
        <StatCard
          label="Roadmap"
          value={`${roadmapPercentage}%`}
          detail="Active roadmap completion"
          icon={<TrendingUp className="h-4 w-4" strokeWidth={1.75} />}
        />
        <StatCard
          label="Projects"
          value={String(projectsCount)}
          detail={`${activeProjects} in progress`}
          icon={<FolderGit2 className="h-4 w-4" strokeWidth={1.75} />}
        />
        <StatCard
          label="Total XP"
          value={String(totalXp)}
          detail="Earned from logged activity"
          icon={<Zap className="h-4 w-4" strokeWidth={1.75} />}
        />
      </section>

      <div className="grid gap-5 lg:grid-cols-12">
        <section className="surface overflow-hidden lg:col-span-7">
          <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-3.5">
            <div>
              <h2 className="text-[14px] font-semibold text-ink">Study activity</h2>
              <p className="text-[11px] text-ink-muted">Hours logged over the last 7 days</p>
            </div>
            <span className="mono shrink-0 text-[11px] text-ink-muted">
              {weekAverage} h/day avg
            </span>
          </div>
          <div className="p-4">
            {weekMinutes === 0 ? (
              <EmptyState
                title="No activity in the last 7 days"
                description="Complete a roadmap task or an assessment. Logged time appears here the same day."
                figure="plot"
                compact
              />
            ) : (
              <div
                className="h-[220px] w-full"
                role="img"
                aria-label="Bar chart of study hours for each of the last seven days"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={weeklyActivity}
                    margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                  >
                    <CartesianGrid
                      vertical={false}
                      stroke="var(--border-subtle)"
                      strokeDasharray="2 4"
                    />
                    <XAxis
                      dataKey="day"
                      tickLine={false}
                      axisLine={false}
                      tick={{ fill: 'var(--text-muted)', fontSize: 10 }}
                    />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      tick={{ fill: 'var(--text-muted)', fontSize: 10 }}
                      unit="h"
                      width={38}
                      allowDecimals={false}
                    />
                    <Tooltip
                      content={<ActivityTooltip />}
                      cursor={{ fill: 'var(--bg-subtle)' }}
                    />
                    <Bar
                      dataKey="hours"
                      name="Hours studied"
                      fill="var(--accent-primary)"
                      radius={[2, 2, 0, 0]}
                      maxBarSize={28}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </section>

        <section className="surface overflow-hidden lg:col-span-5">
          <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-3.5">
            <div>
              <h2 className="text-[14px] font-semibold text-ink">Study heatmap</h2>
              <p className="text-[11px] text-ink-muted">
                {activeDays} active {activeDays === 1 ? 'day' : 'days'} · last{' '}
                {heatmap.length} days
              </p>
            </div>
            <span className="badge shrink-0">
              <span className="mono">{streak}d</span> streak
            </span>
          </div>

          <div className="p-4">
            {heatmap.length === 0 ? (
              <p className="text-[12px] text-ink-soft">
                The server did not return heatmap days.
              </p>
            ) : (
              <>
                <div
                  role="group"
                  aria-label={`Study heatmap for the last ${heatmap.length} days`}
                  className="grid grid-flow-col grid-rows-7 gap-1"
                >
                  {heatmap.map((day) => {
                    const level = clampLevel(day.level);
                    const label = `${day.count} ${
                      day.count === 1 ? 'activity' : 'activities'
                    } on ${formatFullDate(day.date)}`;
                    return (
                      <div
                        key={day.date}
                        role="img"
                        aria-label={label}
                        title={label}
                        className={`h-3.5 w-3.5 rounded-[3px] ${HEATMAP_LEVELS[level]}`}
                      />
                    );
                  })}
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[10px] text-ink-muted">
                  <span>
                    {activeDays} of {heatmap.length} days with activity
                  </span>
                  <div className="flex items-center gap-1">
                    <span>Less</span>
                    {HEATMAP_LEVELS.map((levelClass, index) => (
                      <span
                        key={index}
                        aria-hidden="true"
                        className={`h-2.5 w-2.5 rounded-[2px] ${levelClass}`}
                      />
                    ))}
                    <span>More</span>
                  </div>
                </div>
              </>
            )}
          </div>
        </section>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <section className="surface overflow-hidden lg:col-span-7">
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
            <div>
              <h2 className="text-[14px] font-semibold text-ink">Skill proficiency</h2>
              <p className="text-[11px] text-ink-muted">Measured against your saved skills</p>
            </div>
            <span className="text-[11px] text-ink-muted">{skills.length} tracked</span>
          </div>

          {skills.length === 0 ? (
            <div className="p-4">
              <EmptyState
                title="No verified skills yet"
                description="Skill proficiency appears after you add skills or complete an assessment. Nothing is estimated on this page."
                figure="query"
                compact
              />
            </div>
          ) : (
            <ul className="space-y-4 p-5">
              {skills.map((skill) => {
                const proficiency = clampPercent(skill.proficiency);
                return (
                  <li key={skill.skill}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="min-w-0 truncate text-[12px] font-medium text-ink">
                        {skill.skill}
                      </span>
                      <div className="flex shrink-0 items-center gap-2">
                        {skill.level && (
                          <span className="badge capitalize">{skill.level}</span>
                        )}
                        <span className="mono text-[11px] text-ink-soft">{proficiency}%</span>
                      </div>
                    </div>
                    <div className="progress-track mt-1.5">
                      <div className="progress-fill" style={{ width: `${proficiency}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="surface overflow-hidden lg:col-span-5">
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
            <div>
              <h2 className="text-[14px] font-semibold text-ink">Assessments</h2>
              <p className="text-[11px] text-ink-muted">Recent scored attempts</p>
            </div>
            <span className="text-[11px] text-ink-muted">
              {assessments.length} {assessments.length === 1 ? 'record' : 'records'}
            </span>
          </div>

          {assessments.length === 0 ? (
            <div className="p-4">
              <EmptyState
                title="No assessments yet"
                description="Scores appear here after you complete a generated assessment."
                figure="plot"
                compact
              />
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {assessments.map((attempt) => {
                const score = Number(attempt.score);
                return (
                  <li
                    key={attempt.id}
                    className="flex items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="text-[12px] font-medium text-ink">Assessment</p>
                      <p className="mono mt-0.5 text-[10px] text-ink-muted">{attempt.date}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="mono text-[13px] font-semibold text-ink">
                        {Number.isFinite(score) ? `${Math.round(score)}%` : '—'}
                      </span>
                      <span
                        className={`badge ${attempt.passed ? 'badge-success' : 'badge-danger'}`}
                      >
                        {attempt.passed ? 'Passed' : 'Not passed'}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <section className="surface overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <div>
            <h2 className="text-[14px] font-semibold text-ink">Activity log</h2>
            <p className="text-[11px] text-ink-muted">Every logged study action, newest first</p>
          </div>
          <span className="text-[11px] text-ink-muted">
            {activity.length} {activity.length === 1 ? 'entry' : 'entries'}
          </span>
        </div>

        {activityError ? (
          <div className="p-4">
            <ErrorState
              title="Activity unavailable"
              message={activityError}
              onRetry={loadActivity}
              compact
            />
          </div>
        ) : activity.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title="No activity logged yet"
              description="Complete a roadmap task or start an assessment. Entries appear here with duration and XP."
              figure="plot"
              compact
            />
          </div>
        ) : (
          <>
            <ul className="divide-y divide-line">
              {visibleActivity.map((entry) => {
                const xp = Number(entry.xp);
                return (
                  <li key={entry.id} className="px-4 py-3 sm:px-5">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-md border border-line bg-well text-ink-muted">
                          <Activity className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </span>
                        <div className="min-w-0">
                          <p className="text-[12px] font-medium text-ink">
                            {entry.title || 'Untitled activity'}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-ink-muted">
                            <span className="badge capitalize">
                              {activityTypeLabel(entry.type)}
                            </span>
                            <span className="mono">{formatDuration(entry.durationMins)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="mono">
                              {Number.isFinite(xp) && xp > 0 ? '+' : ''}
                              {Number.isFinite(xp) ? xp : 0} XP
                            </span>
                          </div>
                        </div>
                      </div>
                      <span className="mono shrink-0 text-[10px] text-ink-muted">
                        {formatDate(entry.date)}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>

            {activity.length > 10 && (
              <div className="border-t border-line px-5 py-3">
                <button
                  type="button"
                  onClick={() => setShowAllActivity((value) => !value)}
                  className="text-[11px] font-semibold text-accent hover:text-accent-hover"
                >
                  {showAllActivity ? 'Show latest 10' : `Show all ${activity.length} entries`}
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
};
