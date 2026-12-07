import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Briefcase,
  Check,
  Copy,
  ExternalLink,
  FileText,
  MapPin,
  RefreshCw,
  Search,
  Target,
  X,
} from 'lucide-react';
import { api } from '../services/api';
import type { Profile, Roadmap, Project, ProgressMetric } from '../types';
import { PageHeader } from '../components/ui/PageHeader';
import { Skeleton } from '../components/ui/Skeleton';
import { ErrorState } from '../components/ui/ErrorState';
import { EmptyState } from '../components/ui/EmptyState';
import { DocumentBody } from '../components/career/DocumentBody';

type CareerTab = 'Jobs' | 'Internships' | 'Resume' | 'Interview prep';

const TABS: CareerTab[] = ['Jobs', 'Internships', 'Resume', 'Interview prep'];

interface CareerJob {
  id: string;
  title: string;
  company: string;
  companyLogo: string | null;
  location: string;
  type: string;
  salary: string | null;
  description: string;
  applyUrl: string | null;
  skills: string[];
  matchScore: number | null;
  skillsMatched: string[];
  skillsToImprove: string[];
}

interface ProfileSkill {
  id: string;
  name: string;
  category: string | null;
  proficiency: number;
  level: string | null;
  verified: boolean;
}

interface FitAnalysis {
  jobId: string;
  jobTitle: string;
  company: string;
  fitScore: number | null;
  matchedSkills: string[];
  missingSkills: string[];
  recommendations: string[];
}

interface GeneratedDocument {
  jobId: string;
  title: string;
  company: string;
  content: string;
}

interface OperationError {
  jobId: string | null;
  message: string;
}

interface ParsedJd {
  title: string;
  requiredSkills: string[];
  responsibilities: string[];
}

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

function clampPercent(value: unknown): number {
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric)) return 0;
  return Math.min(100, Math.max(0, Math.round(numeric)));
}

function toScore(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric)) return null;
  return Math.min(100, Math.max(0, Math.round(numeric)));
}

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
}

function normalizeJobs(value: unknown): CareerJob[] {
  if (!Array.isArray(value)) return [];
  const jobs: CareerJob[] = [];

  value.forEach((raw: any) => {
    const id = typeof raw?.id === 'string' ? raw.id : '';
    const title = typeof raw?.title === 'string' ? raw.title : '';
    if (!id || !title) return;

    const salary = raw?.salary ?? raw?.salaryRange ?? raw?.salary_range ?? null;
    const applyUrl = raw?.applyUrl ?? raw?.apply_url ?? null;

    jobs.push({
      id,
      title,
      company: typeof raw?.company === 'string' ? raw.company : '',
      companyLogo: typeof (raw?.companyLogo ?? raw?.company_logo) === 'string'
        ? raw.companyLogo ?? raw.company_logo
        : null,
      location: typeof raw?.location === 'string' ? raw.location : '',
      type: typeof raw?.type === 'string' ? raw.type : '',
      salary: typeof salary === 'string' && salary.trim() ? salary : null,
      description: typeof raw?.description === 'string' ? raw.description : '',
      applyUrl: typeof applyUrl === 'string' && applyUrl.trim() ? applyUrl : null,
      skills: toStringArray(raw?.skills),
      matchScore: toScore(raw?.matchScore ?? raw?.fitScore ?? raw?.fit_score),
      skillsMatched: toStringArray(raw?.skillsMatched ?? raw?.matchedSkills),
      skillsToImprove: toStringArray(raw?.skillsToImprove ?? raw?.missingSkills),
    });
  });

  return jobs;
}

function normalizeSkills(value: unknown): ProfileSkill[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((raw: any, index: number): ProfileSkill => ({
      id: typeof raw?.id === 'string' ? raw.id : `skill-${index}`,
      name: typeof raw?.name === 'string' ? raw.name : '',
      category: typeof raw?.category === 'string' ? raw.category : null,
      proficiency: clampPercent(raw?.proficiency),
      level: typeof raw?.level === 'string' ? raw.level : null,
      verified: Boolean(raw?.verified_via_assessment ?? raw?.verified),
    }))
    .filter((skill) => skill.name.length > 0);
}

function companyInitials(company: string): string {
  const parts = company.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '—';
  const first = parts[0]?.[0] ?? '';
  const second = parts.length > 1 ? parts[1]?.[0] ?? '' : '';
  return `${first}${second}`.toUpperCase() || '—';
}

const InlineError: React.FC<{
  title: string;
  message: string;
  onRetry?: () => void;
  onDismiss: () => void;
}> = ({ title, message, onRetry, onDismiss }) => (
  <div role="alert" className="rounded-md border border-danger/20 bg-danger-soft px-3 py-2.5">
    <div className="flex items-start gap-2">
      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-danger" strokeWidth={1.75} />
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold text-danger">{title}</p>
        <p className="mt-0.5 text-[11px] leading-relaxed text-danger/80">{message}</p>
        <div className="mt-1.5 flex items-center gap-3">
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="text-[11px] font-semibold text-danger underline-offset-2 hover:underline"
            >
              Retry
            </button>
          )}
          <button
            type="button"
            onClick={onDismiss}
            className="text-[11px] font-medium text-danger/70 hover:text-danger"
          >
            Dismiss
          </button>
        </div>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        className="-mr-1 -mt-1 shrink-0 rounded p-1 text-danger/60 transition-colors hover:bg-danger/10 hover:text-danger"
        aria-label="Dismiss error"
      >
        <X className="h-3 w-3" strokeWidth={2} />
      </button>
    </div>
  </div>
);

