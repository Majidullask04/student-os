import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, BookOpen, ExternalLink, Trash2 } from 'lucide-react';
import { api } from '../services/api';
import { PageHeader } from '../components/ui/PageHeader';
import { Skeleton } from '../components/ui/Skeleton';
import { ErrorState } from '../components/ui/ErrorState';
import { EmptyState } from '../components/ui/EmptyState';
import { useToast } from '../components/ui/Toast';

interface SavedItem {
  id: string;
  itemType: string;
  itemId: string;
  title: string;
  url?: string;
  tags: string[];
  notes?: string;
  createdAt?: string;
}

/**
 * `/bookmarks` returns a polymorphic bookmark row (bookmark id + item id), not a
 * Resource. Keep the bookmark id for DELETE and normalise the snake/camel pairs.
 */
function normalizeBookmark(raw: any): SavedItem {
  return {
    id: String(raw?.id ?? ''),
    itemType: String(raw?.itemType ?? raw?.item_type ?? 'item').toLowerCase(),
    itemId: String(raw?.itemId ?? raw?.item_id ?? ''),
    title: raw?.title || 'Untitled bookmark',
    url: raw?.url || undefined,
    tags: Array.isArray(raw?.tags) ? raw.tags : [],
    notes: raw?.notes || undefined,
    createdAt: raw?.createdAt || raw?.created_at || undefined,
  };
}

function formatDate(value?: string) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function typeLabel(type: string) {
  if (!type) return 'Item';
  return type.charAt(0).toUpperCase() + type.slice(1);
}

export const Bookmarks: React.FC = () => {
  const { info } = useToast();

  const [bookmarks, setBookmarks] = useState<SavedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [removingIds, setRemovingIds] = useState<Record<string, boolean>>({});
  const [removeError, setRemoveError] = useState<{ id: string; message: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setRemoveError(null);
    try {
      const data = await api.getBookmarks();
      setBookmarks((Array.isArray(data) ? data : []).map(normalizeBookmark));
    } catch (err) {
      setBookmarks([]);
      setError(
        err instanceof Error ? err.message : 'Your saved items could not be loaded.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRemove = async (bookmark: SavedItem) => {
    if (removingIds[bookmark.id]) return;
    setRemovingIds((prev) => ({ ...prev, [bookmark.id]: true }));
    setRemoveError(null);
    try {
      await api.deleteBookmark(bookmark.id);
      setBookmarks((prev) => prev.filter((item) => item.id !== bookmark.id));
      info('Bookmark removed', bookmark.title);
    } catch (err) {
      setRemoveError({
        id: bookmark.id,
        message:
          err instanceof Error ? err.message : 'The bookmark could not be removed.',
      });
    } finally {
      setRemovingIds((prev) => {
        const next = { ...prev };
        delete next[bookmark.id];
        return next;
      });
    }
  };

  const retryRemove = () => {
    const bookmark = bookmarks.find((item) => item.id === removeError?.id);
    if (bookmark) {
      void handleRemove(bookmark);
    }
  };

  if (loading) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Bookmarks"
          subtitle="Everything you have saved across resources, creators, and the workspace."
          icon={Bookmark}
        />
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-[72px]" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Bookmarks"
        subtitle="Everything you have saved across resources, creators, and the workspace."
        badge={
          !error
            ? `${bookmarks.length} ${bookmarks.length === 1 ? 'saved item' : 'saved items'}`
            : undefined
        }
        icon={Bookmark}
        breadcrumbs={[{ label: 'Workspace' }, { label: 'Bookmarks' }]}
      />

      {error && (
        <ErrorState
          title="Bookmarks unavailable"
          message={error}
          onRetry={() => void load()}
        />
      )}

      {!error && removeError && (
        <ErrorState
          title="Bookmark not removed"
          message={removeError.message}
          onRetry={retryRemove}
          compact
        />
      )}

      {!error && bookmarks.length === 0 && (
        <EmptyState
          title="No bookmarks saved yet"
          description="Save a resource, creator, or workspace item and it will collect here for later reading."
          figure="basket"
          action={
            <Link to="/resources" className="btn-primary">
              <BookOpen className="h-3.5 w-3.5" strokeWidth={1.75} />
              Browse resources
            </Link>
          }
        />
      )}

      {!error && bookmarks.length > 0 && (
        <ul className="surface divide-y divide-line overflow-hidden">
          {bookmarks.map((bookmark) => {
            const busy = Boolean(removingIds[bookmark.id]);
            const savedDate = formatDate(bookmark.createdAt);
            return (
              <li
                key={bookmark.id}
                className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="badge">{typeLabel(bookmark.itemType)}</span>
                    {savedDate && (
                      <span className="mono text-[11px] text-ink-muted">Saved {savedDate}</span>
                    )}
                  </div>

                  {bookmark.url ? (
                    <a
                      href={bookmark.url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 block truncate text-[14px] font-semibold text-ink transition-colors hover:text-accent"
                    >
                      {bookmark.title}
                    </a>
                  ) : (
                    <p className="mt-1 truncate text-[14px] font-semibold text-ink">
                      {bookmark.title}
                    </p>
                  )}

                  {bookmark.tags.length > 0 && (
                    <p className="mt-1 truncate text-[11px] text-ink-muted">
                      {bookmark.tags.slice(0, 5).join(' · ')}
                    </p>
                  )}

                  {bookmark.notes && (
                    <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-ink-soft">
                      {bookmark.notes}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => void handleRemove(bookmark)}
                    disabled={busy}
                    aria-label={
                      busy
                        ? `Removing bookmark: ${bookmark.title}`
                        : `Remove bookmark: ${bookmark.title}`
                    }
                    aria-busy={busy}
                    className="grid h-[34px] w-[34px] place-items-center rounded-md text-ink-muted transition-colors hover:bg-danger-soft hover:text-danger disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                  </button>

                  {bookmark.url && (
                    <a
                      href={bookmark.url}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Open ${bookmark.title} in a new tab`}
                      className="btn-icon"
                    >
                      <ExternalLink className="h-4 w-4" strokeWidth={1.75} />
                    </a>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
