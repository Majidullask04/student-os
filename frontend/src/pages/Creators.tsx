import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  Search,
  UserCheck,
  UserPlus,
  Users2,
} from 'lucide-react';
import { api } from '../services/api';
import { Creator } from '../types';
import { PageHeader } from '../components/ui/PageHeader';
import { Skeleton } from '../components/ui/Skeleton';
import { ErrorState } from '../components/ui/ErrorState';
import { EmptyState } from '../components/ui/EmptyState';
import { useToast } from '../components/ui/Toast';

interface CreatorView extends Creator {
  followerCount?: number;
}

/** Backend sends both snake_case and camelCase; some rows omit categories. */
function normalizeCreator(raw: any): CreatorView {
  const followerCount = Number(raw?.followerCount ?? raw?.follower_count);
  return {
    ...raw,
    id: String(raw?.id ?? ''),
    name: raw?.name || 'Unnamed creator',
    handle: raw?.handle || '',
    avatarUrl: raw?.avatarUrl || raw?.avatar_url || '',
    verified: Boolean(raw?.verified),
    followers: raw?.followers || '',
    followerCount: Number.isFinite(followerCount) ? followerCount : undefined,
    platform: raw?.platform || 'Web',
    categories: Array.isArray(raw?.categories) ? raw.categories : [],
    tags: Array.isArray(raw?.tags) ? raw.tags : [],
    bio: raw?.bio || '',
    featuredSeries: raw?.featuredSeries || raw?.featured_series || [],
    whyRelevant: raw?.whyRelevant || raw?.why_relevant || '',
    isFollowing: Boolean(raw?.isFollowing ?? raw?.is_following),
    roadmapCoverage: raw?.roadmapCoverage || raw?.roadmap_coverage || {},
  } as CreatorView;
}

