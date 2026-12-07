import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Circle,
  Clock,
  FileText,
  Layers,
  Plus,
  Target,
  Upload,
  AlertCircle,
} from 'lucide-react';
import { PageHeader } from '../components/ui/PageHeader';
import { Skeleton } from '../components/ui/Skeleton';
import { ErrorState } from '../components/ui/ErrorState';
import { EmptyState } from '../components/ui/EmptyState';
import { useToast } from '../components/ui/Toast';
import { RoadmapUploadModal } from '../components/roadmap/RoadmapUploadModal';
import { api } from '../services/api';
import type { Roadmap as RoadmapType, RoadmapModule, RoadmapTask } from '../types';

interface RoadmapSummary {
  id: string;
  title: string;
  targetRole?: string;
  isActive: boolean;
  overallPercentage: number;
  sourceType?: string;
}

function moduleStatusStyle(status: string) {
  if (status === 'Completed') return 'badge badge-success';
  if (status === 'In Progress') return 'badge badge-accent';
  return 'badge';
}

function TaskRow({
  task,
  busy,
  onToggle,
}: {
  task: RoadmapTask;
  busy: boolean;
  onToggle: (task: RoadmapTask) => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={() => onToggle(task)}
        disabled={busy}
        className="flex w-full items-start gap-3 py-3 text-left transition-colors hover:bg-well/40 disabled:opacity-60"
        aria-pressed={task.completed}
      >
        <span className="mt-0.5 shrink-0">
          {task.completed ? (
            <CheckCircle2 className="h-[18px] w-[18px] text-success" strokeWidth={1.75} />
          ) : (
            <Circle className="h-[18px] w-[18px] text-line-strong" strokeWidth={1.75} />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span
            className={`block text-[13px] ${
              task.completed
                ? 'text-ink-muted line-through'
                : 'font-medium text-ink'
            }`}
          >
            {task.title}
          </span>
          {task.description && (
            <span className="mt-0.5 block text-[11px] leading-relaxed text-ink-soft">
              {task.description}
            </span>
          )}
          <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-ink-muted">
            <span className="badge h-4 px-1.5 text-[10px]">{task.type || 'Task'}</span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3" strokeWidth={1.75} />
              {task.estimatedHours}h
            </span>
            {task.source_page_ref && (
              <span className="inline-flex items-center gap-1 font-mono">
                <FileText className="h-3 w-3" strokeWidth={1.75} />
                {task.source_page_ref}
              </span>
            )}
          </span>
        </span>
      </button>
    </li>
  );
}

export const Roadmap: React.FC = () => {
  const { success, error: toastError } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [roadmaps, setRoadmaps] = useState<RoadmapSummary[]>([]);
  const [roadmap, setRoadmap] = useState<RoadmapType | null>(null);
  const [selectedModuleId, setSelectedModuleId] = useState<string | null>(null);

  const [loadingList, setLoadingList] = useState(true);
  const [loadingRoadmap, setLoadingRoadmap] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [roadmapError, setRoadmapError] = useState<string | null>(null);
  const [switching, setSwitching] = useState<string | null>(null);
  const [busyTask, setBusyTask] = useState<string | null>(null);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const uploadRequested = searchParams.get('upload') === '1';
  const uploadDialogOpen = isUploadOpen || uploadRequested;

  const loadList = useCallback(async () => {
    setLoadingList(true);
    setListError(null);
    try {
      const list = await api.listRoadmaps();
      const normalized: RoadmapSummary[] = (list || []).map((item: any) => ({
        id: item.id,
        title: item.title,
        targetRole: item.targetRole || item.target_role,
        isActive: Boolean(item.isActive ?? item.is_active),
        overallPercentage: Math.round(
          item.overallPercentage ?? item.progress_pct ?? 0
        ),
        sourceType: item.sourceType || item.source_type,
      }));
      setRoadmaps(normalized);
    } catch (err) {
      setListError(
        err instanceof Error ? err.message : 'Could not load your roadmaps.'
      );
    } finally {
      setLoadingList(false);
    }
  }, []);

  const loadRoadmap = useCallback(async (id?: string) => {
    setLoadingRoadmap(true);
    setRoadmapError(null);
    try {
      const data = id ? await api.getRoadmapById(id) : await api.getRoadmap();
      setRoadmap(data);
      const modules = data?.modules || [];
      setSelectedModuleId(
        modules.find((module: RoadmapModule) => module.percentage < 100)?.id ||
          modules[0]?.id ||
          null
      );
    } catch (err) {
      setRoadmapError(
        err instanceof Error ? err.message : 'Could not load this roadmap.'
      );
    } finally {
      setLoadingRoadmap(false);
    }
  }, []);

  useEffect(() => {
    void loadList();
    void loadRoadmap();
  }, [loadList, loadRoadmap]);

  const closeUpload = () => {
    setIsUploadOpen(false);
    if (searchParams.get('upload') === '1') {
      const next = new URLSearchParams(searchParams);
      next.delete('upload');
      setSearchParams(next, { replace: true });
    }
  };

  const handleCreated = async () => {
    await loadList();
    await loadRoadmap();
  };

  const handleSelectRoadmap = async (summary: RoadmapSummary) => {
    if (summary.id === roadmap?.id && summary.isActive) return;
    setSwitching(summary.id);
    try {
      await api.activateRoadmap(summary.id);
      await loadRoadmap(summary.id);
      setRoadmaps((prev) =>
        prev.map((item) => ({ ...item, isActive: item.id === summary.id }))
      );
    } catch (err) {
      toastError(
        'Could not switch roadmap',
        err instanceof Error ? err.message : 'The server rejected the change.'
      );
    } finally {
      setSwitching(null);
    }
  };

  const modules = useMemo(() => roadmap?.modules || [], [roadmap]);
  const selectedModule = useMemo(
    () => modules.find((module) => module.id === selectedModuleId) || null,
    [modules, selectedModuleId]
  );

  const totalTasks = modules.reduce((total, module) => total + module.totalTasks, 0);
  const completedTasks = modules.reduce(
    (total, module) => total + module.completedTasks,
    0
  );
  const totalHours = modules.reduce(
    (total, module) => total + (Number(module.estimatedHours) || 0),
    0
  );

  const handleToggleTask = async (task: RoadmapTask) => {
    if (!roadmap) return;
    const completed = !task.completed;
    const previous = roadmap;

    setBusyTask(task.id);
    setRoadmap({
      ...roadmap,
      modules: roadmap.modules.map((module) => {
        if (module.id !== selectedModule?.id) return module;
        const tasks = module.tasks.map((candidate) =>
          candidate.id === task.id ? { ...candidate, completed } : candidate
        );
        const completedTasksInModule = tasks.filter((item) => item.completed).length;
        return {
          ...module,
          tasks,
          completedTasks: completedTasksInModule,
          percentage: tasks.length
            ? Math.round((completedTasksInModule / tasks.length) * 100)
            : 0,
        };
      }),
    });

    try {
      await api.markTaskProgress({ taskId: task.id, completed });
      const refreshed = await api.getRoadmapById(roadmap.id);
      setRoadmap(refreshed);
      await loadList();
      if (completed) success('Task complete', task.title);
    } catch (err) {
      setRoadmap(previous);
      toastError(
        'Task not saved',
        err instanceof Error ? err.message : 'The server rejected the update.'
      );
    } finally {
      setBusyTask(null);
    }
  };

  if (loadingList && loadingRoadmap) {
    return (
      <div className="space-y-5">
        <div className="space-y-2">
          <Skeleton className="h-7 w-52" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <Skeleton className="h-24" />
        <div className="grid gap-5 lg:grid-cols-12">
          <Skeleton className="h-[520px] lg:col-span-4" />
          <Skeleton className="h-[520px] lg:col-span-8" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Roadmap"
        subtitle={
          roadmap
            ? `${roadmap.targetRole || roadmap.goal} · ${completedTasks} of ${totalTasks} tasks complete`
            : 'Your paced curriculum, from first principle to shipped work.'
        }
        actions={
          <>
            {roadmap && (
              <div className="hidden items-center gap-2 rounded-md border border-line bg-surface px-3 py-1.5 sm:flex">
                <CalendarClock className="h-3.5 w-3.5 text-ink-muted" strokeWidth={1.75} />
                <span className="text-[11px] text-ink-soft">
                  {roadmap.weekly_hours_budget || 10}h / week
                </span>
              </div>
            )}
            <button
              type="button"
              onClick={() => setIsUploadOpen(true)}
              className="btn-primary"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
              New roadmap
            </button>
          </>
        }
      />

      {listError && (
        <ErrorState
          title="Roadmap list unavailable"
          message={listError}
          onRetry={loadList}
          compact
        />
      )}

      {roadmapError && (
        <ErrorState
          title="Roadmap unavailable"
          message={roadmapError}
          onRetry={() => loadRoadmap()}
        />
      )}

      {!roadmapError && !loadingRoadmap && !roadmap && (
        <EmptyState
          title="No roadmap yet"
          description="Upload a syllabus, a planner map or a URL. Student OS extracts the curriculum and paces it against your available hours."
          figure="plot"
          action={
            <button
              type="button"
              onClick={() => setIsUploadOpen(true)}
              className="btn-primary"
            >
              <Upload className="h-3.5 w-3.5" strokeWidth={1.75} />
              Upload a syllabus
            </button>
          }
        />
      )}

      {roadmap && (
        <>
          {/* Plan switcher */}
          <section className="surface overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
              <span className="text-[11px] font-medium text-ink-muted">
                Your plans
              </span>
              <span className="text-[11px] text-ink-muted">
                {roadmaps.length} {roadmaps.length === 1 ? 'plan' : 'plans'}
              </span>
            </div>
            <div className="flex gap-2 overflow-x-auto p-3">
              {roadmaps.map((summary) => {
                const active = summary.isActive;
                return (
                  <button
                    key={summary.id}
                    type="button"
                    onClick={() => handleSelectRoadmap(summary)}
                    disabled={switching !== null}
                    className={`group flex min-w-[220px] max-w-[300px] shrink-0 flex-col gap-1 rounded-md border px-3 py-2.5 text-left transition-colors disabled:opacity-70 ${
                      active
                        ? 'border-accent/30 bg-accent-soft'
                        : 'border-line bg-surface hover:border-line-strong hover:bg-well/50'
                    }`}
                    aria-pressed={active}
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                          active ? 'bg-accent' : 'bg-line-strong'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-ink">
                        {summary.title}
                      </span>
                      <span className="mono shrink-0 text-[10px] text-ink-muted">
                        {summary.overallPercentage}%
                      </span>
                    </span>
                    <span className="truncate pl-3.5 text-[10px] text-ink-muted">
                      {active
                        ? `Active · ${summary.targetRole || 'Current plan'}`
                        : summary.targetRole || 'Saved plan'}
                    </span>
                    <span className="mt-1 ml-3.5 h-1 overflow-hidden rounded-full bg-inset">
                      <span
                        className="block h-full rounded-full bg-accent"
                        style={{ width: `${summary.overallPercentage}%` }}
                      />
                    </span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setIsUploadOpen(true)}
                className="flex min-w-[150px] shrink-0 flex-col items-center justify-center gap-1 rounded-md border border-dashed border-line-strong px-3 py-2 text-ink-muted transition-colors hover:border-accent/40 hover:text-accent"
              >
                <Upload className="h-4 w-4" strokeWidth={1.75} />
                <span className="text-[11px] font-medium">Add a plan</span>
              </button>
            </div>
          </section>

          {/* Plan summary */}
          <section className="surface">
            <div className="flex flex-col gap-4 p-5 md:flex-row md:items-start md:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-[18px] font-semibold leading-snug text-ink">
                    {roadmap.title}
                  </h2>
                  <span className="badge">
                    {roadmap.sourceType === 'document'
                      ? 'From document'
                      : roadmap.sourceType === 'manual_import'
                        ? 'Imported'
                        : 'AI generated'}
                  </span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] leading-relaxed text-ink-soft">
                  {roadmap.targetRole && (
                    <span>Target role: {roadmap.targetRole}</span>
                  )}
                  <span className="mono text-[11px] text-ink-muted">
                    {modules.length} modules
                  </span>
                  <span className="mono text-[11px] text-ink-muted">
                    {totalTasks} tasks
                  </span>
                  <span className="mono text-[11px] text-ink-muted">
                    {totalHours} estimated hours
                  </span>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-4">
                <div>
                  <p className="text-[10px] text-ink-muted">Complete</p>
                  <p className="mono mt-0.5 text-[20px] font-semibold leading-none text-ink">
                    {roadmap.overallPercentage}%
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-ink-muted">Tasks</p>
                  <p className="mono mt-0.5 text-[20px] font-semibold leading-none text-ink">
                    {completedTasks}/{totalTasks}
                  </p>
                </div>
              </div>
            </div>
            <div className="px-5 pb-5">
              <div className="progress-track">
                <div
                  className="progress-fill"
                  style={{ width: `${roadmap.overallPercentage}%` }}
                />
              </div>
            </div>
          </section>

          {/* Modules + detail */}
          <div className="grid gap-5 lg:grid-cols-12">
            <section className="surface overflow-hidden lg:col-span-4">
              <div className="flex items-center justify-between border-b border-line px-4 py-3">
                <h2 className="text-[13px] font-semibold text-ink">Milestones</h2>
                <span className="text-[11px] text-ink-muted">
                  {modules.filter((module) => module.percentage === 100).length} done
                </span>
              </div>

              {modules.length === 0 ? (
                <div className="p-4">
                  <p className="text-[12px] text-ink-soft">
                    This plan has no modules yet. Regenerate it from a document.
                  </p>
                </div>
              ) : (
                <ol className="max-h-[560px] overflow-y-auto">
                  {modules.map((module) => {
                    const selected = module.id === selectedModuleId;
                    return (
                      <li key={module.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedModuleId(module.id)}
                          className={`flex w-full items-start gap-3 border-b border-line px-4 py-3 text-left transition-colors last:border-b-0 ${
                            selected ? 'bg-accent-soft' : 'hover:bg-well/50'
                          }`}
                          aria-current={selected ? 'true' : undefined}
                        >
                          <span
                            className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border text-[10px] font-semibold ${
                              module.percentage === 100
                                ? 'border-success/25 bg-success-soft text-success'
                                : selected
                                  ? 'border-accent bg-accent text-white'
                                  : 'border-line bg-surface text-ink-muted'
                            }`}
                          >
                            {module.percentage === 100 ? (
                              <CheckCircle2 className="h-3 w-3" strokeWidth={2} />
                            ) : (
                              module.number
                            )}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span
                              className={`block truncate text-[12px] ${
                                selected
                                  ? 'font-semibold text-accent-ink'
                                  : 'font-medium text-ink'
                              }`}
                            >
                              {module.title}
                            </span>
                            <span className="mt-0.5 flex items-center gap-2 text-[10px] text-ink-muted">
                              <span>
                                {module.completedTasks}/{module.totalTasks} tasks
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="mono">{module.percentage}%</span>
                            </span>
                          </span>
                          <ChevronRight
                            className={`mt-1 h-3.5 w-3.5 shrink-0 ${
                              selected ? 'text-accent' : 'text-ink-muted/60'
                            }`}
                            strokeWidth={1.75}
                          />
                        </button>
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>

            <section className="surface overflow-hidden lg:col-span-8">
              {selectedModule ? (
                <>
                  <div className="border-b border-line px-5 py-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="mono text-[10px] text-ink-muted">
                            Module {selectedModule.number}
                          </span>
                          <span className={moduleStatusStyle(selectedModule.status)}>
                            {selectedModule.status}
                          </span>
                        </div>
                        <h2 className="mt-1 text-[16px] font-semibold leading-snug text-ink">
                          {selectedModule.title}
                        </h2>
                        {selectedModule.description && (
                          <p className="mt-1 max-w-2xl text-[12px] leading-relaxed text-ink-soft">
                            {selectedModule.description}
                          </p>
                        )}
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="mono text-[16px] font-semibold text-ink">
                          {selectedModule.percentage}%
                        </p>
                        <p className="text-[10px] text-ink-muted">
                          {selectedModule.completedTasks}/{selectedModule.totalTasks} tasks
                        </p>
                      </div>
                    </div>
                    <div className="progress-track mt-3">
                      <div
                        className="progress-fill"
                        style={{ width: `${selectedModule.percentage}%` }}
                      />
                    </div>
                  </div>

                  {selectedModule.whyThisStep && (
                    <div className="flex items-start gap-2.5 border-b border-line bg-well/40 px-5 py-3">
                      <Target
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent"
                        strokeWidth={1.75}
                      />
                      <p className="text-[11px] leading-relaxed text-ink-soft">
                        <span className="font-semibold text-ink">Why this step: </span>
                        {selectedModule.whyThisStep}
                      </p>
                    </div>
                  )}

                  <ul className="divide-y divide-line px-5">
                    {selectedModule.tasks.map((task) => (
                      <TaskRow
                        key={task.id}
                        task={task}
                        busy={busyTask === task.id}
                        onToggle={handleToggleTask}
                      />
                    ))}
                  </ul>

                  {selectedModule.tasks.length === 0 && (
                    <div className="px-5 py-8 text-center">
                      <Layers
                        className="mx-auto h-5 w-5 text-ink-muted"
                        strokeWidth={1.75}
                      />
                      <p className="mt-2 text-[12px] font-medium text-ink">
                        No tasks in this module
                      </p>
                      <p className="mt-1 text-[11px] text-ink-muted">
                        Regenerate the plan from a syllabus to populate it.
                      </p>
                    </div>
                  )}

                  <div className="flex flex-col justify-between gap-3 border-t border-line px-5 py-3 sm:flex-row sm:items-center">
                    <span className="flex items-center gap-1.5 text-[11px] text-ink-muted">
                      <BookOpen className="h-3.5 w-3.5" strokeWidth={1.75} />
                      Reading and resources are linked from each task.
                    </span>
                    <div className="flex items-center gap-4">
                      <Link
                        to={`/assistant?prompt=${encodeURIComponent(
                          `Help me study module "${selectedModule.title}" in my ${roadmap.targetRole || roadmap.title} roadmap.`
                        )}`}
                        className="inline-flex items-center gap-1 text-[12px] font-semibold text-ink-soft hover:text-ink"
                      >
                        Ask Assistant
                      </Link>
                      <Link
                        to="/resources"
                        className="inline-flex items-center gap-1 text-[12px] font-semibold text-accent hover:text-accent-hover"
                      >
                        Open resources
                        <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </Link>
                    </div>
                  </div>
                </>
              ) : (
                <div className="p-6">
                  <EmptyState
                    title="Select a milestone"
                    description="Pick a module on the left to see its rationale, tasks and page references."
                    figure="query"
                    compact
                  />
                </div>
              )}
            </section>
          </div>

          {selectedModule?.status === 'Completed' && (
            <div className="flex items-start gap-2 rounded-md border border-success/20 bg-success-soft px-3 py-2.5 text-[12px] text-success">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>
                This milestone is complete. Select the next module to keep your plan
                moving.
              </span>
            </div>
          )}
        </>
      )}

      <RoadmapUploadModal
        isOpen={uploadDialogOpen}
        onClose={closeUpload}
        onCreated={handleCreated}
      />
    </div>
  );
};