const JobPicker: React.FC<{
  heading: string;
  description: string;
  jobs: CareerJob[];
  busyId: string | null;
  actionLabel: string;
  busyLabel: string;
  onSelect: (job: CareerJob) => void;
}> = ({ heading, description, jobs, busyId, actionLabel, busyLabel, onSelect }) => (
  <section className="surface overflow-hidden lg:col-span-4">
    <div className="border-b border-line px-4 py-3">
      <h2 className="text-[13px] font-semibold text-ink">{heading}</h2>
      <p className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">{description}</p>
    </div>

    {jobs.length === 0 ? (
      <div className="px-4 py-6">
        <p className="text-[12px] text-ink-soft">No roles match this view.</p>
      </div>
    ) : (
      <ul className="max-h-[560px] divide-y divide-line overflow-y-auto">
        {jobs.map((job) => (
          <li key={job.id} className="px-4 py-3">
            <p className="truncate text-[12px] font-semibold text-ink">{job.title}</p>
            <p className="truncate text-[11px] text-ink-muted">
              {job.company || 'Company not listed'}
              {job.location ? ` · ${job.location}` : ''}
            </p>
            <div className="mt-2 flex items-center justify-between gap-2">
              {job.matchScore !== null ? (
                <span className="mono text-[10px] text-ink-muted">{job.matchScore}% fit</span>
              ) : (
                <span className="text-[10px] text-ink-muted">Not scored</span>
              )}
              <button
                type="button"
                onClick={() => onSelect(job)}
                disabled={busyId !== null}
                className="inline-flex h-7 items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 text-[11px] font-semibold text-ink transition-colors hover:bg-well disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busyId === job.id && (
                  <RefreshCw className="h-3 w-3 animate-spin" strokeWidth={1.75} />
                )}
                {busyId === job.id ? busyLabel : actionLabel}
              </button>
            </div>
          </li>
        ))}
      </ul>
    )}
  </section>
);

