import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  Clock,
  ExternalLink,
  LayoutGrid,
  List,
  RefreshCw,
  Search,
} from 'lucide-react';
import { api } from '../services/api';
import { Resource } from '../types';
import { PageHeader } from '../components/ui/PageHeader';
import { Skeleton } from '../components/ui/Skeleton';
import { ErrorState } from '../components/ui/ErrorState';
import { EmptyState } from '../components/ui/EmptyState';
import { useToast } from '../components/ui/Toast';

const TYPE_OPTIONS = [
  'All Types',
  'YouTube Video',
  'Course',
  'Article',
  'GitHub Repository',
  'Documentation',
];

const LEVEL_OPTIONS = ['All Levels', 'Beginner', 'Intermediate', 'Advanced'];

/** The API returns `isBookmarked`; older rows use `saved`. Normalise once. */
function normalizeResource(raw: any): Resource {
  return {
    ...raw,
    title: raw?.title || 'Untitled resource',
    platform: raw?.platform || 'Resource',
    creator: raw?.creator || 'Unknown creator',
    thumbnailUrl: raw?.thumbnailUrl || raw?.thumbnail_url || '',
    category: raw?.category || 'General',
    tags: Array.isArray(raw?.tags) ? raw.tags : [],
    difficulty: raw?.difficulty || 'All Levels',
    duration: raw?.duration || '',
    url: raw?.url || '',
    saved: Boolean(raw?.isBookmarked ?? raw?.is_bookmarked ?? raw?.saved),
  } as Resource;
}

function ResourceThumb({
  resource,
  className,
  bordered = true,
}: {
  resource: Resource;
  className: string;
  bordered?: boolean;
}) {
  const borderClass = bordered ? 'border border-line' : '';
  if (!resource.thumbnailUrl) {
    return (
      <div
        className={`grid place-items-center bg-well text-ink-muted ${borderClass} ${className}`}
        aria-hidden="true"
      >
        <BookOpen className="h-5 w-5" strokeWidth={1.75} />
      </div>
    );
  }
  return (
    <img
      src={resource.thumbnailUrl}
      alt=""
      loading="lazy"
      className={`object-cover ${borderClass} ${className}`}
    />
  );
}

