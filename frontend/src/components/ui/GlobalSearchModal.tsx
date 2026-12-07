import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  Bot,
  BookOpen,
  User,
  X,
  ArrowRight,
  LayoutDashboard,
  Route,
  Settings,
  FolderGit2,
  GraduationCap,
  Briefcase,
  Bookmark,
  BarChart3,
  MessagesSquare,
  CornerDownLeft,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { api } from '../../services/api';
import { Resource, Creator, RoadmapModule } from '../../types';

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type ResultGroup = 'Pages' | 'Roadmap' | 'Resources' | 'Creators';

interface SearchResult {
  id: string;
  group: ResultGroup;
  title: string;
  meta?: string;
  path: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  thumbnail?: string;
  action?: 'ask';
}

const PAGES: SearchResult[] = [
  { id: 'page-dashboard', group: 'Pages', title: 'Dashboard', path: '/', icon: LayoutDashboard },
  { id: 'page-roadmap', group: 'Pages', title: 'Roadmap', path: '/roadmap', icon: Route },
  { id: 'page-assistant', group: 'Pages', title: 'AI Assistant', path: '/assistant', icon: Bot },
  { id: 'page-academics', group: 'Pages', title: 'Academics', path: '/academics', icon: GraduationCap },
  { id: 'page-projects', group: 'Pages', title: 'Projects', path: '/projects', icon: FolderGit2 },
  { id: 'page-resources', group: 'Pages', title: 'Resources', path: '/resources', icon: BookOpen },
  { id: 'page-bookmarks', group: 'Pages', title: 'Bookmarks', path: '/bookmarks', icon: Bookmark },
  { id: 'page-career', group: 'Pages', title: 'Career', path: '/career', icon: Briefcase },
  { id: 'page-progress', group: 'Pages', title: 'Progress', path: '/progress', icon: BarChart3 },
  { id: 'page-community', group: 'Pages', title: 'Community', path: '/community', icon: MessagesSquare },
  { id: 'page-settings', group: 'Pages', title: 'Settings', path: '/settings', icon: Settings },
];

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({ isOpen, onClose }) => {
  const [query, setQuery] = useState('');
  const [resources, setResources] = useState<Resource[]>([]);
  const [creators, setCreators] = useState<Creator[]>([]);
  const [modules, setModules] = useState<RoadmapModule[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const loadIndex = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [resourceList, creatorList, roadmap] = await Promise.all([
        api.getResources(),
        api.getCreators(),
        api.getRoadmap(),
      ]);
      setResources(resourceList || []);
      setCreators(creatorList || []);
      setModules(roadmap?.modules || []);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Search index unavailable.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setActiveIndex(0);
    void loadIndex();
    const timer = window.setTimeout(() => inputRef.current?.focus(), 30);
    return () => window.clearTimeout(timer);
  }, [isOpen, loadIndex]);

  useEffect(() => {
    if (!isOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen]);

  const trimmed = query.trim().toLowerCase();

  const results = useMemo<SearchResult[]>(() => {
    const matches = (value: string | undefined) =>
      !trimmed || (value || '').toLowerCase().includes(trimmed);

    const pageResults = PAGES.filter((page) => matches(page.title));

    const moduleResults: SearchResult[] = modules
      .filter((module) => matches(module.title))
      .slice(0, 4)
      .map((module) => ({
        id: `module-${module.id}`,
        group: 'Roadmap',
        title: module.title,
        meta: `${module.completedTasks}/${module.totalTasks} tasks · ${module.status}`,
        path: '/roadmap',
        icon: Route,
      }));

    const resourceResults: SearchResult[] = resources
      .filter(
        (resource) =>
          matches(resource.title) || matches(resource.category) || matches(resource.creator)
      )
      .slice(0, 5)
      .map((resource) => ({
        id: `resource-${resource.id}`,
        group: 'Resources',
        title: resource.title,
        meta: [resource.creator || resource.platform, resource.duration]
          .filter(Boolean)
          .join(' · '),
        path: '/resources',
        icon: BookOpen,
        thumbnail: resource.thumbnailUrl,
      }));

    const creatorResults: SearchResult[] = creators
      .filter(
        (creator) =>
          matches(creator.name) ||
          matches(creator.handle) ||
          creator.tags?.some((tag) => matches(tag))
      )
      .slice(0, 4)
      .map((creator) => ({
        id: `creator-${creator.id}`,
        group: 'Creators',
        title: creator.name,
        meta: [creator.handle, creator.followers].filter(Boolean).join(' · '),
        path: '/creators',
        icon: User,
        thumbnail: creator.avatarUrl,
      }));

    const all = [
      ...pageResults,
      ...moduleResults,
      ...resourceResults,
      ...creatorResults,
    ];

    if (trimmed) {
      all.unshift({
        id: 'ask-assistant',
        group: 'Pages',
        title: `Ask Assistant: “${query.trim()}”`,
        meta: 'Open a conversation with this prompt',
        path: `/assistant?prompt=${encodeURIComponent(query.trim())}`,
        icon: Bot,
        action: 'ask',
      });
    }

    return all;
  }, [trimmed, query, modules, resources, creators]);

  useEffect(() => {
    setActiveIndex(0);
  }, [trimmed]);

  useEffect(() => {
    if (!listRef.current) return;
    const active = listRef.current.querySelector<HTMLElement>(
      `[data-index="${activeIndex}"]`
    );
    active?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  const selectResult = (result: SearchResult) => {
    navigate(result.path);
    onClose();
  };

  if (!isOpen) return null;

  const grouped = results.reduce<Record<string, { result: SearchResult; index: number }[]>>(
    (accumulator, result, index) => {
      const key = result.action === 'ask' ? 'Ask Assistant' : result.group;
      accumulator[key] = accumulator[key] || [];
      accumulator[key].push({ result, index });
      return accumulator;
    },
    {}
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-ink/35 px-4 pt-[12vh] animate-fade-in"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Global search"
        className="flex max-h-[70vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-line bg-surface shadow-[var(--shadow-overlay)] animate-scale-in"
      >
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search className="h-[18px] w-[18px] shrink-0 text-ink-muted" strokeWidth={1.75} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') {
                event.preventDefault();
                setActiveIndex((index) => Math.min(index + 1, results.length - 1));
              } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                setActiveIndex((index) => Math.max(index - 1, 0));
              } else if (event.key === 'Enter') {
                event.preventDefault();
                if (results[activeIndex]) selectResult(results[activeIndex]);
              } else if (event.key === 'Escape') {
                event.preventDefault();
                onClose();
              }
            }}
            placeholder="Search pages, roadmaps, resources and creators"
            aria-label="Search"
            className="h-12 w-full bg-transparent text-[14px] text-ink outline-none placeholder:text-ink-muted"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              className="btn-icon h-7 w-7"
              aria-label="Clear search"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          )}
          <kbd className="hidden rounded border border-line bg-well px-1.5 py-0.5 text-[10px] font-medium text-ink-muted sm:block">
            ESC
          </kbd>
        </div>

        <div ref={listRef} className="flex-1 overflow-y-auto p-2">
          {loading && (
            <div className="space-y-2 p-2">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="flex items-center gap-3 rounded-md p-2">
                  <div className="h-7 w-7 animate-pulse rounded bg-well" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-3 w-1/2 animate-pulse rounded bg-well" />
                    <div className="h-2.5 w-1/3 animate-pulse rounded bg-well" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {!loading && loadError && (
            <div className="m-2 rounded-md border border-danger/20 bg-danger-soft p-3">
              <div className="flex items-start gap-2 text-[12px] text-danger">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
                <span>Search index could not be loaded. Page results are still available.</span>
              </div>
              <button
                type="button"
                onClick={loadIndex}
                className="btn-secondary mt-2 h-8 text-[12px]"
              >
                <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
                Retry
              </button>
            </div>
          )}

          {!loading && results.length === 0 && (
            <div className="px-4 py-12 text-center">
              <Search className="mx-auto h-5 w-5 text-ink-muted" strokeWidth={1.75} />
              <p className="mt-2 text-[13px] font-medium text-ink">No matches</p>
              <p className="mt-1 text-[12px] text-ink-muted">
                Try a topic, a creator, or “what should I learn next”.
              </p>
            </div>
          )}

          {!loading &&
            Object.entries(grouped).map(([group, entries]) => (
              <div key={group} className="mb-1.5 last:mb-0">
                <div className="px-2.5 pb-1 pt-2 text-[10px] font-medium text-ink-muted">
                  {group}
                </div>
                {entries.map(({ result, index }) => {
                  const Icon = result.icon;
                  const active = index === activeIndex;
                  return (
                    <button
                      key={result.id}
                      type="button"
                      data-index={index}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => selectResult(result)}
                      className={`flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left transition-colors ${
                        active ? 'bg-accent-soft' : 'hover:bg-well/70'
                      }`}
                    >
                      {result.thumbnail ? (
                        <img
                          src={result.thumbnail}
                          alt=""
                          className="h-7 w-7 shrink-0 rounded border border-line object-cover"
                        />
                      ) : (
                        <span
                          className={`grid h-7 w-7 shrink-0 place-items-center rounded border ${
                            active
                              ? 'border-accent/20 bg-surface text-accent-ink'
                              : 'border-line bg-well text-ink-soft'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12px] font-medium text-ink">
                          {result.title}
                        </span>
                        {result.meta && (
                          <span className="block truncate text-[11px] text-ink-muted">
                            {result.meta}
                          </span>
                        )}
                      </span>
                      <ArrowRight
                        className={`h-3.5 w-3.5 shrink-0 ${
                          active ? 'text-accent' : 'text-transparent'
                        }`}
                        strokeWidth={1.75}
                      />
                    </button>
                  );
                })}
              </div>
            ))}
        </div>

        <div className="flex items-center justify-between border-t border-line bg-well/50 px-4 py-2 text-[11px] text-ink-muted">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <kbd className="rounded border border-line bg-surface px-1 py-0.5 text-[10px]">↑</kbd>
              <kbd className="rounded border border-line bg-surface px-1 py-0.5 text-[10px]">↓</kbd>
              to navigate
            </span>
            <span className="flex items-center gap-1">
              <CornerDownLeft className="h-3 w-3" strokeWidth={1.75} />
              to open
            </span>
          </div>
          <span>Student OS search</span>
        </div>
      </div>
    </div>
  );
};