export const Career: React.FC = () => {
  const [jobs, setJobs] = useState<CareerJob[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [roadmap, setRoadmap] = useState<Roadmap | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [metrics, setMetrics] = useState<ProgressMetric | null>(null);
  const [skills, setSkills] = useState<ProfileSkill[]>([]);

  const [booting, setBooting] = useState(true);
  const [jobsBusy, setJobsBusy] = useState(false);
  const [jobsError, setJobsError] = useState<string | null>(null);
  const [readinessErrors, setReadinessErrors] = useState<Record<string, string>>({});
  const [readinessBusy, setReadinessBusy] = useState(false);
  const [roadmapError, setRoadmapError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<CareerTab>('Jobs');
  const [query, setQuery] = useState('');
  const [remoteOnly, setRemoteOnly] = useState(false);

  const [fitBusyId, setFitBusyId] = useState<string | null>(null);
  const [fitResult, setFitResult] = useState<FitAnalysis | null>(null);
  const [fitError, setFitError] = useState<OperationError | null>(null);

  const [tailorBusyId, setTailorBusyId] = useState<string | null>(null);
  const [tailorDoc, setTailorDoc] = useState<GeneratedDocument | null>(null);
  const [tailorError, setTailorError] = useState<OperationError | null>(null);

  const [interviewBusyId, setInterviewBusyId] = useState<string | null>(null);
  const [interviewDoc, setInterviewDoc] = useState<GeneratedDocument | null>(null);
  const [interviewError, setInterviewError] = useState<OperationError | null>(null);

  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle');

  const [isPasteJdOpen, setIsPasteJdOpen] = useState(false);
  const [rawJdText, setRawJdText] = useState('');
  const [jdRoleTitle, setJdRoleTitle] = useState('');
  const [parsingJd, setParsingJd] = useState(false);
  const [parsedJdResult, setParsedJdResult] = useState<ParsedJd | null>(null);
  const [jdError, setJdError] = useState<string | null>(null);

  const loadJobs = useCallback(async () => {
    setJobsBusy(true);
    setJobsError(null);
    try {
      const rows = await api.getJobs();
      setJobs(normalizeJobs(rows));
    } catch (err) {
      setJobsError(errorMessage(err, 'Could not load job matches.'));
    } finally {
      setJobsBusy(false);
    }
  }, []);

  const loadReadiness = useCallback(async () => {
    setReadinessBusy(true);
    const results = await Promise.allSettled([
      api.getProfile(),
      api.getProgressMetrics(),
      api.getProjects(),
      api.getSkills(),
    ]);
    const [profileResult, metricsResult, projectsResult, skillsResult] = results;
    const nextErrors: Record<string, string> = {};

    if (profileResult.status === 'fulfilled') setProfile(profileResult.value);
    else nextErrors.profile = errorMessage(profileResult.reason, 'Profile unavailable.');

    if (metricsResult.status === 'fulfilled') setMetrics(metricsResult.value);
    else nextErrors.metrics = errorMessage(metricsResult.reason, 'Progress unavailable.');

    if (projectsResult.status === 'fulfilled') setProjects(projectsResult.value || []);
    else nextErrors.projects = errorMessage(projectsResult.reason, 'Projects unavailable.');

    if (skillsResult.status === 'fulfilled') setSkills(normalizeSkills(skillsResult.value));
    else nextErrors.skills = errorMessage(skillsResult.reason, 'Skills unavailable.');

    setReadinessErrors(nextErrors);
    setReadinessBusy(false);
  }, []);

  const loadRoadmap = useCallback(async () => {
    setRoadmapError(null);
    try {
      setRoadmap(await api.getRoadmap());
    } catch (err) {
      setRoadmap(null);
      setRoadmapError(errorMessage(err, 'Roadmap unavailable.'));
    }
  }, []);

  const loadPage = useCallback(async () => {
    setBooting(true);

    const results = await Promise.allSettled([
      api.getJobs(),
      api.getProfile(),
      api.getRoadmap(),
      api.getProjects(),
      api.getProgressMetrics(),
      api.getSkills(),
    ]);

    const [jobsResult, profileResult, roadmapResult, projectsResult, metricsResult, skillsResult] = results;
    const nextReadinessErrors: Record<string, string> = {};

    setJobsError(null);
    setRoadmapError(null);
    setReadinessErrors({});

    if (jobsResult.status === 'fulfilled') setJobs(normalizeJobs(jobsResult.value));
    else setJobsError(errorMessage(jobsResult.reason, 'Could not load job matches.'));

    if (profileResult.status === 'fulfilled') setProfile(profileResult.value);
    else nextReadinessErrors.profile = errorMessage(profileResult.reason, 'Profile unavailable.');

    if (roadmapResult.status === 'fulfilled') setRoadmap(roadmapResult.value);
    else setRoadmapError(errorMessage(roadmapResult.reason, 'Roadmap unavailable.'));

    if (projectsResult.status === 'fulfilled') setProjects(projectsResult.value || []);
    else nextReadinessErrors.projects = errorMessage(projectsResult.reason, 'Projects unavailable.');

    if (metricsResult.status === 'fulfilled') setMetrics(metricsResult.value);
    else nextReadinessErrors.metrics = errorMessage(metricsResult.reason, 'Progress unavailable.');

    if (skillsResult.status === 'fulfilled') setSkills(normalizeSkills(skillsResult.value));
    else nextReadinessErrors.skills = errorMessage(skillsResult.reason, 'Skills unavailable.');

    setReadinessErrors(nextReadinessErrors);
    setBooting(false);
  }, []);

  useEffect(() => {
    void loadPage();
  }, [loadPage]);

  const closeJdModal = useCallback(() => {
    setIsPasteJdOpen(false);
    setParsedJdResult(null);
    setJdError(null);
    setParsingJd(false);
  }, []);

  useEffect(() => {
    if (!isPasteJdOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeJdModal();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isPasteJdOpen, closeJdModal]);

  const isInternship = (job: CareerJob) => /internship/i.test(job.type);
  const internshipCount = jobs.filter(isInternship).length;
  const jobsCount = jobs.length - internshipCount;
  const filteredJobs = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return jobs.filter((job) => {
      if (activeTab === 'Jobs' && isInternship(job)) return false;
      if (activeTab === 'Internships' && !isInternship(job)) return false;
      if (remoteOnly && !/remote/i.test(job.location) && !/remote/i.test(job.type)) return false;
      if (!needle) return true;
      return [
        job.title,
        job.company,
        job.location,
        job.type,
        ...job.skills,
        ...job.skillsMatched,
        ...job.skillsToImprove,
      ]
        .join(' ')
        .toLowerCase()
        .includes(needle);
    });
  }, [jobs, activeTab, remoteOnly, query]);

  const nextTasks = useMemo(() => {
    const modules = roadmap?.modules ?? [];
    const tasks: Array<{ id: string; title: string; module: string }> = [];
    modules.forEach((module) => {
      (module.tasks ?? []).forEach((task) => {
        if (!task.completed) {
          tasks.push({ id: task.id, title: task.title, module: module.title });
        }
      });
    });
    return tasks.slice(0, 3);
  }, [roadmap]);

  const handleAnalyzeJob = async (job: CareerJob) => {
    setFitBusyId(job.id);
    setFitError(null);
    setFitResult(null);
    try {
      const raw: any = await api.analyzeJobFit(job.id);
      setFitResult({
        jobId: job.id,
        jobTitle: typeof raw?.jobTitle === 'string' ? raw.jobTitle : job.title,
        company: typeof raw?.company === 'string' ? raw.company : job.company,
        fitScore: toScore(raw?.fitScore ?? raw?.matchScore),
        matchedSkills: toStringArray(raw?.matchedSkills ?? job.skillsMatched),
        missingSkills: toStringArray(raw?.missingSkills ?? job.skillsToImprove),
        recommendations: toStringArray(raw?.recommendations),
      });
    } catch (err) {
      setFitError({
        jobId: job.id,
        message: errorMessage(err, 'The server could not evaluate this role.'),
      });
    } finally {
      setFitBusyId(null);
    }
  };

  const handleTailorApplication = async (job: CareerJob) => {
    setTailorBusyId(job.id);
    setTailorError(null);
    setTailorDoc(null);
    setCopyState('idle');
    try {
      const raw: any = await api.tailorResume({
        job_id: job.id,
        job_description: job.description || undefined,
      });
      const content = raw?.tailored_content ?? raw?.tailoredContent;
      if (typeof content !== 'string' || !content.trim()) {
        throw new Error('The server returned no draft content.');
      }
      setTailorDoc({
        jobId: job.id,
        title: job.title,
        company: job.company,
        content,
      });
    } catch (err) {
      setTailorError({
        jobId: job.id,
        message: errorMessage(err, 'The tailored draft could not be generated.'),
      });
    } finally {
      setTailorBusyId(null);
    }
  };

  const handlePrepareInterview = async (job: CareerJob) => {
    setInterviewBusyId(job.id);
    setInterviewError(null);
    setInterviewDoc(null);
    setCopyState('idle');
    try {
      const raw: any = await api.interviewPrep({
        job_id: job.id,
        job_title: job.title,
        topics: job.skills.length > 0 ? job.skills : undefined,
      });
      const content = raw?.prep_guide ?? raw?.prepGuide;
      if (typeof content !== 'string' || !content.trim()) {
        throw new Error('The server returned no interview guide.');
      }
      setInterviewDoc({
        jobId: job.id,
        title: job.title,
        company: job.company,
        content,
      });
    } catch (err) {
      setInterviewError({
        jobId: job.id,
        message: errorMessage(err, 'The interview guide could not be generated.'),
      });
    } finally {
      setInterviewBusyId(null);
    }
  };

  const handleCopyDocument = async (content: string) => {
    if (!navigator.clipboard) {
      setCopyState('error');
      return;
    }
    try {
      await navigator.clipboard.writeText(content);
      setCopyState('copied');
    } catch {
      setCopyState('error');
    }
  };

  const handleParseJd = async () => {
    if (!rawJdText.trim() || parsingJd) return;
    setParsingJd(true);
    setJdError(null);
    try {
      const raw: any = await api.parseJD({
        job_description: rawJdText.trim(),
        target_role: jdRoleTitle.trim() || undefined,
      });
      setParsedJdResult({
        title: typeof raw?.title === 'string' ? raw.title : '',
        requiredSkills: toStringArray(raw?.required_skills ?? raw?.requiredSkills),
        responsibilities: toStringArray(
          raw?.key_responsibilities ?? raw?.keyResponsibilities
        ),
      });
    } catch (err) {
      setJdError(errorMessage(err, 'The job description could not be analysed.'));
    } finally {
      setParsingJd(false);
    }
  };

  if (booting) {
    return (
      <div className="space-y-5">
        <div className="space-y-2">
          <Skeleton className="h-7 w-40" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <Skeleton className="h-[74px]" />
        <div className="grid gap-5 lg:grid-cols-12">
          <Skeleton className="h-[420px] lg:col-span-8" />
          <Skeleton className="h-[360px] lg:col-span-4" />
        </div>
      </div>
    );
  }

  const isListTab = activeTab === 'Jobs' || activeTab === 'Internships';
  const countsKnown = !jobsError && !readinessErrors.projects;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Career"
        subtitle="Server-matched roles, fit analysis and application drafts built from your profile, roadmap and verified skills."
        badge={
          countsKnown
            ? `${jobs.length} ${jobs.length === 1 ? 'role' : 'roles'} · ${projects.length} ${
                projects.length === 1 ? 'project' : 'projects'
              }`
            : undefined
        }
        actions={
          <button
            type="button"
            onClick={() => setIsPasteJdOpen(true)}
            className="btn-secondary"
          >
            <FileText className="h-3.5 w-3.5" strokeWidth={1.75} />
            Paste job description
          </button>
        }
      />

      <section className="surface overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-line bg-well text-accent">
              <Target className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <div className="min-w-0">
              <p className="text-[12px] font-semibold text-ink">Job match agent</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-ink-soft">
                Match scores are computed by the server against your verified skills.
                Refresh to re-score the current listings.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadJobs()}
            disabled={jobsBusy}
            className="btn-primary shrink-0"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${jobsBusy ? 'animate-spin' : ''}`}
              strokeWidth={1.75}
            />
            {jobsBusy ? 'Refreshing…' : 'Refresh matches'}
          </button>
        </div>

        <div
          role="group"
          aria-label="Career workspace"
          className="flex items-center gap-1 overflow-x-auto border-b border-line px-2"
        >
          {TABS.map((tab) => {
            const active = activeTab === tab;
            const count = tab === 'Jobs' ? jobsCount : tab === 'Internships' ? internshipCount : null;
            return (
              <button
                key={tab}
                type="button"
                aria-pressed={active}
                onClick={() => setActiveTab(tab)}
                className={`-mb-px shrink-0 border-b-2 px-3 py-2.5 text-[12px] font-semibold transition-colors ${
                  active
                    ? 'border-accent text-accent'
                    : 'border-transparent text-ink-muted hover:text-ink'
                }`}
              >
                {tab}
                {count !== null && (
                  <span className="mono ml-1.5 text-[10px] font-medium text-ink-muted">
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-3 px-3 py-3 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
              strokeWidth={1.75}
            />
            <input
              id="career-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search role, company, location or skill"
              aria-label="Search roles"
              className="field-input"
              style={{ paddingLeft: 34 }}
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setRemoteOnly((value) => !value)}
              aria-pressed={remoteOnly}
              className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-[12px] font-medium transition-colors ${
                remoteOnly
                  ? 'border-accent/40 bg-accent-soft text-accent-ink'
                  : 'border-line bg-surface text-ink-soft hover:bg-well'
              }`}
            >
              <MapPin className="h-3.5 w-3.5" strokeWidth={1.75} />
              Remote only
            </button>
            <span className="mono shrink-0 text-[11px] text-ink-muted">
              {filteredJobs.length} shown
            </span>
          </div>
        </div>
      </section>

      <div className="grid items-start gap-5 lg:grid-cols-12">
        <div
          className={`space-y-4 ${isListTab ? 'lg:col-span-8' : 'lg:col-span-12'}`}
        >
          {isListTab && (
            <>
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-[13px] font-semibold text-ink">
                  {activeTab === 'Jobs' ? 'Open roles' : 'Internships'}
                </h2>
                <Link
                  to="/roadmap"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-accent hover:text-accent-hover"
                >
                  Review roadmap
                  <ArrowRight className="h-3 w-3" strokeWidth={1.75} />
                </Link>
              </div>

              {jobsError ? (
                <ErrorState
                  title="Job matches unavailable"
                  message={jobsError}
                  onRetry={loadJobs}
                />
              ) : jobs.length === 0 ? (
                <EmptyState
                  title="No job matches yet"
                  description="Roles appear here once the server has listings to score against your verified skills."
                  figure="basket"
                  action={
                    <button
                      type="button"
                      onClick={() => void loadJobs()}
                      disabled={jobsBusy}
                      className="btn-secondary"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${jobsBusy ? 'animate-spin' : ''}`}
                        strokeWidth={1.75}
                      />
                      Refresh matches
                    </button>
                  }
                />
              ) : filteredJobs.length === 0 ? (
                <EmptyState
                  title="No roles match this view"
                  description="Clear the search or the remote filter to see the full list again."
                  figure="query"
                  compact
                  action={
                    <button
                      type="button"
                      onClick={() => {
                        setQuery('');
                        setRemoteOnly(false);
                      }}
                      className="btn-secondary"
                    >
                      Clear filters
                    </button>
                  }
                />
              ) : (
                <ul className="space-y-4">
                  {filteredJobs.map((job) => (
                    <li key={job.id}>
                      <article className="surface overflow-hidden">
                        <div className="p-5">
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex min-w-0 items-start gap-3">
                              <span
                                className="grid h-10 w-10 shrink-0 place-items-center rounded-md border border-line bg-well text-[12px] font-semibold text-ink-soft"
                                aria-hidden="true"
                              >
                                {companyInitials(job.company)}
                              </span>
                              <div className="min-w-0">
                                <h3 className="text-[15px] font-semibold leading-snug text-ink">
                                  {job.title}
                                </h3>
                                <p className="mt-0.5 text-[12px] font-medium text-ink-soft">
                                  {job.company || 'Company not listed'}
                                </p>
                                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-muted">
                                  {job.location && (
                                    <span className="inline-flex items-center gap-1">
                                      <MapPin className="h-3 w-3" strokeWidth={1.75} />
                                      {job.location}
                                    </span>
                                  )}
                                  {job.type && <span>{job.type}</span>}
                                  {job.salary && <span className="mono">{job.salary}</span>}
                                </div>
                              </div>
                            </div>

                            {job.matchScore !== null ? (
                              <span
                                className="badge badge-accent shrink-0"
                                aria-label={`Match score ${job.matchScore} percent`}
                              >
                                <span className="mono">{job.matchScore}%</span>
                                fit
                              </span>
                            ) : (
                              <span className="badge shrink-0">Not scored</span>
                            )}
                          </div>

                          {job.description && (
                            <p className="mt-3 line-clamp-3 text-[12px] leading-relaxed text-ink-soft">
                              {job.description}
                            </p>
                          )}

                          {(job.skillsMatched.length > 0 || job.skillsToImprove.length > 0) && (
                            <div className="mt-3 space-y-2 border-t border-line pt-3">
                              {job.skillsMatched.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-[10px] font-medium text-ink-muted">
                                    Matched
                                  </span>
                                  {job.skillsMatched.slice(0, 6).map((skill) => (
                                    <span key={skill} className="badge badge-success">
                                      {skill}
                                    </span>
                                  ))}
                                  {job.skillsMatched.length > 6 && (
                                    <span className="text-[10px] text-ink-muted">
                                      +{job.skillsMatched.length - 6}
                                    </span>
                                  )}
                                </div>
                              )}
                              {job.skillsToImprove.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-[10px] font-medium text-ink-muted">Gaps</span>
                                  {job.skillsToImprove.slice(0, 6).map((skill) => (
                                    <span key={skill} className="badge badge-warning">
                                      {skill}
                                    </span>
                                  ))}
                                  {job.skillsToImprove.length > 6 && (
                                    <span className="text-[10px] text-ink-muted">
                                      +{job.skillsToImprove.length - 6}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-3">
                          <div className="flex flex-wrap items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleAnalyzeJob(job)}
                              disabled={fitBusyId !== null}
                              className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[12px] font-semibold text-ink-soft transition-colors hover:bg-well hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {fitBusyId === job.id ? (
                                <RefreshCw className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
                              ) : (
                                <Target className="h-3.5 w-3.5" strokeWidth={1.75} />
                              )}
                              {fitBusyId === job.id ? 'Analysing…' : 'Fit analysis'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setActiveTab('Resume');
                                void handleTailorApplication(job);
                              }}
                              disabled={tailorBusyId !== null}
                              className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[12px] font-semibold text-ink-soft transition-colors hover:bg-well hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <FileText className="h-3.5 w-3.5" strokeWidth={1.75} />
                              Tailor application
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setActiveTab('Interview prep');
                                void handlePrepareInterview(job);
                              }}
                              disabled={interviewBusyId !== null}
                              className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[12px] font-semibold text-ink-soft transition-colors hover:bg-well hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <Briefcase className="h-3.5 w-3.5" strokeWidth={1.75} />
                              Interview prep
                            </button>
                          </div>

                          {job.applyUrl && (
                            <a
                              href={job.applyUrl}
                              target="_blank"
                              rel="noreferrer"
                              aria-label={`View ${job.title} at ${job.company || 'the company'} (opens in a new tab)`}
                              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-surface px-3 text-[12px] font-semibold text-ink transition-colors hover:bg-well"
                            >
                              View posting
                              <ExternalLink className="h-3 w-3" strokeWidth={1.75} />
                            </a>
                          )}
                        </div>

                        {fitResult && fitResult.jobId === job.id && (
                          <div className="border-t border-line bg-well/40 px-5 py-4">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="text-[10px] font-medium text-ink-muted">Fit analysis</p>
                                <p className="mt-0.5 text-[13px] font-semibold text-ink">
                                  {fitResult.fitScore !== null
                                    ? `${fitResult.fitScore}% match`
                                    : 'Score not returned'}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => setFitResult(null)}
                                className="btn-icon -mr-2 -mt-2"
                                aria-label="Close fit analysis"
                              >
                                <X className="h-4 w-4" strokeWidth={1.75} />
                              </button>
                            </div>

                            <div className="mt-2 space-y-2">
                              {fitResult.matchedSkills.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-[10px] font-medium text-ink-muted">
                                    Matched
                                  </span>
                                  {fitResult.matchedSkills.map((skill) => (
                                    <span key={skill} className="badge badge-success">
                                      {skill}
                                    </span>
                                  ))}
                                </div>
                              )}
                              {fitResult.missingSkills.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-[10px] font-medium text-ink-muted">Gaps</span>
                                  {fitResult.missingSkills.map((skill) => (
                                    <span key={skill} className="badge badge-warning">
                                      {skill}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>

                            {fitResult.recommendations.length > 0 && (
                              <div className="mt-3 border-t border-line pt-3">
                                <p className="text-[10px] font-medium text-ink-muted">
                                  Recommendations
                                </p>
                                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11px] leading-relaxed text-ink-soft">
                                  {fitResult.recommendations.map((item) => (
                                    <li key={item}>{item}</li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </div>
                        )}

                        {fitError && fitError.jobId === job.id && (
                          <div className="border-t border-line px-5 py-3">
                            <InlineError
                              title="Fit analysis failed"
                              message={fitError.message}
                              onRetry={() => void handleAnalyzeJob(job)}
                              onDismiss={() => setFitError(null)}
                            />
                          </div>
                        )}
                      </article>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}

          {!isListTab && jobsError && (
            <ErrorState
              title="Job matches unavailable"
              message={jobsError}
              onRetry={loadJobs}
            />
          )}

          {!isListTab && !jobsError && jobs.length === 0 && (
            <EmptyState
              title="No job matches yet"
              description="Roles appear here once the server has listings to score against your verified skills."
              figure="basket"
              action={
                <button
                  type="button"
                  onClick={() => void loadJobs()}
                  disabled={jobsBusy}
                  className="btn-secondary"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${jobsBusy ? 'animate-spin' : ''}`}
                    strokeWidth={1.75}
                  />
                  Refresh matches
                </button>
              }
            />
          )}

          {!isListTab && !jobsError && jobs.length > 0 && activeTab === 'Resume' && (
            <div className="grid items-start gap-5 lg:grid-cols-12">
              <JobPicker
                heading="Application drafts"
                description="Pick a posting. The draft is generated from its description and your saved profile."
                jobs={filteredJobs}
                busyId={tailorBusyId}
                actionLabel="Draft"
                busyLabel="Drafting…"
                onSelect={(job) => void handleTailorApplication(job)}
              />

              <section className="surface overflow-hidden lg:col-span-8">
                <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
                  <div className="min-w-0">
                    <h2 className="text-[13px] font-semibold text-ink">Tailored application</h2>
                    <p className="mt-0.5 truncate text-[11px] text-ink-muted">
                      {tailorDoc
                        ? `${tailorDoc.title} · ${tailorDoc.company || 'Company not listed'}`
                        : 'Select a role to generate a draft.'}
                    </p>
                  </div>
                  {tailorDoc && (
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleCopyDocument(tailorDoc.content)}
                        className="btn-secondary"
                      >
                        {copyState === 'copied' ? (
                          <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
                        ) : (
                          <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
                        )}
                        {copyState === 'copied' ? 'Copied' : 'Copy'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTailorDoc(null);
                          setCopyState('idle');
                        }}
                        className="btn-icon"
                        aria-label="Close draft"
                      >
                        <X className="h-4 w-4" strokeWidth={1.75} />
                      </button>
                    </div>
                  )}
                </div>

                <div className="p-5">
                  {copyState === 'error' && (
                    <p role="status" className="mb-3 text-[11px] text-danger">
                      Clipboard access is unavailable. Select the text to copy it manually.
                    </p>
                  )}

                  {tailorError ? (
                    <InlineError
                      title="Draft not generated"
                      message={tailorError.message}
                      onRetry={() => {
                        const job = jobs.find((candidate) => candidate.id === tailorError.jobId);
                        if (job) void handleTailorApplication(job);
                      }}
                      onDismiss={() => setTailorError(null)}
                    />
                  ) : tailorBusyId ? (
                    <div className="space-y-2">
                      <Skeleton className="h-4 w-40" />
                      <Skeleton className="h-3 w-full" />
                      <Skeleton className="h-3 w-11/12" />
                      <Skeleton className="h-3 w-4/5" />
                      <Skeleton className="mt-4 h-3 w-1/3" />
                      <Skeleton className="h-3 w-full" />
                      <Skeleton className="h-3 w-10/12" />
                    </div>
                  ) : tailorDoc ? (
                    <div className="max-h-[560px] overflow-y-auto rounded-md border border-line bg-canvas/60 p-4">
                      <DocumentBody content={tailorDoc.content} />
                    </div>
                  ) : (
                    <EmptyState
                      title="No draft selected"
                      description="Choose a role on the left to generate bullet points and a cover letter from the real job description."
                      figure="query"
                      compact
                    />
                  )}
                </div>
              </section>
            </div>
          )}

          {!isListTab && !jobsError && jobs.length > 0 && activeTab === 'Interview prep' && (
            <div className="grid items-start gap-5 lg:grid-cols-12">
              <JobPicker
                heading="Interview guides"
                description="Pick a posting. The guide is generated for that role and its listed skills."
                jobs={filteredJobs}
                busyId={interviewBusyId}
                actionLabel="Prepare"
                busyLabel="Preparing…"
                onSelect={(job) => void handlePrepareInterview(job)}
              />

              <section className="surface overflow-hidden lg:col-span-8">
                <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
                  <div className="min-w-0">
                    <h2 className="text-[13px] font-semibold text-ink">Interview guide</h2>
                    <p className="mt-0.5 truncate text-[11px] text-ink-muted">
                      {interviewDoc
                        ? `${interviewDoc.title} · ${interviewDoc.company || 'Company not listed'}`
                        : 'Select a role to generate questions and rubrics.'}
                    </p>
                  </div>
                  {interviewDoc && (
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleCopyDocument(interviewDoc.content)}
                        className="btn-secondary"
                      >
                        {copyState === 'copied' ? (
                          <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
                        ) : (
                          <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
                        )}
                        {copyState === 'copied' ? 'Copied' : 'Copy'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setInterviewDoc(null);
                          setCopyState('idle');
                        }}
                        className="btn-icon"
                        aria-label="Close interview guide"
                      >
                        <X className="h-4 w-4" strokeWidth={1.75} />
                      </button>
                    </div>
                  )}
                </div>

                <div className="p-5">
                  {copyState === 'error' && (
                    <p role="status" className="mb-3 text-[11px] text-danger">
                      Clipboard access is unavailable. Select the text to copy it manually.
                    </p>
                  )}

                  {interviewError ? (
                    <InlineError
                      title="Guide not generated"
                      message={interviewError.message}
                      onRetry={() => {
                        const job = jobs.find((candidate) => candidate.id === interviewError.jobId);
                        if (job) void handlePrepareInterview(job);
                      }}
                      onDismiss={() => setInterviewError(null)}
                    />
                  ) : interviewBusyId ? (
                    <div className="space-y-2">
                      <Skeleton className="h-4 w-44" />
                      <Skeleton className="h-3 w-full" />
                      <Skeleton className="h-3 w-11/12" />
                      <Skeleton className="h-3 w-4/5" />
                      <Skeleton className="mt-4 h-3 w-1/3" />
                      <Skeleton className="h-3 w-full" />
                      <Skeleton className="h-3 w-10/12" />
                    </div>
                  ) : interviewDoc ? (
                    <div className="max-h-[560px] overflow-y-auto rounded-md border border-line bg-canvas/60 p-4">
                      <DocumentBody content={interviewDoc.content} />
                    </div>
                  ) : (
                    <EmptyState
                      title="No guide selected"
                      description="Choose a role on the left to generate technical and behavioural questions with answer strategies."
                      figure="query"
                      compact
                    />
                  )}
                </div>
              </section>
            </div>
          )}
        </div>

        {isListTab && (
          <aside className="space-y-4 lg:col-span-4">
            <section className="surface" aria-busy={readinessBusy}>
              <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
                <h2 className="text-[13px] font-semibold text-ink">Career readiness</h2>
                <span className="inline-flex items-center gap-1.5 text-[11px] text-ink-muted">
                  {readinessBusy && (
                    <RefreshCw className="h-3 w-3 animate-spin" strokeWidth={1.75} />
                  )}
                  {readinessBusy
                    ? 'Refreshing…'
                    : readinessErrors.skills
                      ? '—'
                      : `${skills.length} ${skills.length === 1 ? 'skill' : 'skills'}`}
                </span>
              </div>

              <div className="space-y-4 p-4">
                {readinessErrors.profile ? (
                  <ErrorState
                    title="Profile unavailable"
                    message={readinessErrors.profile}
                    onRetry={loadReadiness}
                    compact
                  />
                ) : (
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-[11px] text-ink-muted">Target role</span>
                    <span className="text-right text-[12px] font-semibold text-ink">
                      {profile?.goal || profile?.targetRole || '—'}
                    </span>
                  </div>
                )}

                {readinessErrors.metrics ? (
                  <ErrorState
                    title="Roadmap progress unavailable"
                    message={readinessErrors.metrics}
                    onRetry={loadReadiness}
                    compact
                  />
                ) : (
                  <div>
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-[11px] text-ink-muted">Roadmap complete</span>
                      <span className="mono text-[13px] font-semibold text-ink">
                        {metrics ? `${Math.round(metrics.roadmapPercentage)}%` : '—'}
                      </span>
                    </div>
                    <div className="progress-track mt-1.5">
                      <div
                        className="progress-fill"
                        style={{
                          width: `${clampPercent(metrics?.roadmapPercentage)}%`,
                        }}
                      />
                    </div>
                  </div>
                )}

                <dl className="grid grid-cols-3 gap-2 border-t border-line pt-3 text-center">
                  <div>
                    <dt className="text-[10px] text-ink-muted">Skills</dt>
                    <dd className="mono mt-0.5 text-[15px] font-semibold text-ink">
                      {readinessErrors.skills ? '—' : skills.length}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] text-ink-muted">Projects</dt>
                    <dd className="mono mt-0.5 text-[15px] font-semibold text-ink">
                      {readinessErrors.projects ? '—' : projects.length}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] text-ink-muted">Roles</dt>
                    <dd className="mono mt-0.5 text-[15px] font-semibold text-ink">
                      {jobsError ? '—' : jobs.length}
                    </dd>
                  </div>
                </dl>

                <div className="border-t border-line pt-3">
                  <p className="text-[11px] font-medium text-ink-muted">Top skills</p>
                  {readinessErrors.skills ? (
                    <div className="mt-2">
                      <ErrorState
                        title="Skills unavailable"
                        message={readinessErrors.skills}
                        onRetry={loadReadiness}
                        compact
                      />
                    </div>
                  ) : skills.length === 0 ? (
                    <p className="mt-1 text-[12px] leading-relaxed text-ink-soft">
                      No verified skills on file yet. Add skills or complete an
                      assessment to populate this panel.
                    </p>
                  ) : (
                    <ul className="mt-2 space-y-2.5">
                      {skills.slice(0, 4).map((skill) => (
                        <li key={skill.id}>
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-[12px] font-medium text-ink">
                              {skill.name}
                            </span>
                            <span className="mono shrink-0 text-[10px] text-ink-muted">
                              {skill.proficiency}%
                            </span>
                          </div>
                          <div className="progress-track mt-1">
                            <div
                              className="progress-fill"
                              style={{ width: `${skill.proficiency}%` }}
                            />
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {readinessErrors.projects && (
                  <ErrorState
                    title="Projects unavailable"
                    message={readinessErrors.projects}
                    onRetry={loadReadiness}
                    compact
                  />
                )}
              </div>
            </section>

            <section className="surface">
              <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
                <h2 className="text-[13px] font-semibold text-ink">Next steps</h2>
                <Link
                  to="/roadmap"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-accent hover:text-accent-hover"
                >
                  Open roadmap
                  <ArrowRight className="h-3 w-3" strokeWidth={1.75} />
                </Link>
              </div>

              <div className="p-4">
                {roadmapError ? (
                  <ErrorState
                    title="Roadmap unavailable"
                    message={roadmapError}
                    onRetry={loadRoadmap}
                    compact
                  />
                ) : nextTasks.length > 0 ? (
                  <ol className="space-y-3">
                    {nextTasks.map((task, index) => (
                      <li key={task.id} className="flex items-start gap-2.5">
                        <span className="mono mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border border-line bg-well text-[10px] text-ink-soft">
                          {index + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="text-[12px] font-medium leading-snug text-ink">
                            {task.title}
                          </p>
                          <p className="mt-0.5 text-[11px] text-ink-muted">{task.module}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="text-[12px] leading-relaxed text-ink-soft">
                    {roadmap
                      ? 'No incomplete tasks on your active roadmap.'
                      : 'No active roadmap yet. Create one to see the next concrete step.'}
                  </p>
                )}
              </div>
            </section>
          </aside>
        )}
      </div>

      {isPasteJdOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/35 px-4 py-[6vh] animate-fade-in"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeJdModal();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Analyse a job description"
            className="w-full max-w-2xl overflow-hidden rounded-lg border border-line bg-surface shadow-[var(--shadow-overlay)] animate-scale-in"
          >
            <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
              <div>
                <h2 className="text-[16px] font-semibold text-ink">Paste a job description</h2>
                <p className="mt-0.5 max-w-md text-[12px] leading-relaxed text-ink-soft">
                  Extracts the role title, required skills and responsibilities. This
                  does not change your roadmap.
                </p>
              </div>
              <button
                type="button"
                onClick={closeJdModal}
                className="btn-icon"
                aria-label="Close"
              >
                <X className="h-[18px] w-[18px]" strokeWidth={1.75} />
              </button>
            </div>

            <div className="space-y-4 p-5">
              {jdError && (
                <InlineError
                  title="Analysis failed"
                  message={jdError}
                  onRetry={() => void handleParseJd()}
                  onDismiss={() => setJdError(null)}
                />
              )}

              {!parsedJdResult ? (
                <>
                  <div>
                    <label htmlFor="jd-role" className="field-label">
                      Target role <span className="font-normal text-ink-muted">(optional)</span>
                    </label>
                    <input
                      id="jd-role"
                      type="text"
                      value={jdRoleTitle}
                      onChange={(event) => setJdRoleTitle(event.target.value)}
                      placeholder="e.g. AI platform engineer"
                      className="field-input"
                    />
                  </div>

                  <div>
                    <label htmlFor="jd-body" className="field-label">
                      Job description
                    </label>
                    <textarea
                      id="jd-body"
                      rows={8}
                      value={rawJdText}
                      onChange={(event) => setRawJdText(event.target.value)}
                      placeholder="Paste the full posting, requirements or responsibilities here."
                      className="field-textarea resize-y"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4">
                    <button type="button" onClick={closeJdModal} className="btn-ghost">
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleParseJd()}
                      disabled={parsingJd || !rawJdText.trim()}
                      className="btn-primary"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${parsingJd ? 'animate-spin' : ''}`}
                        strokeWidth={1.75}
                      />
                      {parsingJd ? 'Analysing…' : 'Analyse description'}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="rounded-md border border-line bg-well/50 px-4 py-3">
                    <p className="text-[10px] font-medium text-ink-muted">Extracted role</p>
                    <h3 className="mt-0.5 text-[15px] font-semibold text-ink">
                      {parsedJdResult.title || 'Job description analysed'}
                    </h3>
                  </div>

                  {parsedJdResult.requiredSkills.length > 0 || parsedJdResult.responsibilities.length > 0 ? (
                    <div className="space-y-4">
                      {parsedJdResult.requiredSkills.length > 0 && (
                        <div>
                          <p className="text-[11px] font-medium text-ink-muted">Required skills</p>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {parsedJdResult.requiredSkills.map((skill) => (
                              <span key={skill} className="badge">
                                {skill}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {parsedJdResult.responsibilities.length > 0 && (
                        <div>
                          <p className="text-[11px] font-medium text-ink-muted">
                            Key responsibilities
                          </p>
                          <ul className="mt-1 list-disc space-y-1 pl-4 text-[12px] leading-relaxed text-ink-soft">
                            {parsedJdResult.responsibilities.map((item) => (
                              <li key={item}>{item}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-[12px] leading-relaxed text-ink-soft">
                      The server returned no structured requirements for this description.
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4">
                    <button
                      type="button"
                      onClick={() => {
                        setParsedJdResult(null);
                        setJdError(null);
                      }}
                      className="btn-secondary"
                    >
                      Analyse another
                    </button>
                    <button type="button" onClick={closeJdModal} className="btn-primary">
                      Close
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