const ResourceCard: React.FC<{
  resource: Resource;
  layout: 'grid' | 'list';
  busy: boolean;
  onToggleSave: (resource: Resource) => void;
}> = ({ resource, layout, busy, onToggleSave }) => {
  const saved = Boolean(resource.saved);
  const saveLabel = saved ? 'Remove bookmark' : 'Save resource';

  const saveButton = (
    <button
      type="button"
      onClick={() => onToggleSave(resource)}
      disabled={busy}
      aria-pressed={saved}
      aria-label={`${saveLabel}: ${resource.title}`}
      className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-2.5 text-[11px] font-semibold transition-colors disabled:opacity-60 ${
        saved
          ? 'border-accent/30 bg-accent-soft text-accent-ink'
          : 'border-line-strong bg-surface text-ink-soft hover:bg-well'
      }`}
    >
      <Bookmark
        className={`h-3.5 w-3.5 ${saved ? 'fill-accent text-accent' : ''}`}
        strokeWidth={1.75}
      />
      {busy ? 'Saving' : saved ? 'Saved' : 'Save'}
    </button>
  );

  const openLink = resource.url ? (
    <a
      href={resource.url}
      target="_blank"
      rel="noreferrer"
      className="btn-icon"
      aria-label={`Open ${resource.title} in a new tab`}
    >
      <ExternalLink className="h-4 w-4" strokeWidth={1.75} />
    </a>
  ) : null;

  if (layout === 'list') {
    return (
      <article className="surface flex flex-col gap-3 p-3 transition-colors hover:border-line-strong sm:flex-row sm:items-center">
        <ResourceThumb
          resource={resource}
          className="aspect-[16/9] w-full shrink-0 rounded-md object-cover sm:w-[156px]"
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="badge">{resource.category}</span>
            <span className="mono inline-flex items-center gap-1 text-[11px] text-ink-muted">
              <Clock className="h-3 w-3" strokeWidth={1.75} />
              {resource.duration || '—'}
            </span>
          </div>
          <a
            href={resource.url}
            target="_blank"
            rel="noreferrer"
            className="mt-1 block truncate text-[14px] font-semibold text-ink transition-colors hover:text-accent"
          >
            {resource.title}
          </a>
          <p className="truncate text-[12px] text-ink-soft">
            {resource.creator} · {resource.platform}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1 self-end sm:self-center">
          {saveButton}
          {openLink}
        </div>
      </article>
    );
  }

  return (
    <article className="surface flex h-full flex-col overflow-hidden transition-colors hover:border-line-strong">
      <div className="border-b border-line">
        <ResourceThumb
          resource={resource}
          bordered={false}
          className="aspect-[16/9] w-full"
        />
      </div>
      <div className="flex flex-1 flex-col p-4">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="badge">{resource.category}</span>
          <span className="mono inline-flex items-center gap-1 text-[11px] text-ink-muted">
            <Clock className="h-3 w-3" strokeWidth={1.75} />
            {resource.duration || '—'}
          </span>
        </div>
        <a
          href={resource.url}
          target="_blank"
          rel="noreferrer"
          className="mt-2 line-clamp-2 text-[14px] font-semibold leading-snug text-ink transition-colors hover:text-accent"
        >
          {resource.title}
        </a>
        <p className="mt-1 truncate text-[12px] text-ink-soft">{resource.creator}</p>
        <div className="mt-auto flex items-center justify-between gap-2 pt-4">
          <span className="truncate text-[11px] text-ink-muted">{resource.platform}</span>
          <div className="flex shrink-0 items-center gap-1">
            {saveButton}
            {openLink}
          </div>
        </div>
      </div>
    </article>
  );
};

export const Resources: React.FC = () => {
  const { success, info } = useToast();

  const [resources, setResources] = useState<Resource[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedType, setSelectedType] = useState('All Types');
  const [selectedLevel, setSelectedLevel] = useState('All Levels');
  const [searchQuery, setSearchQuery] = useState('');
  const [layout, setLayout] = useState<'grid' | 'list'>('grid');

  const [savingIds, setSavingIds] = useState<Record<string, boolean>>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [failedSaveId, setFailedSaveId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setSaveError(null);
    setFailedSaveId(null);
    try {
      const data = await api.getResources();
      const list = (Array.isArray(data) ? data : []).map(normalizeResource);
      setResources(list);
      setSelectedCategory((current) =>
        current === 'All' || list.some((item) => item.category === current)
          ? current
          : 'All'
      );
    } catch (err) {
      setResources([]);
      setError(
        err instanceof Error ? err.message : 'The resource library could not be loaded.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const categories = useMemo(() => {
    const unique = Array.from(
      new Set(resources.map((resource) => resource.category).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));
    return ['All', ...unique];
  }, [resources]);

  const filteredResources = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return resources.filter((resource) => {
      if (selectedCategory !== 'All' && resource.category !== selectedCategory) {
        return false;
      }
      if (
        selectedType !== 'All Types' &&
        !resource.platform.toLowerCase().includes(selectedType.toLowerCase())
      ) {
        return false;
      }
      if (selectedLevel !== 'All Levels' && resource.difficulty !== selectedLevel) {
        return false;
      }
      if (!query) return true;
      return (
        resource.title.toLowerCase().includes(query) ||
        resource.creator.toLowerCase().includes(query) ||
        resource.category.toLowerCase().includes(query) ||
        resource.tags.some((tag) => tag.toLowerCase().includes(query))
      );
    });
  }, [resources, selectedCategory, selectedType, selectedLevel, searchQuery]);

  const clearFilters = () => {
    setSelectedCategory('All');
    setSelectedType('All Types');
    setSelectedLevel('All Levels');
    setSearchQuery('');
  };

  const handleToggleSave = async (resource: Resource) => {
    if (savingIds[resource.id]) return;
    setSavingIds((prev) => ({ ...prev, [resource.id]: true }));
    setSaveError(null);
    setFailedSaveId(null);
    try {
      const result: any = await api.toggleSaveResource(resource.id);
      const saved =
        typeof result === 'boolean'
          ? result
          : Boolean(result?.isBookmarked ?? result?.is_bookmarked ?? result?.saved);
      setResources((prev) =>
        prev.map((item) => (item.id === resource.id ? { ...item, saved } : item))
      );
      if (saved) {
        success('Resource saved', resource.title);
      } else {
        info('Bookmark removed', resource.title);
      }
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'The bookmark change was not saved.'
      );
      setFailedSaveId(resource.id);
    } finally {
      setSavingIds((prev) => {
        const next = { ...prev };
        delete next[resource.id];
        return next;
      });
    }
  };

  const retrySave = () => {
    const resource = resources.find((item) => item.id === failedSaveId);
    if (resource) {
      void handleToggleSave(resource);
    }
  };

  if (loading) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Learning resources"
          subtitle="Courses, documentation, and videos mapped to the skills you are building."
          icon={BookOpen}
        />
        <Skeleton className="h-11 w-[320px] max-w-full" />
        <Skeleton className="h-16" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-[260px]" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Learning resources"
        subtitle="Courses, documentation, and videos mapped to the skills you are building."
        badge={
          !error
            ? `${resources.length} ${resources.length === 1 ? 'resource' : 'resources'}`
            : undefined
        }
        icon={BookOpen}
        breadcrumbs={[{ label: 'Knowledge' }, { label: 'Learning resources' }]}
      />

      {error && (
        <ErrorState
          title="Resource library unavailable"
          message={error}
          onRetry={() => void load()}
        />
      )}

      {!error && (
        <>
          <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="group" aria-label="Filter by category">
            {categories.map((category) => {
              const active = selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => setSelectedCategory(category)}
                  aria-pressed={active}
                  className={`h-8 shrink-0 rounded-md border px-3 text-[11px] font-semibold transition-colors ${
                    active
                      ? 'border-accent/30 bg-accent-soft text-accent-ink'
                      : 'border-line bg-surface text-ink-soft hover:bg-well'
                  }`}
                >
                  {category}
                </button>
              );
            })}
          </div>

          <div className="surface p-3">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
              <div className="relative min-w-0 flex-1">
                <label htmlFor="resource-search" className="sr-only">
                  Search resources
                </label>
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <input
                  id="resource-search"
                  type="search"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Search titles, creators, or tags"
                  className="field-input pl-9"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
                <div className="w-full sm:w-[152px]">
                  <label htmlFor="resource-type" className="sr-only">
                    Filter by resource type
                  </label>
                  <select
                    id="resource-type"
                    value={selectedType}
                    onChange={(event) => setSelectedType(event.target.value)}
                    className="field-select"
                  >
                    {TYPE_OPTIONS.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="w-full sm:w-[152px]">
                  <label htmlFor="resource-level" className="sr-only">
                    Filter by difficulty
                  </label>
                  <select
                    id="resource-level"
                    value={selectedLevel}
                    onChange={(event) => setSelectedLevel(event.target.value)}
                    className="field-select"
                  >
                    {LEVEL_OPTIONS.map((level) => (
                      <option key={level} value={level}>
                        {level}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 lg:justify-end">
                <span className="mono text-[11px] text-ink-muted">
                  {filteredResources.length} of {resources.length}
                </span>
                <div
                  className="flex items-center gap-0.5 rounded-md border border-line bg-surface p-0.5"
                  role="group"
                  aria-label="Layout"
                >
                  <button
                    type="button"
                    onClick={() => setLayout('grid')}
                    aria-pressed={layout === 'grid'}
                    aria-label="Grid layout"
                    className={`grid h-[34px] w-[34px] place-items-center rounded transition-colors ${
                      layout === 'grid'
                        ? 'bg-accent-soft text-accent'
                        : 'text-ink-muted hover:bg-well'
                    }`}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setLayout('list')}
                    aria-pressed={layout === 'list'}
                    aria-label="List layout"
                    className={`grid h-[34px] w-[34px] place-items-center rounded transition-colors ${
                      layout === 'list'
                        ? 'bg-accent-soft text-accent'
                        : 'text-ink-muted hover:bg-well'
                    }`}
                  >
                    <List className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {saveError && (
            <ErrorState
              title="Bookmark not updated"
              message={saveError}
              onRetry={retrySave}
              compact
            />
          )}

          {resources.length === 0 ? (
            <EmptyState
              title="No resources yet"
              description="The library is empty. Reload to check for curated tracks and documentation."
              figure="drawer"
              action={
                <button type="button" onClick={() => void load()} className="btn-secondary">
                  <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
                  Reload library
                </button>
              }
            />
          ) : filteredResources.length === 0 ? (
            <EmptyState
              title="No matching resources"
              description="Nothing in the library matches these filters. Widen the search or start from all resources."
              figure="query"
              compact
              action={
                <button type="button" onClick={clearFilters} className="btn-secondary">
                  Clear filters
                </button>
              }
            />
          ) : layout === 'list' ? (
            <div className="space-y-2">
              {filteredResources.map((resource) => (
                <ResourceCard
                  key={resource.id}
                  resource={resource}
                  layout="list"
                  busy={Boolean(savingIds[resource.id])}
                  onToggleSave={handleToggleSave}
                />
              ))}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {filteredResources.map((resource) => (
                <ResourceCard
                  key={resource.id}
                  resource={resource}
                  layout="grid"
                  busy={Boolean(savingIds[resource.id])}
                  onToggleSave={handleToggleSave}
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};
