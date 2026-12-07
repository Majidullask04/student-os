import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Cpu,
  ExternalLink,
  Loader2,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { GithubIcon } from '../components/ui/BrandIcons';
import { api } from '../services/api';
import type { Project } from '../types';
import { PageHeader } from '../components/ui/PageHeader';
import { Skeleton } from '../components/ui/Skeleton';
import { ErrorState } from '../components/ui/ErrorState';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { useToast } from '../components/ui/Toast';

type ProjectStatus = Project['status'];
type ProjectTab = 'All' | ProjectStatus;

interface ApiMilestone {
  id?: string;
  title?: string;
  isCompleted?: boolean;
  is_completed?: boolean;
}

interface ApiProject extends Omit<Partial<Project>, 'milestones'> {
  technologies?: string[] | null;
  github_url?: string | null;
  live_url?: string | null;
  milestones?: Array<string | ApiMilestone> | null;
}

interface NormalizedMilestone {
  id?: string;
  title: string;
  completed: boolean;
}

interface NormalizedProject extends Omit<Project, 'milestones'> {
  technologies: string[];
  milestones: NormalizedMilestone[];
}

interface BlueprintMilestone {
  title?: string;
  description?: string;
  tasks?: string[];
  step?: number;
}

interface ProjectBlueprint {
  title?: string;
  description?: string;
  role?: string;
  difficulty?: string;
  techStack?: string[];
  technologies?: string[];
  milestones?: Array<string | BlueprintMilestone>;
  architectureOverview?: string;
  architecture_overview?: string;
  estimatedHours?: number;
  starterBoilerplate?: string;
}

const TABS: Array<{ key: ProjectTab; label: string }> = [
  { key: 'All', label: 'All' },
  { key: 'In Progress', label: 'In progress' },
  { key: 'Completed', label: 'Completed' },
  { key: 'Idea', label: 'Ideas' },
];

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

function normalizeStatus(value?: string): ProjectStatus {
  const status = (value || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (status === 'completed') return 'Completed';
  if (status === 'planning' || status === 'idea' || status === 'backlog') {
    return 'Idea';
  }
  return 'In Progress';
}

function normalizeDifficulty(value?: string): Project['difficulty'] {
  const difficulty = (value || '').toLowerCase();
  if (difficulty.includes('beginner')) return 'Beginner Friendly';
  if (difficulty.includes('advanced')) return 'Advanced';
  return 'Intermediate';
}

function clampProgress(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value)));
}

function normalizeProject(raw: ApiProject, index: number): NormalizedProject {
  const status = normalizeStatus(raw.status);
  const techValues = [
    ...(Array.isArray(raw.techStack) ? raw.techStack : []),
    ...(Array.isArray(raw.technologies) ? raw.technologies : []),
  ];
  const techStack = Array.from(
    new Set(
      techValues.filter(
        (tech): tech is string => typeof tech === 'string' && tech.trim().length > 0
      )
    )
  );
  const milestones: NormalizedMilestone[] = (
    Array.isArray(raw.milestones) ? raw.milestones : []
  ).map((milestone, milestoneIndex) => {
    if (typeof milestone === 'string') {
      return { title: milestone, completed: false };
    }
    return {
      id: milestone.id,
      title: milestone.title || `Milestone ${milestoneIndex + 1}`,
      completed: Boolean(milestone.isCompleted ?? milestone.is_completed),
    };
  });
  const milestoneProgress = milestones.length
    ? (milestones.filter((milestone) => milestone.completed).length /
        milestones.length) *
      100
    : 0;
  const rawProgress =
    typeof raw.progress === 'number' ? raw.progress : milestoneProgress;

  return {
    id: String(raw.id || `project-${index}`),
    title: raw.title || 'Untitled project',
    description: raw.description || '',
    techStack,
    technologies: techStack,
    milestones,
    status,
    progress: status === 'Completed' ? 100 : clampProgress(rawProgress),
    githubUrl: raw.githubUrl || raw.github_url || undefined,
    liveUrl: raw.liveUrl || raw.live_url || undefined,
    difficulty: normalizeDifficulty(raw.difficulty),
    category: raw.category || '',
    createdAt: raw.createdAt,
    thumbnailUrl: raw.thumbnailUrl,
  };
}

function statusBadgeClass(status: ProjectStatus): string {
  if (status === 'Completed') return 'badge badge-success';
  if (status === 'In Progress') return 'badge badge-accent';
  return 'badge';
}