function formatFollowers(count?: number, fallback?: string) {
  if (Number.isFinite(count) && (count as number) > 0) {
    return new Intl.NumberFormat(undefined, {
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(count as number);
  }
  return fallback || '0';
}

function initials(name: string) {
  const words = name
    .replace(/[^A-Za-z0-9 ]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'C';
  return words
    .slice(0, 2)
    .map((word) => word.charAt(0))
    .join('')
    .toUpperCase();
}

export const Creators: React.FC = () => {
  const { success, info } = useToast();

  const [creators, setCreators] = useState<CreatorView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedTopic, setSelectedTopic] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  const [busyIds, setBusyIds] = useState<Record<string, boolean>>({});
  const [followErrors, setFollowErrors] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setFollowErrors({});
    try {
      const data = await api.getCreators();
      const list = (Array.isArray(data) ? data : []).map(normalizeCreator);
      setCreators(list);
      setSelectedTopic((current) =>
        current === 'All' ||
        list.some((creator) =>
          creator.tags.some((tag) => tag.toLowerCase() === current.toLowerCase())
        )
          ? current
          : 'All'
      );
    } catch (err) {
      setCreators([]);
      setError(
        err instanceof Error ? err.message : 'The creator feed could not be loaded.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const topics = useMemo(() => {
    const counts = new Map<string, number>();
    creators.forEach((creator) => {
      creator.tags.forEach((tag) => {
        counts.set(tag, (counts.get(tag) || 0) + 1);
      });
    });
    const ranked = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 10)
      .map(([tag]) => tag);
    return ['All', ...ranked];
  }, [creators]);

  const filteredCreators = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return creators.filter((creator) => {
      if (
        selectedTopic !== 'All' &&
        !creator.tags.some(
          (tag) => tag.toLowerCase() === selectedTopic.toLowerCase()
        ) &&
        !creator.categories.some(
          (category) => category.toLowerCase() === selectedTopic.toLowerCase()
        )
      ) {
        return false;
      }
      if (!query) return true;
      return (
        creator.name.toLowerCase().includes(query) ||
        creator.handle.toLowerCase().includes(query) ||
        creator.bio.toLowerCase().includes(query) ||
        creator.tags.some((tag) => tag.toLowerCase().includes(query))
      );
    });
  }, [creators, selectedTopic, searchQuery]);

  const clearFilters = () => {
    setSelectedTopic('All');
    setSearchQuery('');
  };

  const handleToggleFollow = async (creator: CreatorView) => {
    if (busyIds[creator.id]) return;

    setBusyIds((prev) => ({ ...prev, [creator.id]: true }));
    setFollowErrors((prev) => {
      const next = { ...prev };
      delete next[creator.id];
      return next;
    });

    try {
      const result: any = await api.toggleFollowCreator(creator.id);
      const isFollowing = Boolean(
        result?.isFollowing ?? result?.is_following ?? !creator.isFollowing
      );
      const followerCount = Number(
        result?.followerCount ?? result?.follower_count
      );

      setCreators((prev) =>
        prev.map((item) =>
          item.id === creator.id
            ? {
                ...item,
                isFollowing,
                followerCount: Number.isFinite(followerCount)
                  ? followerCount
                  : item.followerCount,
              }
            : item
        )
      );

      if (isFollowing) {
        success('Following', creator.name);
      } else {
        info('Unfollowed', creator.name);
      }
    } catch (err) {
      setFollowErrors((prev) => ({
        ...prev,
        [creator.id]:
          err instanceof Error ? err.message : 'Follow state was not updated.',
      }));
    } finally {
      setBusyIds((prev) => {
        const next = { ...prev };
        delete next[creator.id];
        return next;
      });
    }
  };

  if (loading) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Creators"
          subtitle="Educators and builders worth following, with the topics they cover."
          icon={Users2}
        />
        <Skeleton className="h-11 w-[360px] max-w-full" />
        <Skeleton className="h-16" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-[220px]" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Creators"
        subtitle="Educators and builders worth following, with the topics they cover."
        badge={
          !error
            ? `${creators.length} ${creators.length === 1 ? 'creator' : 'creators'}`
            : undefined
        }
        icon={Users2}
        breadcrumbs={[{ label: 'Knowledge' }, { label: 'Creators' }]}
      />

      {error && (
        <ErrorState
          title="Creator feed unavailable"
          message={error}
          onRetry={() => void load()}
        />
      )}

      {!error && (
        <>
          {topics.length > 1 && (
            <div
              className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1"
              role="group"
              aria-label="Filter creators by topic"
            >
              {topics.map((topic) => {
                const active = selectedTopic === topic;
                return (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => setSelectedTopic(topic)}
                    aria-pressed={active}
                    className={`h-8 shrink-0 rounded-md border px-3 text-[11px] font-semibold transition-colors ${
                      active
                        ? 'border-accent/30 bg-accent-soft text-accent-ink'
                        : 'border-line bg-surface text-ink-soft hover:bg-well'
                    }`}
                  >
                    {topic}
                  </button>
                );
              })}
            </div>
          )}

          <div className="surface flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
            <div className="relative min-w-0 flex-1">
              <label htmlFor="creator-search" className="sr-only">
                Search creators
              </label>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <input
                id="creator-search"
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search names, handles, or topics"
                className="field-input pl-9"
              />
            </div>
            <span className="mono shrink-0 text-[11px] text-ink-muted">
              {filteredCreators.length} of {creators.length}
            </span>
          </div>

          {creators.length === 0 ? (
            <EmptyState
              title="No creators yet"
              description="The creator feed is empty. Reload to check for new educators and builders."
              figure="query"
              action={
                <button type="button" onClick={() => void load()} className="btn-secondary">
                  Reload feed
                </button>
              }
            />
          ) : filteredCreators.length === 0 ? (
            <EmptyState
              title="No matching creators"
              description="No creator matches these filters. Clear the search and topic to see the full feed."
              figure="query"
              compact
              action={
                <button type="button" onClick={clearFilters} className="btn-secondary">
                  Clear filters
                </button>
              }
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {filteredCreators.map((creator) => {
                const busy = Boolean(busyIds[creator.id]);
                const followError = followErrors[creator.id];
                return (
                  <article key={creator.id} className="surface flex h-full flex-col p-4">
                    <div className="flex items-start gap-3">
                      {creator.avatarUrl ? (
                        <img
                          src={creator.avatarUrl}
                          alt=""
                          loading="lazy"
                          className="h-10 w-10 shrink-0 rounded-full border border-line object-cover"
                        />
                      ) : (
                        <span
                          className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line bg-well text-[12px] font-semibold text-ink-soft"
                          aria-hidden="true"
                        >
                          {initials(creator.name)}
                        </span>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <h2 className="truncate text-[14px] font-semibold text-ink">
                            {creator.name}
                          </h2>
                          {creator.verified && (
                            <BadgeCheck
                              className="h-4 w-4 shrink-0 text-accent"
                              strokeWidth={1.75}
                              role="img"
                              aria-label="Verified creator"
                            />
                          )}
                        </div>
                        <p className="mono truncate text-[11px] text-ink-muted">
                          {creator.handle}
                        </p>
                        <p className="mt-1 flex items-center gap-1.5 text-[11px] text-ink-soft">
                          <Users2
                            className="h-3 w-3 text-ink-muted"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <span className="mono">
                            {formatFollowers(creator.followerCount, creator.followers)}
                          </span>
                          <span className="text-ink-muted">followers</span>
                          <span className="text-ink-muted" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-ink-muted">{creator.platform}</span>
                        </p>
                      </div>
                    </div>

                    {creator.tags.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {creator.tags.slice(0, 4).map((tag) => (
                          <span key={tag} className="badge max-w-full truncate">
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}

                    {creator.bio && (
                      <p className="mt-2.5 line-clamp-3 text-[12px] leading-relaxed text-ink-soft">
                        {creator.bio}
                      </p>
                    )}

                    <div className="mt-auto flex items-center justify-end gap-2 pt-4">
                      <button
                        type="button"
                        onClick={() => void handleToggleFollow(creator)}
                        disabled={busy}
                        aria-pressed={creator.isFollowing}
                        aria-busy={busy}
                        aria-label={
                          creator.isFollowing
                            ? `Unfollow ${creator.name}`
                            : `Follow ${creator.name}`
                        }
                        className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-[11px] font-semibold transition-colors disabled:opacity-60 ${
                          creator.isFollowing
                            ? 'border-accent/30 bg-accent-soft text-accent-ink'
                            : 'border-line-strong bg-surface text-ink hover:bg-well'
                        }`}
                      >
                        {creator.isFollowing ? (
                          <UserCheck className="h-3.5 w-3.5" strokeWidth={1.75} />
                        ) : (
                          <UserPlus className="h-3.5 w-3.5" strokeWidth={1.75} />
                        )}
                        {busy ? 'Saving' : creator.isFollowing ? 'Following' : 'Follow'}
                      </button>
                    </div>

                    {followError && (
                      <div
                        role="alert"
                        className="mt-2 flex items-start justify-between gap-2 rounded-md border border-danger/20 bg-danger-soft px-2.5 py-2"
                      >
                        <p className="text-[11px] leading-snug text-danger">{followError}</p>
                        <button
                          type="button"
                          onClick={() => void handleToggleFollow(creator)}
                          className="shrink-0 text-[11px] font-semibold text-danger underline underline-offset-2"
                        >
                          Retry
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
};
