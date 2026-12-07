import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Heart,
  MessageSquare,
  PenLine,
  Send,
  Users2,
} from 'lucide-react';
import { api } from '../services/api';
import { PageHeader } from '../components/ui/PageHeader';
import { Skeleton } from '../components/ui/Skeleton';
import { ErrorState } from '../components/ui/ErrorState';
import { EmptyState } from '../components/ui/EmptyState';
import { useToast } from '../components/ui/Toast';

interface PostView {
  id: string;
  authorName: string;
  category: string;
  title: string;
  body: string;
  createdAt?: string;
  upvotes: number;
  replies: number;
  hasUpvoted: boolean;
}

const CATEGORIES = [
  'All',
  'General',
  'AI/ML',
  'DevOps',
  'Web Dev',
  'Projects',
  'DSA',
  'Career & Jobs',
];

const COMPOSE_CATEGORIES = CATEGORIES.filter((category) => category !== 'All');

/** `/community/posts` returns `content`, `upvotes`, `replies` and `hasUpvoted`. */
function normalizePost(raw: any): PostView {
  return {
    id: String(raw?.id ?? ''),
    authorName:
      raw?.authorName || raw?.author_name || raw?.author || 'Student',
    category: raw?.category || 'General',
    title: raw?.title || 'Untitled discussion',
    body: raw?.content ?? raw?.body ?? '',
    createdAt: raw?.createdAt || raw?.created_at || undefined,
    upvotes: Number(raw?.upvotes ?? raw?.likesCount ?? 0) || 0,
    replies: Number(raw?.replies ?? raw?.reply_count ?? raw?.commentsCount ?? 0) || 0,
    hasUpvoted: Boolean(raw?.hasUpvoted ?? raw?.has_upvoted ?? raw?.isLiked),
  };
}