function formatDate(value?: string): string {
  if (!value) return '';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

function isGithubRepoInput(value: string): boolean {
  const trimmed = value.trim();
  if (/^[\w.-]+\/[\w.-]+$/.test(trimmed)) return true;
  return /^https?:\/\/(www\.)?github\.com\/[\w.-]+\/[\w.-]+\/?$/.test(trimmed);
}

function githubRepoUrl(value: string): string {
  const trimmed = value.trim().replace(/\/+$/, '').replace(/\.git$/, '');
  return /^https?:\/\//.test(trimmed) ? trimmed : `https://github.com/${trimmed}`;
}

function githubRepoName(value: string): string {
  const parts = value
    .trim()
    .replace(/\/+$/, '')
    .replace(/\.git$/, '')
    .split('/')
    .filter(Boolean);
  return parts[parts.length - 1] || 'repository';
}

interface ProjectPayloadInput {
  title: string;
  description: string;
  technologies: string[];
  difficulty: Project['difficulty'];
  status: ProjectStatus;
  githubUrl?: string;
  liveUrl?: string;
}

/**
 * The API speaks snake_case for URLs and calls the stack `technologies`, while
 * the shared Project type uses camelCase and `techStack`. Send both shapes so
 * the response is correct regardless of which side of the contract is strict.
 */
function projectPayload(input: ProjectPayloadInput): Partial<Project> {
  const payload: Record<string, unknown> = {
    title: input.title,
    description: input.description,
    difficulty: input.difficulty,
    status: input.status,
    techStack: input.technologies,
    technologies: input.technologies,
    githubUrl: input.githubUrl,
    github_url: input.githubUrl,
    liveUrl: input.liveUrl,
    live_url: input.liveUrl,
  };
  return payload as Partial<Project>;
}

const StatCard: React.FC<{
  label: string;
  value: string;
  detail: string;
}> = ({ label, value, detail }) => (
  <div className="rounded-lg border border-line bg-surface p-4">
    <p className="text-[11px] font-medium text-ink-muted">{label}</p>
    <p className="mono mt-2 text-[22px] font-semibold leading-none text-ink">{value}</p>
    <p className="mt-1.5 truncate text-[11px] text-ink-muted" title={detail}>
      {detail}
    </p>
  </div>
);

const InlineError: React.FC<{ message: string; onDismiss: () => void }> = ({
  message,
  onDismiss,
}) => (
  <div
    role="alert"
    className="flex items-start gap-2 rounded-md border border-danger/20 bg-danger-soft px-3 py-2.5 text-[12px] text-danger"
  >
    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
    <span className="min-w-0 flex-1 leading-relaxed">{message}</span>
    <button
      type="button"
      onClick={onDismiss}
      className="btn-icon -mr-1 -mt-1 h-6 w-6 shrink-0 text-danger"
      aria-label="Dismiss error"
    >
      <X className="h-3.5 w-3.5" strokeWidth={1.75} />
    </button>
  </div>
);

const ProjectsSkeleton: React.FC = () => (
  <div className="space-y-5" aria-busy="true" aria-label="Loading projects">
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {[0, 1, 2, 3].map((index) => (
        <div key={index} className="rounded-lg border border-line bg-surface p-4">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="mt-3 h-5 w-12" />
          <Skeleton className="mt-2 h-3 w-24" />
        </div>
      ))}
    </div>
    <div className="grid gap-4 lg:grid-cols-2">
      {[0, 1, 2, 3].map((index) => (
        <div key={index} className="surface p-4">
          <div className="flex items-start justify-between gap-3">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-5 w-20" />
          </div>
          <Skeleton className="mt-3 h-3 w-full" />
          <Skeleton className="mt-2 h-3 w-3/4" />
          <Skeleton className="mt-4 h-2 w-full" />
        </div>
      ))}
    </div>
  </div>
);

interface ProjectCardProps {
  project: NormalizedProject;
  expanded: boolean;
  confirmingDelete: boolean;
  deleting: boolean;
  togglingMilestone: string | null;
  onToggleExpanded: () => void;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
  onToggleMilestone: (milestone: NormalizedMilestone) => void;
}

const ProjectCard: React.FC<ProjectCardProps> = ({
  project,
  expanded,
  confirmingDelete,
  deleting,
  togglingMilestone,
  onToggleExpanded,
  onAskDelete,
  onCancelDelete,
  onConfirmDelete,
  onToggleMilestone,
}) => {
  const completedMilestones = project.milestones.filter(
    (milestone) => milestone.completed
  ).length;
  const hasMilestones = project.milestones.length > 0;

  return (
    <article className="surface flex flex-col p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="break-words text-[14px] font-semibold leading-snug text-ink">
            {project.title}
          </h2>
          <p className="mt-1 text-[11px] text-ink-muted">
            {project.difficulty}
            {project.createdAt ? ` · Added ${formatDate(project.createdAt)}` : ''}
          </p>
        </div>
        <span className={`${statusBadgeClass(project.status)} shrink-0`}>
          {project.status}
        </span>
      </div>

      {project.description && (
        <p className="mt-2.5 line-clamp-3 text-[12px] leading-relaxed text-ink-soft">
          {project.description}
        </p>
      )}

      {project.techStack.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {project.techStack.map((tech) => (
            <span key={tech} className="badge">
              {tech}
            </span>
          ))}
        </div>
      )}

      <div className="mt-4">
        <div className="mb-1.5 flex items-center justify-between gap-3 text-[11px]">
          <span className="text-ink-muted">
            {hasMilestones
              ? `${completedMilestones} of ${project.milestones.length} milestones`
              : 'Progress'}
          </span>
          <span className="mono font-medium text-ink">{project.progress}%</span>
        </div>
        <div
          className="h-1 w-full overflow-hidden rounded-full bg-inset"
          role="progressbar"
          aria-valuenow={project.progress}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`${project.title} progress`}
        >
          <div
            className="h-full w-full origin-left rounded-full bg-accent transition-transform duration-200 ease-[cubic-bezier(0.2,0.8,0.2,1)]"
            style={{ transform: `scaleX(${Math.min(100, Math.max(0, project.progress)) / 100})` }}
          />
        </div>
      </div>

      {expanded && (
        <div className="mt-3 border-t border-line pt-3">
          {hasMilestones ? (
            <ul className="space-y-0.5">
              {project.milestones.map((milestone, index) => {
                const busy =
                  togglingMilestone === `${project.id}:${milestone.id}`;
                return (
                  <li key={milestone.id || `${project.id}-${index}`}>
                    <button
                      type="button"
                      disabled={!milestone.id || Boolean(togglingMilestone)}
                      onClick={() => onToggleMilestone(milestone)}
                      aria-pressed={milestone.completed}
                      className="flex w-full items-start gap-2 rounded-md px-1 py-1 text-left transition-colors duration-150 hover:bg-well disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <span
                        className={`mt-0.5 grid h-3.5 w-3.5 shrink-0 place-items-center rounded-[3px] border ${
                          milestone.completed
                            ? 'border-accent bg-accent text-white'
                            : 'border-line-strong bg-surface'
                        }`}
                        aria-hidden="true"
                      >
                        {busy ? (
                          <Loader2
                            className="h-2.5 w-2.5 animate-spin"
                            strokeWidth={2}
                          />
                        ) : milestone.completed ? (
                          <Check className="h-2.5 w-2.5" strokeWidth={2.5} />
                        ) : null}
                      </span>
                      <span
                        className={`text-[11px] leading-relaxed ${
                          milestone.completed
                            ? 'text-ink-muted line-through'
                            : 'text-ink-soft'
                        }`}
                      >
                        {milestone.title}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-[11px] leading-relaxed text-ink-muted">
              This project has no milestones yet.
            </p>
          )}
        </div>
      )}

      {confirmingDelete && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-danger/20 bg-danger-soft px-2.5 py-2">
          <p className="text-[11px] font-medium text-danger">Remove this project?</p>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onConfirmDelete}
              disabled={deleting}
              className="inline-flex h-6 items-center gap-1 rounded px-2 text-[11px] font-semibold text-danger transition-colors hover:bg-danger/10 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {deleting && (
                <Loader2 className="h-3 w-3 animate-spin" strokeWidth={1.75} />
              )}
              {deleting ? 'Removing…' : 'Remove'}
            </button>
            <button
              type="button"
              onClick={onCancelDelete}
              disabled={deleting}
              className="h-6 rounded px-2 text-[11px] font-medium text-ink-soft transition-colors hover:bg-surface disabled:cursor-not-allowed disabled:opacity-60"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3">
        {hasMilestones ? (
          <button
            type="button"
            onClick={onToggleExpanded}
            aria-expanded={expanded}
            className="inline-flex items-center gap-1 rounded text-[11px] font-medium text-ink-soft transition-colors hover:text-ink"
          >
            {expanded ? 'Hide milestones' : 'View milestones'}
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform duration-150 ${
                expanded ? 'rotate-180' : ''
              }`}
              strokeWidth={1.75}
            />
          </button>
        ) : (
          <span className="text-[11px] text-ink-muted">No milestones yet</span>
        )}

        <div className="flex items-center gap-1">
          {project.githubUrl && (
            <a
              href={project.githubUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-icon h-7 w-7"
              aria-label={`Open ${project.title} on GitHub`}
            >
              <GithubIcon className="h-3.5 w-3.5" />
            </a>
          )}
          {project.liveUrl && (
            <a
              href={project.liveUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-icon h-7 w-7"
              aria-label={`Open the ${project.title} live site`}
            >
              <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} />
            </a>
          )}
          {!confirmingDelete && (
            <button
              type="button"
              onClick={onAskDelete}
              className="btn-icon h-7 w-7 text-ink-muted transition-colors hover:text-danger"
              aria-label={`Remove ${project.title}`}
            >
              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          )}
        </div>
      </div>
    </article>
  );
};

const EMPTY_PROJECT_FORM = {
  title: '',
  description: '',
  techStack: '',
  difficulty: 'Intermediate' as Project['difficulty'],
  status: 'In Progress' as ProjectStatus,
  githubUrl: '',
  liveUrl: '',
};

export const Projects: React.FC = () => {
  const { success } = useToast();

  const [projects, setProjects] = useState<NormalizedProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [projectsError, setProjectsError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [selectedTab, setSelectedTab] = useState<ProjectTab>('All');
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null);
  const [deletingProject, setDeletingProject] = useState<string | null>(null);

  const [isGithubModalOpen, setIsGithubModalOpen] = useState(false);
  const [githubRepoInput, setGithubRepoInput] = useState('');
  const [connectingGithub, setConnectingGithub] = useState(false);
  const [githubError, setGithubError] = useState<string | null>(null);

  const [isAddProjectOpen, setIsAddProjectOpen] = useState(false);
  const [newProjectData, setNewProjectData] = useState(EMPTY_PROJECT_FORM);
  const [creatingProject, setCreatingProject] = useState(false);
  const [projectFormError, setProjectFormError] = useState<string | null>(null);
  const [expandedProjectId, setExpandedProjectId] = useState<string | null>(null);
  const [togglingMilestone, setTogglingMilestone] = useState<string | null>(null);

  const [isArchitectOpen, setIsArchitectOpen] = useState(false);
  const [architectTopic, setArchitectTopic] = useState('');
  const [generatingBlueprint, setGeneratingBlueprint] = useState(false);
  const [blueprintError, setBlueprintError] = useState<string | null>(null);
  const [generatedBlueprint, setGeneratedBlueprint] = useState<ProjectBlueprint | null>(
    null
  );

  const loadProjects = useCallback(async (showSkeleton = false) => {
    if (showSkeleton) setLoading(true);
    setProjectsError(null);
    try {
      const data = await api.getProjects();
      if (!Array.isArray(data)) {
        throw new Error('The server returned an unexpected project list.');
      }
      setProjects(data.map((raw, index) => normalizeProject(raw as ApiProject, index)));
    } catch (err) {
      setProjectsError(errorMessage(err, 'Could not load your projects.'));
    } finally {
      if (showSkeleton) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProjects(true);
  }, [loadProjects]);

  const completedProjects = projects.filter(
    (project) => project.status === 'Completed'
  ).length;
  const inProgressProjects = projects.filter(
    (project) => project.status === 'In Progress'
  ).length;
  const ideaProjects = projects.filter((project) => project.status === 'Idea').length;
  const linkedProjects = useMemo(
    () => projects.filter((project) => Boolean(project.githubUrl)),
    [projects]
  );
  const filteredProjects = useMemo(
    () =>
      selectedTab === 'All'
        ? projects
        : projects.filter((project) => project.status === selectedTab),
    [projects, selectedTab]
  );

  const blueprintTech = useMemo(
    () =>
      Array.from(
        new Set([
          ...(Array.isArray(generatedBlueprint?.techStack)
            ? generatedBlueprint.techStack
            : []),
          ...(Array.isArray(generatedBlueprint?.technologies)
            ? generatedBlueprint.technologies
            : []),
        ])
      ),
    [generatedBlueprint]
  );

  const blueprintMilestones = useMemo(
    () =>
      (generatedBlueprint?.milestones || [])
        .map((milestone) => {
          if (typeof milestone === 'string') {
            return { title: milestone, description: '', tasks: [] as string[] };
          }
          return {
            title: milestone.title || '',
            description: milestone.description || '',
            tasks: Array.isArray(milestone.tasks) ? milestone.tasks : [],
          };
        })
        .filter((milestone) => milestone.title),
    [generatedBlueprint]
  );

  const blueprintArchitecture =
    generatedBlueprint?.architectureOverview ||
    generatedBlueprint?.architecture_overview ||
    '';

  const resetProjectForm = () => {
    setNewProjectData(EMPTY_PROJECT_FORM);
  };

  const openAddProject = () => {
    resetProjectForm();
    setProjectFormError(null);
    setIsAddProjectOpen(true);
  };

  const closeAddProject = () => {
    if (creatingProject) return;
    setIsAddProjectOpen(false);
    setProjectFormError(null);
    resetProjectForm();
  };

  const openGithubModal = () => {
    setGithubError(null);
    setIsGithubModalOpen(true);
  };

  const closeGithubModal = () => {
    if (connectingGithub) return;
    setIsGithubModalOpen(false);
    setGithubError(null);
    setGithubRepoInput('');
  };

  const openArchitect = () => {
    setArchitectTopic('');
    setBlueprintError(null);
    setGeneratedBlueprint(null);
    setIsArchitectOpen(true);
  };

  const closeArchitect = () => {
    if (generatingBlueprint) return;
    setIsArchitectOpen(false);
    setArchitectTopic('');
    setBlueprintError(null);
    setGeneratedBlueprint(null);
  };

  const handleCreateProject = async (event: React.FormEvent) => {
    event.preventDefault();
    if (creatingProject) return;

    const title = newProjectData.title.trim();
    if (!title) {
      setProjectFormError('A project title is required.');
      return;
    }
    if (!newProjectData.description.trim()) {
      setProjectFormError('Add a short description of what the project does.');
      return;
    }

    const technologies = newProjectData.techStack
      .split(',')
      .map((tech) => tech.trim())
      .filter(Boolean);

    setCreatingProject(true);
    setProjectFormError(null);
    try {
      // The API persists status directly and derives progress from milestones,
      // so the form only sends fields it actually owns.
      await api.createProject(
        projectPayload({
          title,
          description: newProjectData.description.trim(),
          technologies,
          difficulty: newProjectData.difficulty,
          status: newProjectData.status,
          githubUrl: newProjectData.githubUrl.trim()
            ? githubRepoUrl(newProjectData.githubUrl)
            : undefined,
          liveUrl: newProjectData.liveUrl.trim() || undefined,
        })
      );
      await loadProjects();
      setIsAddProjectOpen(false);
      resetProjectForm();
      success('Project created', `${title} is now in your portfolio.`);
    } catch (err) {
      setProjectFormError(errorMessage(err, 'The project could not be created.'));
    } finally {
      setCreatingProject(false);
    }
  };

  const handleConnectGithub = async (event: React.FormEvent) => {
    event.preventDefault();
    if (connectingGithub) return;

    const input = githubRepoInput.trim();
    if (!isGithubRepoInput(input)) {
      setGithubError('Enter a repository as owner/name or a full github.com URL.');
      return;
    }

    const repoUrl = githubRepoUrl(input);
    const repoName = githubRepoName(input);

    setConnectingGithub(true);
    setGithubError(null);
    try {
      // Use the project endpoint directly so the repository URL is persisted.
      // api.connectGithubRepo sends a camelCase field the API does not read.
      await api.createProject(
        projectPayload({
          title: repoName,
          description: `Repository linked as proof of work: ${repoUrl}`,
          technologies: [],
          difficulty: 'Intermediate',
          status: 'In Progress',
          githubUrl: repoUrl,
        })
      );
      await loadProjects();
      setIsGithubModalOpen(false);
      setGithubRepoInput('');
      success('Repository linked', `${repoName} was added to your portfolio.`);
    } catch (err) {
      setGithubError(errorMessage(err, 'The repository could not be linked.'));
    } finally {
      setConnectingGithub(false);
    }
  };

  const handleGenerateBlueprint = async (event: React.FormEvent) => {
    event.preventDefault();
    if (generatingBlueprint) return;

    const topic = architectTopic.trim();
    if (topic.length < 3) {
      setBlueprintError('Describe the kind of project you want to build.');
      return;
    }

    setGeneratingBlueprint(true);
    setBlueprintError(null);
    setGeneratedBlueprint(null);
    try {
      // /projects/generate already commits the blueprint, so it is not created
      // a second time here.
      const blueprint = await api.generateProjectBlueprint(topic);
      setGeneratedBlueprint(blueprint as ProjectBlueprint);
      await loadProjects();
      success('Blueprint created', 'The project was added to your portfolio.');
    } catch (err) {
      setBlueprintError(
        errorMessage(err, 'The architect could not generate a blueprint.')
      );
    } finally {
      setGeneratingBlueprint(false);
    }
  };

  const handleDeleteProject = async (project: NormalizedProject) => {
    if (deletingProject) return;
    setActionError(null);
    setDeletingProject(project.id);
    try {
      await api.deleteProject(project.id);
      setProjects((previous) =>
        previous.filter((item) => item.id !== project.id)
      );
      setConfirmingDeleteId(null);
      success('Project removed', `${project.title} was removed from your portfolio.`);
    } catch (err) {
      setConfirmingDeleteId(null);
      setActionError(errorMessage(err, 'The project could not be removed.'));
    } finally {
      setDeletingProject(null);
    }
  };

  const handleToggleMilestone = async (
    project: NormalizedProject,
    milestone: NormalizedMilestone
  ) => {
    if (!milestone.id || togglingMilestone) return;
    const key = `${project.id}:${milestone.id}`;
    setTogglingMilestone(key);
    setActionError(null);
    try {
      await api.toggleMilestone(project.id, milestone.id, !milestone.completed);
      setProjects((previous) =>
        previous.map((item) => {
          if (item.id !== project.id) return item;
          const milestones = item.milestones.map((entry) =>
            entry.id === milestone.id
              ? { ...entry, completed: !milestone.completed }
              : entry
          );
          const completed = milestones.filter((entry) => entry.completed).length;
          const progress = milestones.length
            ? Math.round((completed / milestones.length) * 100)
            : item.progress;
          // The API marks a project complete only when every milestone is
          // complete, and returns it to in-progress otherwise.
          const status: ProjectStatus =
            milestones.length > 0 && completed === milestones.length
              ? 'Completed'
              : 'In Progress';
          return { ...item, milestones, progress, status };
        })
      );
    } catch (err) {
      setActionError(
        errorMessage(err, 'The milestone could not be updated.')
      );
    } finally {
      setTogglingMilestone(null);
    }
  };

  const subtitle =
    projects.length > 0
      ? `${projects.length} project${projects.length === 1 ? '' : 's'} · ${completedProjects} completed · ${linkedProjects.length} linked to GitHub`
      : 'A portfolio of the things you have built, shipped and plan to build.';

  const selectedTabLabel =
    TABS.find((tab) => tab.key === selectedTab)?.label || 'Projects';

  return (
    <div className="space-y-5">
      <PageHeader
        title="Projects"
        subtitle={subtitle}
        actions={
          <>
            <button type="button" onClick={openGithubModal} className="btn-secondary">
              <GithubIcon className="h-4 w-4" />
              Import from GitHub
            </button>
            <button type="button" onClick={openAddProject} className="btn-primary">
              <Plus className="h-4 w-4" strokeWidth={1.75} />
              New project
            </button>
          </>
        }
      />

      {loading ? (
        <ProjectsSkeleton />
      ) : projectsError && projects.length === 0 ? (
        <ErrorState
          title="Projects unavailable"
          message={projectsError}
          onRetry={() => void loadProjects(true)}
        />
      ) : (
        <>
          <section
            className="grid grid-cols-2 gap-3 lg:grid-cols-4"
            aria-label="Portfolio summary"
          >
            <StatCard
              label="Total projects"
              value={String(projects.length)}
              detail={
                linkedProjects.length > 0
                  ? `${linkedProjects.length} linked to GitHub`
                  : 'No repositories linked yet'
              }
            />
            <StatCard
              label="Completed"
              value={String(completedProjects)}
              detail={
                completedProjects > 0
                  ? `${completedProjects} shipped`
                  : 'Nothing marked complete yet'
              }
            />
            <StatCard
              label="In progress"
              value={String(inProgressProjects)}
              detail={
                inProgressProjects > 0
                  ? 'Currently being built'
                  : 'No active builds'
              }
            />
            <StatCard
              label="Ideas"
              value={String(ideaProjects)}
              detail={
                ideaProjects > 0 ? 'Waiting to start' : 'No ideas parked'
              }
            />
          </section>

          {projectsError && (
            <ErrorState
              title="Could not refresh projects"
              message={projectsError}
              onRetry={() => void loadProjects()}
              compact
            />
          )}

          {actionError && (
            <InlineError
              message={actionError}
              onDismiss={() => setActionError(null)}
            />
          )}

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div
              className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1"
              role="group"
              aria-label="Filter projects by status"
            >
              {TABS.map((tab) => {
                const count =
                  tab.key === 'All'
                    ? projects.length
                    : projects.filter((project) => project.status === tab.key)
                        .length;
                const active = selectedTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setSelectedTab(tab.key)}
                    aria-pressed={active}
                    className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-3 text-[11px] font-semibold transition-colors ${
                      active
                        ? 'border-accent/30 bg-accent-soft text-accent-ink'
                        : 'border-line bg-surface text-ink-soft hover:bg-well'
                    }`}
                  >
                    {tab.label}
                    <span
                      className={`mono text-[10px] ${
                        active ? 'text-accent-ink/70' : 'text-ink-muted'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={openArchitect}
              className="btn-ghost self-start sm:self-auto"
            >
              <Cpu className="h-4 w-4" strokeWidth={1.75} />
              Project architect
            </button>
          </div>

          {projects.length === 0 ? (
            <EmptyState
              title="No projects yet"
              description="Add something you have built, or link a GitHub repository as proof of work."
              figure="drawer"
              action={
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button type="button" onClick={openAddProject} className="btn-primary">
                    <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
                    Add your first project
                  </button>
                  <button
                    type="button"
                    onClick={openGithubModal}
                    className="btn-secondary"
                  >
                    <GithubIcon className="h-3.5 w-3.5" />
                    Import from GitHub
                  </button>
                </div>
              }
            />
          ) : filteredProjects.length === 0 ? (
            <EmptyState
              title={`No ${selectedTabLabel.toLowerCase()} projects`}
              description="Nothing in your portfolio has this status right now."
              figure="plot"
              compact
              action={
                <button
                  type="button"
                  onClick={() => setSelectedTab('All')}
                  className="btn-secondary"
                >
                  Show all projects
                </button>
              }
            />
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {filteredProjects.map((project) => (
                <ProjectCard
                  key={project.id}
                  project={project}
                  expanded={expandedProjectId === project.id}
                  confirmingDelete={confirmingDeleteId === project.id}
                  deleting={deletingProject === project.id}
                  togglingMilestone={togglingMilestone}
                  onToggleExpanded={() =>
                    setExpandedProjectId((current) =>
                      current === project.id ? null : project.id
                    )
                  }
                  onAskDelete={() => setConfirmingDeleteId(project.id)}
                  onCancelDelete={() => setConfirmingDeleteId(null)}
                  onConfirmDelete={() => void handleDeleteProject(project)}
                  onToggleMilestone={(milestone) =>
                    void handleToggleMilestone(project, milestone)
                  }
                />
              ))}
            </div>
          )}

          <p className="text-[11px] leading-relaxed text-ink-muted">
            Progress is derived from completed milestones. Repository and live
            links open in a new tab.
          </p>
        </>
      )}

      {/* Project modals */}

      <Modal
        open={isGithubModalOpen}
        onClose={closeGithubModal}
        title="Import from GitHub"
        description="Link a repository as proof of work in your portfolio."
        footer={
          <>
            <button
              type="button"
              onClick={closeGithubModal}
              disabled={connectingGithub}
              className="btn-ghost"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="github-import-form"
              disabled={connectingGithub}
              className="btn-primary"
            >
              {connectingGithub ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
              ) : (
                <GithubIcon className="h-3.5 w-3.5" />
              )}
              {connectingGithub ? 'Linking…' : 'Link repository'}
            </button>
          </>
        }
      >
        <form
          id="github-import-form"
          onSubmit={handleConnectGithub}
          className="space-y-4"
        >
          <div>
            <label htmlFor="github-repo" className="field-label">
              Repository
            </label>
            <input
              id="github-repo"
              type="text"
              required
              autoComplete="off"
              spellCheck={false}
              placeholder="owner/repo or https://github.com/owner/repo"
              value={githubRepoInput}
              onChange={(event) => setGithubRepoInput(event.target.value)}
              aria-describedby="github-repo-hint"
              className="field-input mono"
            />
            <p
              id="github-repo-hint"
              className="mt-1.5 text-[11px] leading-relaxed text-ink-muted"
            >
              The repository is stored as a link. Commits, stars and build
              status are not synced by this action.
            </p>
          </div>

          {githubError && (
            <p
              role="alert"
              className="rounded-md border border-danger/20 bg-danger-soft px-3 py-2 text-[11px] text-danger"
            >
              {githubError}
            </p>
          )}
        </form>
      </Modal>

      <Modal
        open={isAddProjectOpen}
        onClose={closeAddProject}
        title="New project"
        description="Record something you have built or are about to build."
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={closeAddProject}
              disabled={creatingProject}
              className="btn-ghost"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="project-form"
              disabled={creatingProject}
              className="btn-primary"
            >
              {creatingProject ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
              ) : (
                <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
              )}
              {creatingProject ? 'Creating…' : 'Create project'}
            </button>
          </>
        }
      >
        <form id="project-form" onSubmit={handleCreateProject} className="space-y-4">
          <div>
            <label htmlFor="project-title" className="field-label">
              Title
            </label>
            <input
              id="project-title"
              type="text"
              required
              maxLength={120}
              placeholder="Distributed task queue"
              value={newProjectData.title}
              onChange={(event) =>
                setNewProjectData((form) => ({
                  ...form,
                  title: event.target.value,
                }))
              }
              className="field-input"
            />
          </div>

          <div>
            <label htmlFor="project-description" className="field-label">
              Description
            </label>
            <textarea
              id="project-description"
              required
              rows={3}
              maxLength={2000}
              placeholder="What it does, who it is for, and what you want to prove with it."
              value={newProjectData.description}
              onChange={(event) =>
                setNewProjectData((form) => ({
                  ...form,
                  description: event.target.value,
                }))
              }
              className="field-textarea resize-none"
            />
          </div>

          <div>
            <label htmlFor="project-tech" className="field-label">
              Tech stack <span className="font-normal text-ink-muted">optional</span>
            </label>
            <input
              id="project-tech"
              type="text"
              placeholder="TypeScript, Postgres, Redis"
              value={newProjectData.techStack}
              onChange={(event) =>
                setNewProjectData((form) => ({
                  ...form,
                  techStack: event.target.value,
                }))
              }
              aria-describedby="project-tech-hint"
              className="field-input"
            />
            <p
              id="project-tech-hint"
              className="mt-1.5 text-[11px] text-ink-muted"
            >
              Separate technologies with commas.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="project-status" className="field-label">
                Status
              </label>
              <select
                id="project-status"
                value={newProjectData.status}
                onChange={(event) =>
                  setNewProjectData((form) => ({
                    ...form,
                    status: event.target.value as ProjectStatus,
                  }))
                }
                className="field-select"
              >
                <option value="In Progress">In progress</option>
                <option value="Completed">Completed</option>
                <option value="Idea">Idea</option>
              </select>
            </div>
            <div>
              <label htmlFor="project-difficulty" className="field-label">
                Difficulty
              </label>
              <select
                id="project-difficulty"
                value={newProjectData.difficulty}
                onChange={(event) =>
                  setNewProjectData((form) => ({
                    ...form,
                    difficulty: event.target.value as Project['difficulty'],
                  }))
                }
                className="field-select"
              >
                <option value="Beginner Friendly">Beginner friendly</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="project-github" className="field-label">
                GitHub URL <span className="font-normal text-ink-muted">optional</span>
              </label>
              <input
                id="project-github"
                type="text"
                placeholder="owner/repo or full URL"
                value={newProjectData.githubUrl}
                onChange={(event) =>
                  setNewProjectData((form) => ({
                    ...form,
                    githubUrl: event.target.value,
                  }))
                }
                className="field-input mono"
              />
            </div>
            <div>
              <label htmlFor="project-live" className="field-label">
                Live URL <span className="font-normal text-ink-muted">optional</span>
              </label>
              <input
                id="project-live"
                type="url"
                placeholder="https://example.com"
                value={newProjectData.liveUrl}
                onChange={(event) =>
                  setNewProjectData((form) => ({
                    ...form,
                    liveUrl: event.target.value,
                  }))
                }
                className="field-input mono"
              />
            </div>
          </div>

          <p className="text-[11px] leading-relaxed text-ink-muted">
            New projects start with four default milestones. Mark them complete
            on the card to update progress.
          </p>

          {projectFormError && (
            <p
              role="alert"
              className="rounded-md border border-danger/20 bg-danger-soft px-3 py-2 text-[11px] text-danger"
            >
              {projectFormError}
            </p>
          )}
        </form>
      </Modal>

      <Modal
        open={isArchitectOpen}
        onClose={closeArchitect}
        title="Project architect"
        description="Generate a scoped project and save it directly to your portfolio."
        size="lg"
        footer={
          generatedBlueprint ? (
            <button type="button" onClick={closeArchitect} className="btn-primary">
              Done
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={closeArchitect}
                disabled={generatingBlueprint}
                className="btn-ghost"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="architect-form"
                disabled={generatingBlueprint}
                className="btn-primary"
              >
                {generatingBlueprint ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
                ) : (
                  <Cpu className="h-3.5 w-3.5" strokeWidth={1.75} />
                )}
                {generatingBlueprint ? 'Generating…' : 'Generate blueprint'}
              </button>
            </>
          )
        }
      >
        {generatedBlueprint ? (
          <div className="space-y-4">
            <div className="rounded-md border border-success/20 bg-success-soft px-3 py-2.5 text-[11px] leading-relaxed text-success">
              This project was generated and saved with its milestones. Track it
              from the portfolio once you close this panel.
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-[16px] font-semibold text-ink">
                  {generatedBlueprint.title || 'Generated project'}
                </h3>
                {generatedBlueprint.difficulty && (
                  <span className="badge">{generatedBlueprint.difficulty}</span>
                )}
                {generatedBlueprint.estimatedHours ? (
                  <span className="badge">
                    {generatedBlueprint.estimatedHours}h estimate
                  </span>
                ) : null}
              </div>
              {generatedBlueprint.description && (
                <p className="mt-1.5 text-[12px] leading-relaxed text-ink-soft">
                  {generatedBlueprint.description}
                </p>
              )}
            </div>

            {blueprintTech.length > 0 && (
              <div>
                <h4 className="text-[11px] font-semibold text-ink">Stack</h4>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {blueprintTech.map((tech) => (
                    <span key={tech} className="badge">
                      {tech}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {blueprintArchitecture && (
              <div>
                <h4 className="text-[11px] font-semibold text-ink">Architecture</h4>
                <div className="mt-1.5 max-h-56 overflow-y-auto rounded-md border border-line bg-well px-3 py-2.5">
                  <p className="whitespace-pre-wrap text-[12px] leading-relaxed text-ink-soft">
                    {blueprintArchitecture}
                  </p>
                </div>
              </div>
            )}

            {blueprintMilestones.length > 0 && (
              <div>
                <h4 className="text-[11px] font-semibold text-ink">Milestones</h4>
                <ol className="mt-1.5 space-y-1.5">
                  {blueprintMilestones.map((milestone, index) => (
                    <li key={`${milestone.title}-${index}`} className="flex gap-2.5">
                      <span className="mono mt-0.5 text-[10px] text-ink-muted">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0">
                        <p className="text-[12px] font-medium text-ink">
                          {milestone.title}
                        </p>
                        {milestone.description && (
                          <p className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">
                            {milestone.description}
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        ) : (
          <form id="architect-form" onSubmit={handleGenerateBlueprint} className="space-y-4">
            <div>
              <label htmlFor="architect-topic" className="field-label">
                What do you want to build?
              </label>
              <input
                id="architect-topic"
                type="text"
                required
                maxLength={160}
                placeholder="A real-time collaborative code review tool"
                value={architectTopic}
                onChange={(event) => setArchitectTopic(event.target.value)}
                aria-describedby="architect-topic-hint"
                className="field-input"
              />
              <p
                id="architect-topic-hint"
                className="mt-1.5 text-[11px] leading-relaxed text-ink-muted"
              >
                The blueprint is generated with your configured AI provider and
                saved immediately. No duplicate is created when you close this
                panel.
              </p>
            </div>

            {generatingBlueprint && (
              <div className="space-y-2" role="status" aria-live="polite">
                <p className="text-[11px] text-ink-muted">
                  Generating scope, architecture and milestones…
                </p>
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-5/6" />
                <Skeleton className="h-3 w-2/3" />
              </div>
            )}

            {blueprintError && (
              <p
                role="alert"
                className="rounded-md border border-danger/20 bg-danger-soft px-3 py-2 text-[11px] text-danger"
              >
                {blueprintError}
              </p>
            )}
          </form>
        )}
      </Modal>
    </div>
  );
};

