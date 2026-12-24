import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  Clock,
  ExternalLink,
  Lightbulb,
  ListChecks,
  PlayCircle,
  Search,
  X,
} from 'lucide-react';
import { api } from '../services/api';
import type {
  ProblemStatus,
  SheetDetail,
  SheetProblem,
  SheetSummary,
} from '../services/sheets';
import { PageHeader } from '../components/ui/PageHeader';
import { Skeleton } from '../components/ui/Skeleton';
import { ErrorState } from '../components/ui/ErrorState';
import { EmptyState } from '../components/ui/EmptyState';
import { useToast } from '../components/ui/Toast';

const DEFAULT_SHEET_ID = 'student-os-foundations-150';

function difficultyBadgeClass(difficulty: string): string {
  const norm = difficulty.toLowerCase();
  if (norm === 'easy' || norm === 'beginner') {
    return 'bg-success/10 text-success';
  }
  if (norm === 'medium' || norm === 'intermediate') {
    return 'bg-warning/10 text-warning';
  }
  if (norm === 'hard' || norm === 'advanced') {
    return 'bg-danger/10 text-danger';
  }
  return 'bg-well text-ink-soft';
}

export const PracticeSheets: React.FC = () => {
  const { success, error: toastError } = useToast();

  const [summaries, setSummaries] = useState<SheetSummary[]>([]);
  const [activeSheetId, setActiveSheetId] = useState<string>(DEFAULT_SHEET_ID);
  const [sheet, setSheet] = useState<SheetDetail | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingSheet, setLoadingSheet] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSprint, setSelectedSprint] = useState<string>('all');
  const [selectedTopic, setSelectedTopic] = useState<string>('all');
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');

  const [activeProblem, setActiveProblem] = useState<SheetProblem | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [draftNotes, setDraftNotes] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);
  const [busyProblemId, setBusyProblemId] = useState<string | null>(null);

  const loadSummaries = useCallback(async () => {
    setLoadingList(true);
    setError(null);
    try {
      const data = await api.listSheets();
      setSummaries(data);
      if (data.length > 0 && !data.some((s) => s.sheetId === activeSheetId)) {
        setActiveSheetId(data[0].sheetId);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not load practice sheets.'
      );
    } finally {
      setLoadingList(false);
    }
  }, [activeSheetId]);

  const loadSheet = useCallback(async (sheetId: string) => {
    setLoadingSheet(true);
    setError(null);
    try {
      const detail = await api.getSheet(sheetId);
      setSheet(detail);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not load practice sheet.'
      );
    } finally {
      setLoadingSheet(false);
    }
  }, []);

  useEffect(() => {
    void loadSummaries();
  }, [loadSummaries]);

  useEffect(() => {
    setSelectedSprint('all');
    setSelectedTopic('all');
    setSelectedDifficulty('all');
    setSelectedStatus('all');
    setSearchQuery('');
    setActiveProblem(null);
    void loadSheet(activeSheetId);
  }, [activeSheetId, loadSheet]);

  const topicOptions = useMemo(() => {
    if (!sheet) return [];
    const seen = new Set<string>();
    const list: string[] = [];
    for (const p of sheet.problems) {
      if (
        selectedSprint !== 'all' &&
        String(p.sprint ?? '') !== selectedSprint
      ) {
        continue;
      }
      if (!seen.has(p.topic)) {
        seen.add(p.topic);
        list.push(p.topic);
      }
    }
    return list;
  }, [sheet, selectedSprint]);

  const difficultyOptions = useMemo(() => {
    if (!sheet) return [];
    const seen = new Set<string>();
    for (const p of sheet.problems) {
      if (p.difficulty) seen.add(p.difficulty);
    }
    return Array.from(seen);
  }, [sheet]);

  const filteredProblems = useMemo(() => {
    if (!sheet) return [];
    const q = searchQuery.trim().toLowerCase();
    return sheet.problems.filter((p) => {
      if (
        selectedSprint !== 'all' &&
        String(p.sprint ?? '') !== selectedSprint
      ) {
        return false;
      }
      if (selectedTopic !== 'all' && p.topic !== selectedTopic) {
        return false;
      }
      if (
        selectedDifficulty !== 'all' &&
        p.difficulty.toLowerCase() !== selectedDifficulty.toLowerCase()
      ) {
        return false;
      }
      const status: ProblemStatus = sheet.progress[p.id]?.status || 'todo';
      if (selectedStatus !== 'all' && status !== selectedStatus) {
        return false;
      }
      if (q) {
        const haystack = [
          p.title,
          p.topic,
          p.statement || '',
          ...(p.concepts || []),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    sheet,
    searchQuery,
    selectedSprint,
    selectedTopic,
    selectedDifficulty,
    selectedStatus,
  ]);

  const activeTopicGuides = useMemo(() => {
    if (!sheet?.topics) return [];
    const guides: Array<{ topic: string; title: string; url: string }> = [];
    for (const t of sheet.topics) {
      const topicName = t.topic || t.name || '';
      if (selectedTopic !== 'all' && topicName !== selectedTopic) continue;
      for (const g of t.reading_guides || []) {
        guides.push({ topic: topicName, title: g.title, url: g.url });
      }
    }
    return guides;
  }, [sheet, selectedTopic]);

  const updateProblem = async (
    problemId: string,
    status: ProblemStatus,
    notes?: string
  ) => {
    if (!sheet) return;
    const prevSheet = sheet;
    const prevProgress = sheet.progress[problemId] || {
      status: 'todo' as ProblemStatus,
      notes: '',
      completedAt: null,
    };

    setBusyProblemId(problemId);
    // Optimistic update
    const nextProgress = {
      ...sheet.progress,
      [problemId]: {
        status,
        notes: notes !== undefined ? notes : prevProgress.notes,
        completedAt: status === 'solved' ? new Date().toISOString() : null,
      },
    };
    const nextSolved = sheet.problems.filter(
      (p) => (nextProgress[p.id]?.status || 'todo') === 'solved'
    ).length;
    const nextAttempted = sheet.problems.filter(
      (p) => (nextProgress[p.id]?.status || 'todo') === 'attempted'
    ).length;
    const total = sheet.total_problems || sheet.problems.length;
    const nextStats = {
      totalProblems: total,
      solvedCount: nextSolved,
      attemptedCount: nextAttempted,
      percent: total > 0 ? Math.round((nextSolved / total) * 1000) / 10 : 0,
    };

    setSheet({ ...sheet, progress: nextProgress, stats: nextStats });
    setSummaries((prev) =>
      prev.map((s) =>
        s.sheetId === sheet.sheet_id ? { ...s, ...nextStats } : s
      )
    );

    try {
      const res = await api.updateSheetProblem(sheet.sheet_id, problemId, {
        status,
        ...(notes !== undefined ? { notes } : {}),
      });
      setSheet((current) => {
        if (!current || current.sheet_id !== sheet.sheet_id) return current;
        return {
          ...current,
          progress: {
            ...current.progress,
            [problemId]: {
              status: res.status,
              notes: res.notes,
              completedAt: res.completedAt,
            },
          },
          stats: res.stats,
        };
      });
      setSummaries((prev) =>
        prev.map((s) =>
          s.sheetId === sheet.sheet_id ? { ...s, ...res.stats } : s
        )
      );
    } catch (err) {
      setSheet(prevSheet);
      toastError(
        'Could not save progress',
        err instanceof Error ? err.message : 'Please try again.'
      );
    } finally {
      setBusyProblemId(null);
    }
  };

  const openProblemDetail = (problem: SheetProblem) => {
    setActiveProblem(problem);
    setShowHint(false);
    setDraftNotes(sheet?.progress[problem.id]?.notes || '');
  };

  const handleSaveNotes = async () => {
    if (!activeProblem || !sheet) return;
    setSavingNotes(true);
    const currentStatus: ProblemStatus =
      sheet.progress[activeProblem.id]?.status || 'todo';
    try {
      await updateProblem(activeProblem.id, currentStatus, draftNotes);
      success('Notes saved');
    } finally {
      setSavingNotes(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Practice Sheets"
        description="Structured problem progressions with persistent completion tracking, hints, and curated LeetCode links."
      />

      {error && !loadingSheet && (
        <ErrorState
          message={error}
          onRetry={() => {
            void loadSummaries();
            void loadSheet(activeSheetId);
          }}
        />
      )}

      {/* Sheet Switcher Cards */}
      {loadingList ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {summaries.map((s) => {
            const isActive = s.sheetId === activeSheetId;
            return (
              <button
                key={s.sheetId}
                type="button"
                onClick={() => setActiveSheetId(s.sheetId)}
                className={`rounded-lg border p-4 text-left transition-colors ${
                  isActive
                    ? 'border-accent bg-accent-soft/40'
                    : 'border-line bg-surface hover:bg-well/60'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <ListChecks
                        className={`h-4 w-4 shrink-0 ${
                          isActive ? 'text-accent' : 'text-ink-muted'
                        }`}
                        strokeWidth={1.75}
                      />
                      <h2 className="truncate text-[14px] font-semibold text-ink">
                        {s.title}
                      </h2>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[12px] text-ink-soft">
                      {s.description}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-md bg-well px-2 py-0.5 text-[11px] font-semibold text-ink">
                    {s.solvedCount}/{s.totalProblems}
                  </span>
                </div>
                <div className="mt-3">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-well">
                    <div
                      className="h-full rounded-full bg-accent transition-all duration-300"
                      style={{ width: `${Math.min(100, s.percent)}%` }}
                    />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-ink-muted">
                    <span>{s.percent}% solved</span>
                    <span>
                      {s.totalSprints ? `${s.totalSprints} sprints · ` : ''}
                      {s.totalTopics ?? 0} topics
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Optional Video Courses / Explore Strip (DSA Sheet) */}
      {!loadingSheet && sheet && (sheet.video_courses?.length || sheet.explore_url) && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface p-3">
          {sheet.video_courses?.map((course) => (
            <a
              key={course.url}
              href={course.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md border border-line bg-canvas px-2.5 py-1.5 text-[12px] font-medium text-ink-soft transition-colors hover:bg-well hover:text-ink"
            >
              <PlayCircle className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} />
              <span className="truncate max-w-[220px]">{course.title}</span>
              <ExternalLink className="h-3 w-3 text-ink-muted" strokeWidth={1.75} />
            </a>
          ))}
          {sheet.explore_url && (
            <a
              href={sheet.explore_url}
              target="_blank"
              rel="noopener noreferrer"
              className="ml-auto inline-flex items-center gap-1.5 rounded-md bg-accent-soft px-2.5 py-1.5 text-[12px] font-medium text-accent-ink transition-colors hover:opacity-90"
            >
              <BookOpen className="h-3.5 w-3.5" strokeWidth={1.75} />
              LeetCode Explore
              <ExternalLink className="h-3 w-3" strokeWidth={1.75} />
            </a>
          )}
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-lg border border-line bg-surface p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
            strokeWidth={1.75}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search problems, topics, concepts..."
            className="h-9 w-full rounded-md border border-line bg-canvas pl-8 pr-3 text-[13px] text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
          />
        </div>

        {sheet?.sprints && sheet.sprints.length > 0 && (
          <select
            value={selectedSprint}
            onChange={(e) => {
              setSelectedSprint(e.target.value);
              setSelectedTopic('all');
            }}
            className="h-9 rounded-md border border-line bg-canvas px-2.5 text-[12px] text-ink focus:border-accent focus:outline-none"
          >
            <option value="all">All Sprints</option>
            {sheet.sprints.map((sp) => (
              <option key={sp.sprint} value={String(sp.sprint)}>
                Sprint {sp.sprint} ({sp.problem_count})
              </option>
            ))}
          </select>
        )}

        <select
          value={selectedTopic}
          onChange={(e) => setSelectedTopic(e.target.value)}
          className="h-9 max-w-[220px] rounded-md border border-line bg-canvas px-2.5 text-[12px] text-ink focus:border-accent focus:outline-none"
        >
          <option value="all">All Topics</option>
          {topicOptions.map((topic) => (
            <option key={topic} value={topic}>
              {topic}
            </option>
          ))}
        </select>

        <select
          value={selectedDifficulty}
          onChange={(e) => setSelectedDifficulty(e.target.value)}
          className="h-9 rounded-md border border-line bg-canvas px-2.5 text-[12px] text-ink focus:border-accent focus:outline-none"
        >
          <option value="all">All Difficulties</option>
          {difficultyOptions.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>

        <select
          value={selectedStatus}
          onChange={(e) => setSelectedStatus(e.target.value)}
          className="h-9 rounded-md border border-line bg-canvas px-2.5 text-[12px] text-ink focus:border-accent focus:outline-none"
        >
          <option value="all">All Statuses</option>
          <option value="todo">Todo</option>
          <option value="attempted">Attempted</option>
          <option value="solved">Solved</option>
        </select>
      </div>

      {/* Topic Reading Guides */}
      {!loadingSheet && activeTopicGuides.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-medium text-ink-muted">
            Reading guides:
          </span>
          {activeTopicGuides.map((g) => (
            <a
              key={g.url}
              href={g.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2.5 py-1 text-[11px] font-medium text-ink-soft hover:bg-well hover:text-ink"
            >
              <BookOpen className="h-3 w-3 text-accent" strokeWidth={1.75} />
              <span>{g.title}</span>
              <ExternalLink className="h-2.5 w-2.5 text-ink-muted" strokeWidth={1.75} />
            </a>
          ))}
        </div>
      )}

      {/* Problem List */}
      {loadingSheet ? (
        <div className="space-y-2">
          {Array.from({ length: 8 }).map((_, idx) => (
            <Skeleton key={idx} className="h-14 w-full" />
          ))}
        </div>
      ) : filteredProblems.length === 0 ? (
        <EmptyState
          title="No matching problems"
          description="Try clearing your search or switching sprint, topic, or status filters."
        />
      ) : (
        <div className="overflow-hidden rounded-lg border border-line bg-surface">
          <div className="flex items-center justify-between border-b border-line bg-well/40 px-4 py-2 text-[11px] font-medium text-ink-muted">
            <span>
              Showing {filteredProblems.length} of {sheet?.total_problems ?? 0}{' '}
              problems
            </span>
            <span>
              {sheet?.stats.solvedCount ?? 0} solved ·{' '}
              {sheet?.stats.attemptedCount ?? 0} attempted
            </span>
          </div>
          <ul className="divide-y divide-line">
            {filteredProblems.map((p) => {
              const status: ProblemStatus =
                sheet?.progress[p.id]?.status || 'todo';
              const isSolved = status === 'solved';
              const isAttempted = status === 'attempted';
              const hasDetail = Boolean(p.statement || p.hint);

              return (
                <li
                  key={p.id}
                  className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-well/40"
                >
                  <button
                    type="button"
                    disabled={busyProblemId === p.id}
                    onClick={() =>
                      void updateProblem(p.id, isSolved ? 'todo' : 'solved')
                    }
                    aria-label={isSolved ? 'Mark as todo' : 'Mark as solved'}
                    className={`grid h-5 w-5 shrink-0 place-items-center rounded border transition-colors ${
                      isSolved
                        ? 'border-accent bg-accent text-white'
                        : isAttempted
                        ? 'border-warning bg-warning/15 text-warning'
                        : 'border-line bg-canvas hover:border-accent'
                    }`}
                  >
                    {isSolved ? (
                      <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                    ) : isAttempted ? (
                      <span className="h-1.5 w-1.5 rounded-full bg-warning" />
                    ) : null}
                  </button>

                  <span className="w-8 shrink-0 text-[11px] font-mono text-ink-muted">
                    #{p.number}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openProblemDetail(p)}
                        className={`text-left text-[13px] font-medium hover:text-accent ${
                          isSolved
                            ? 'text-ink-muted line-through'
                            : 'text-ink'
                        }`}
                      >
                        {p.title}
                      </button>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${difficultyBadgeClass(
                          p.difficulty
                        )}`}
                      >
                        {p.difficulty}
                      </span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-ink-muted">
                      <span>{p.topic}</span>
                      {p.sprint ? <span>· Sprint {p.sprint}</span> : null}
                      {p.estimated_minutes ? (
                        <span className="inline-flex items-center gap-1">
                          · <Clock className="h-3 w-3" strokeWidth={1.75} />
                          {p.estimated_minutes}m
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {hasDetail && (
                      <button
                        type="button"
                        onClick={() => openProblemDetail(p)}
                        className="rounded-md border border-line bg-canvas px-2.5 py-1 text-[11px] font-medium text-ink-soft hover:bg-well hover:text-ink"
                      >
                        Details
                      </button>
                    )}
                    {p.url && (
                      <a
                        href={p.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-md bg-accent-soft px-2.5 py-1 text-[11px] font-medium text-accent-ink hover:opacity-90"
                      >
                        {p.platform || 'Solve'}
                        <ExternalLink className="h-3 w-3" strokeWidth={1.75} />
                      </a>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Problem Detail Modal / Drawer */}
      {activeProblem && sheet && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-ink/40"
          onClick={() => setActiveProblem(null)}
        >
          <div
            className="flex h-full w-full max-w-lg flex-col border-l border-line bg-surface shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-line p-5">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[11px] text-ink-muted">
                  <span className="font-mono">#{activeProblem.number}</span>
                  <span>·</span>
                  <span>{activeProblem.topic}</span>
                  {activeProblem.sprint ? (
                    <>
                      <span>·</span>
                      <span>Sprint {activeProblem.sprint}</span>
                    </>
                  ) : null}
                </div>
                <h3 className="mt-1 text-[16px] font-semibold text-ink">
                  {activeProblem.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveProblem(null)}
                className="btn-icon"
                aria-label="Close problem details"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded px-2 py-0.5 text-[11px] font-medium ${difficultyBadgeClass(
                    activeProblem.difficulty
                  )}`}
                >
                  {activeProblem.difficulty}
                </span>
                {activeProblem.estimated_minutes && (
                  <span className="inline-flex items-center gap-1 rounded bg-well px-2 py-0.5 text-[11px] text-ink-soft">
                    <Clock className="h-3 w-3" strokeWidth={1.75} />
                    {activeProblem.estimated_minutes} min
                  </span>
                )}
                {activeProblem.url && (
                  <a
                    href={activeProblem.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ml-auto inline-flex items-center gap-1 rounded-md bg-accent-soft px-2.5 py-1 text-[11px] font-medium text-accent-ink hover:opacity-90"
                  >
                    Open on {activeProblem.platform || 'LeetCode'}
                    <ExternalLink className="h-3 w-3" strokeWidth={1.75} />
                  </a>
                )}
              </div>

              {/* Status selector */}
              <div>
                <p className="mb-1.5 text-[11px] font-medium text-ink-muted">
                  Status
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(['todo', 'attempted', 'solved'] as ProblemStatus[]).map(
                    (st) => {
                      const current =
                        sheet.progress[activeProblem.id]?.status || 'todo';
                      const active = current === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() =>
                            void updateProblem(activeProblem.id, st)
                          }
                          className={`rounded-md border px-3 py-1.5 text-[12px] font-medium capitalize transition-colors ${
                            active
                              ? 'border-accent bg-accent-soft text-accent-ink'
                              : 'border-line bg-canvas text-ink-soft hover:bg-well hover:text-ink'
                          }`}
                        >
                          {st}
                        </button>
                      );
                    }
                  )}
                </div>
              </div>

              {activeProblem.statement && (
                <div>
                  <p className="mb-1.5 text-[11px] font-medium text-ink-muted">
                    Problem Statement
                  </p>
                  <p className="text-[13px] leading-relaxed text-ink">
                    {activeProblem.statement}
                  </p>
                </div>
              )}

              {(activeProblem.example_input || activeProblem.example_output) && (
                <div className="rounded-lg border border-line bg-canvas p-3">
                  <p className="text-[11px] font-medium text-ink-muted">
                    Example
                  </p>
                  <div className="mt-2 space-y-1.5 font-mono text-[12px] text-ink">
                    {activeProblem.example_input && (
                      <div>
                        <span className="text-ink-muted">Input: </span>
                        {activeProblem.example_input}
                      </div>
                    )}
                    {activeProblem.example_output && (
                      <div>
                        <span className="text-ink-muted">Output: </span>
                        {activeProblem.example_output}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeProblem.concepts && activeProblem.concepts.length > 0 && (
                <div>
                  <p className="mb-1.5 text-[11px] font-medium text-ink-muted">
                    Concepts
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {activeProblem.concepts.map((c) => (
                      <span
                        key={c}
                        className="rounded-md bg-well px-2 py-0.5 text-[11px] text-ink-soft"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {activeProblem.hint && (
                <div>
                  <button
                    type="button"
                    onClick={() => setShowHint((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-[12px] font-medium text-accent hover:underline"
                  >
                    <Lightbulb className="h-3.5 w-3.5" strokeWidth={1.75} />
                    {showHint ? 'Hide hint' : 'Show hint'}
                  </button>
                  {showHint && (
                    <p className="mt-2 rounded-md border border-line bg-canvas p-3 text-[12px] leading-relaxed text-ink-soft">
                      {activeProblem.hint}
                    </p>
                  )}
                </div>
              )}

              <div>
                <p className="mb-1.5 text-[11px] font-medium text-ink-muted">
                  Personal Notes
                </p>
                <textarea
                  value={draftNotes}
                  onChange={(e) => setDraftNotes(e.target.value)}
                  rows={4}
                  placeholder="Write your approach, time/space complexity, or edge cases..."
                  className="w-full rounded-md border border-line bg-canvas p-3 text-[12px] text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
                />
                <div className="mt-2 flex justify-end">
                  <button
                    type="button"
                    disabled={savingNotes}
                    onClick={() => void handleSaveNotes()}
                    className="btn-primary"
                  >
                    {savingNotes ? 'Saving...' : 'Save notes'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