function relativeTime(value?: string) {
  if (!value) return '';
  const then = new Date(value).getTime();
  if (Number.isNaN(then)) return '';
  const diff = Math.max(0, Date.now() - then);
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(then).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function initials(name: string) {
  const words = name
    .replace(/[^A-Za-z0-9 ]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'S';
  return words
    .slice(0, 2)
    .map((word) => word.charAt(0))
    .join('')
    .toUpperCase();
}

export const Community: React.FC = () => {
  const { success } = useToast();

  const [posts, setPosts] = useState<PostView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedCategory, setSelectedCategory] = useState('All');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [postCategory, setPostCategory] = useState('General');
  const [submitting, setSubmitting] = useState(false);
  const [composeError, setComposeError] = useState<string | null>(null);

  const [votingIds, setVotingIds] = useState<Record<string, boolean>>({});
  const [voteErrors, setVoteErrors] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setVoteErrors({});
    try {
      const data = await api.getCommunityPosts();
      setPosts((Array.isArray(data) ? data : []).map(normalizePost));
    } catch (err) {
      setPosts([]);
      setError(
        err instanceof Error ? err.message : 'The community feed could not be loaded.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredPosts = useMemo(() => {
    if (selectedCategory === 'All') return posts;
    return posts.filter((post) =>
      post.category.toLowerCase().includes(selectedCategory.toLowerCase())
    );
  }, [posts, selectedCategory]);

  const totalReplies = useMemo(
    () => posts.reduce((total, post) => total + post.replies, 0),
    [posts]
  );
  const myUpvotes = useMemo(
    () => posts.filter((post) => post.hasUpvoted).length,
    [posts]
  );

  const canSubmit = title.trim().length > 0 && body.trim().length > 0 && !submitting;

  const handleCreate = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (!title.trim() || !body.trim() || submitting) return;

    const nextTitle = title.trim();
    const nextBody = body.trim();
    setSubmitting(true);
    setComposeError(null);

    try {
      const created: any = await api.createPost(nextTitle, nextBody, postCategory);
      const normalized = normalizePost({
        ...created,
        title: created?.title || nextTitle,
        content: created?.content ?? nextBody,
        category: created?.category || postCategory,
        authorName: created?.authorName || created?.author_name || created?.author,
        createdAt: created?.createdAt || new Date().toISOString(),
        replies: created?.replies ?? 0,
        hasUpvoted: created?.hasUpvoted ?? true,
      });

      setPosts((prev) => [normalized, ...prev]);
      setTitle('');
      setBody('');
      setSelectedCategory('All');
      success('Discussion published', 'Your post is now in the community feed.');
    } catch (err) {
      setComposeError(
        err instanceof Error ? err.message : 'Your post could not be published.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleLike = async (post: PostView) => {
    if (votingIds[post.id]) return;

    setVotingIds((prev) => ({ ...prev, [post.id]: true }));
    setVoteErrors((prev) => {
      const next = { ...prev };
      delete next[post.id];
      return next;
    });

    try {
      const result: any = await api.toggleLikePost(post.id);
      const upvotes = Number(result?.upvotes);
      const hasUpvoted = Boolean(
        result?.hasUpvoted ?? result?.has_upvoted ?? !post.hasUpvoted
      );

      setPosts((prev) =>
        prev.map((item) =>
          item.id === post.id
            ? {
                ...item,
                hasUpvoted,
                upvotes: Number.isFinite(upvotes)
                  ? upvotes
                  : Math.max(0, item.upvotes + (hasUpvoted ? 1 : -1)),
              }
            : item
        )
      );
    } catch (err) {
      setVoteErrors((prev) => ({
        ...prev,
        [post.id]:
          err instanceof Error ? err.message : 'The vote was not recorded.',
      }));
    } finally {
      setVotingIds((prev) => {
        const next = { ...prev };
        delete next[post.id];
        return next;
      });
    }
  };

  const focusComposer = () => {
    document.getElementById('post-title')?.focus();
  };

  if (loading) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Community"
          subtitle="Questions, build logs, and reviews from students working through the same material."
          icon={Users2}
        />
        <Skeleton className="h-11 w-[340px] max-w-full" />
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-8">
            <Skeleton className="h-[240px]" />
            <Skeleton className="h-[180px]" />
            <Skeleton className="h-[180px]" />
          </div>
          <Skeleton className="h-[260px] lg:col-span-4" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Community"
        subtitle="Questions, build logs, and reviews from students working through the same material."
        badge={
          !error
            ? `${posts.length} ${posts.length === 1 ? 'thread' : 'threads'}`
            : undefined
        }
        icon={Users2}
        breadcrumbs={[{ label: 'Knowledge' }, { label: 'Community' }]}
      />

      {error && (
        <ErrorState
          title="Community feed unavailable"
          message={error}
          onRetry={() => void load()}
        />
      )}

      {!error && (
        <>
          <div
            className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1"
            role="group"
            aria-label="Filter posts by category"
          >
            {CATEGORIES.map((category) => {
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

          <div className="grid gap-5 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-8">
              <section className="surface p-4 sm:p-5">
                <div className="flex items-center gap-2">
                  <PenLine className="h-4 w-4 text-accent" strokeWidth={1.75} />
                  <h2 className="text-[13px] font-semibold text-ink">Start a discussion</h2>
                </div>

                <form onSubmit={handleCreate} className="mt-3 space-y-3">
                  <div>
                    <label htmlFor="post-title" className="field-label">
                      Title
                    </label>
                    <input
                      id="post-title"
                      type="text"
                      value={title}
                      onChange={(event) => setTitle(event.target.value)}
                      placeholder="What did you build, break, or learn?"
                      maxLength={140}
                      className="field-input"
                    />
                  </div>

                  <div>
                    <label htmlFor="post-body" className="field-label">
                      Details
                    </label>
                    <textarea
                      id="post-body"
                      rows={4}
                      value={body}
                      onChange={(event) => setBody(event.target.value)}
                      placeholder="Include the context, what you tried, and where you are stuck."
                      className="field-textarea resize-y"
                    />
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div className="w-full sm:w-48">
                      <label htmlFor="post-category" className="field-label">
                        Category
                      </label>
                      <select
                        id="post-category"
                        value={postCategory}
                        onChange={(event) => setPostCategory(event.target.value)}
                        className="field-select"
                      >
                        {COMPOSE_CATEGORIES.map((category) => (
                          <option key={category} value={category}>
                            {category}
                          </option>
                        ))}
                      </select>
                    </div>

                    <button
                      type="submit"
                      disabled={!canSubmit}
                      className="btn-primary"
                    >
                      <Send className="h-3.5 w-3.5" strokeWidth={1.75} />
                      {submitting ? 'Publishing' : 'Publish'}
                    </button>
                  </div>

                  {composeError && (
                    <ErrorState
                      title="Post not published"
                      message={composeError}
                      onRetry={() => void handleCreate()}
                      compact
                    />
                  )}
                </form>
              </section>

              {posts.length === 0 ? (
                <EmptyState
                  title="No discussions yet"
                  description="The feed is empty. Start with what you built this week or a blocker you are working through."
                  figure="query"
                  action={
                    <button type="button" onClick={focusComposer} className="btn-secondary">
                      Write the first post
                    </button>
                  }
                />
              ) : filteredPosts.length === 0 ? (
                <EmptyState
                  title={`No posts in ${selectedCategory}`}
                  description="Nothing has been posted in this category yet. Switch back to all threads."
                  figure="query"
                  compact
                  action={
                    <button
                      type="button"
                      onClick={() => setSelectedCategory('All')}
                      className="btn-secondary"
                    >
                      View all threads
                    </button>
                  }
                />
              ) : (
                <div className="space-y-3">
                  {filteredPosts.map((post) => {
                    const busy = Boolean(votingIds[post.id]);
                    const voteError = voteErrors[post.id];
                    const timestamp = relativeTime(post.createdAt);
                    return (
                      <article key={post.id} className="surface p-4 sm:p-5">
                        <header className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line bg-well text-[11px] font-semibold text-ink-soft"
                              aria-hidden="true"
                            >
                              {initials(post.authorName)}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-[12px] font-semibold text-ink">
                                {post.authorName}
                              </p>
                              {timestamp && (
                                <p className="mono text-[11px] text-ink-muted">{timestamp}</p>
                              )}
                            </div>
                          </div>
                          <span className="badge shrink-0">{post.category}</span>
                        </header>

                        <h2 className="mt-3 break-words text-[15px] font-semibold leading-snug text-ink">
                          {post.title}
                        </h2>
                        {post.body && (
                          <p className="mt-1.5 whitespace-pre-line break-words text-[13px] leading-relaxed text-ink-soft">
                            {post.body}
                          </p>
                        )}

                        <footer className="mt-4 flex flex-wrap items-center gap-4 border-t border-line pt-3">
                          <button
                            type="button"
                            onClick={() => void handleToggleLike(post)}
                            disabled={busy}
                            aria-pressed={post.hasUpvoted}
                            aria-busy={busy}
                            aria-label={
                              post.hasUpvoted
                                ? `Remove like from ${post.title}. ${post.upvotes} ${
                                    post.upvotes === 1 ? 'like' : 'likes'
                                  }.`
                                : `Like ${post.title}. ${post.upvotes} ${
                                    post.upvotes === 1 ? 'like' : 'likes'
                                  }.`
                            }
                            className={`inline-flex h-9 items-center gap-1.5 rounded-md px-2 text-[11px] font-medium transition-colors disabled:opacity-60 ${
                              post.hasUpvoted
                                ? 'text-accent'
                                : 'text-ink-soft hover:bg-well hover:text-ink'
                            }`}
                          >
                            <Heart
                              className={`h-3.5 w-3.5 ${
                                post.hasUpvoted ? 'fill-accent text-accent' : ''
                              }`}
                              strokeWidth={1.75}
                            />
                            <span className="mono">{post.upvotes}</span>
                          </button>

                          <span className="inline-flex items-center gap-1.5 text-[11px] text-ink-muted">
                            <MessageSquare
                              className="h-3.5 w-3.5"
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                            <span className="mono">{post.replies}</span>
                            <span>{post.replies === 1 ? 'reply' : 'replies'}</span>
                          </span>
                        </footer>

                        {voteError && (
                          <div
                            role="alert"
                            className="mt-2 flex items-start justify-between gap-2 rounded-md border border-danger/20 bg-danger-soft px-2.5 py-2"
                          >
                            <p className="text-[11px] leading-snug text-danger">{voteError}</p>
                            <button
                              type="button"
                              onClick={() => void handleToggleLike(post)}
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
            </div>

            <aside className="space-y-3 lg:col-span-4">
              <section className="surface p-4">
                <h2 className="text-[13px] font-semibold text-ink">All threads</h2>
                <dl className="mt-3 space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <dt className="text-[11px] text-ink-muted">Threads</dt>
                    <dd className="mono text-[12px] font-semibold text-ink">{posts.length}</dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <dt className="text-[11px] text-ink-muted">Replies</dt>
                    <dd className="mono text-[12px] font-semibold text-ink">{totalReplies}</dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <dt className="text-[11px] text-ink-muted">Your upvotes</dt>
                    <dd className="mono text-[12px] font-semibold text-ink">{myUpvotes}</dd>
                  </div>
                </dl>
              </section>

              <section className="surface p-4">
                <h2 className="text-[13px] font-semibold text-ink">Posting guidelines</h2>
                <ul className="mt-2 space-y-2 text-[12px] leading-relaxed text-ink-soft">
                  <li>Lead with what you built or tried.</li>
                  <li>Include the error text and the smallest reproduction.</li>
                  <li>Reply with context, not just a link.</li>
                </ul>
              </section>
            </aside>
          </div>
        </>
      )}
    </div>
  );
};
