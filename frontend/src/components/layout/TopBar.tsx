import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Menu,
  X,
  LogOut,
  ChevronRight,
  Search,
  Upload,
  Check,
  Settings as SettingsIcon,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { api } from '../../services/api';
import type { NotificationItem } from '../../services/notifications';
import { useAuth } from '../../context/AuthContext';

interface TopBarProps {
  onOpenSearch: () => void;
  onToggleSidebar?: () => void;
  isSidebarOpen?: boolean;
}

const PAGE_TITLES: Record<string, string> = {
  '/': 'Dashboard',
  '/roadmap': 'Roadmap',
  '/assistant': 'AI Assistant',
  '/academics': 'Academics',
  '/projects': 'Projects',
  '/resources': 'Resources',
  '/bookmarks': 'Bookmarks',
  '/career': 'Career',
  '/progress': 'Progress',
  '/creators': 'Creators',
  '/community': 'Community',
  '/settings': 'Settings',
  '/onboarding': 'Onboarding',
};

function relativeTime(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const diff = Date.now() - then;
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

export const TopBar: React.FC<TopBarProps> = ({
  onOpenSearch,
  onToggleSidebar,
  isSidebarOpen,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, signOut } = useAuth();
  const [showNotifications, setShowNotifications] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [userName, setUserName] = useState(
    (user?.user_metadata?.name as string) || 'Student'
  );

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationsError, setNotificationsError] = useState<string | null>(null);

  const notificationsRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  const pageTitle = PAGE_TITLES[location.pathname] || 'Workspace';
  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    if (user?.user_metadata?.name) {
      setUserName(user.user_metadata.name);
      return;
    }
    api
      .getProfile()
      .then((p) => {
        if (p?.name) setUserName(p.name);
      })
      .catch(() => {});
  }, [user]);

  const loadNotifications = useCallback(async () => {
    setNotificationsLoading(true);
    setNotificationsError(null);
    try {
      const items = await api.getNotifications();
      setNotifications(items);
    } catch (err) {
      setNotificationsError(
        err instanceof Error ? err.message : 'Unable to load notifications.'
      );
    } finally {
      setNotificationsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (showNotifications) void loadNotifications();
  }, [showNotifications, loadNotifications]);

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        notificationsRef.current &&
        !notificationsRef.current.contains(target)
      ) {
        setShowNotifications(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(target)) {
        setShowUserMenu(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowNotifications(false);
        setShowUserMenu(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const handleMarkAllRead = async () => {
    try {
      await api.markAllNotificationsRead();
      setNotifications((prev) =>
        prev.map((n) => ({ ...n, read: true, isRead: true }))
      );
    } catch {
      setNotificationsError('Could not mark notifications as read.');
    }
  };

  const handleOpenNotification = async (notification: NotificationItem) => {
    if (!notification.read) {
      setNotifications((prev) =>
        prev.map((n) =>
          n.id === notification.id ? { ...n, read: true, isRead: true } : n
        )
      );
      try {
        await api.markNotificationRead(notification.id);
      } catch {
        // The unread state is cosmetic; do not block navigation.
      }
    }
    const target = notification.actionUrl || notification.action_url;
    setShowNotifications(false);
    if (target) navigate(target);
  };

  const handleLogout = async () => {
    localStorage.removeItem('student_os_demo_guest');
    localStorage.removeItem('student_os_auth_token');
    await signOut();
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-line bg-canvas px-4 sm:px-6">
      {/* Left: mobile menu + breadcrumb */}
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="btn-icon lg:hidden"
          aria-label={isSidebarOpen ? 'Close navigation' : 'Open navigation'}
        >
          {isSidebarOpen ? (
            <X className="h-[18px] w-[18px]" strokeWidth={1.75} />
          ) : (
            <Menu className="h-[18px] w-[18px]" strokeWidth={1.75} />
          )}
        </button>

        <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1.5 sm:flex">
          <span className="text-[12px] font-medium text-ink-muted">Workspace</span>
          <ChevronRight className="h-3 w-3 text-ink-muted/70" strokeWidth={1.75} />
          <span className="truncate text-[13px] font-semibold text-ink">{pageTitle}</span>
        </nav>
        <span className="truncate text-[14px] font-semibold text-ink sm:hidden">
          {pageTitle}
        </span>
      </div>

      {/* Center: search */}
      <button
        type="button"
        onClick={onOpenSearch}
        className="group hidden h-9 w-full max-w-sm items-center gap-2 rounded-md border border-line bg-surface px-3 text-left transition-colors hover:border-line-strong md:flex"
      >
        <Search className="h-4 w-4 text-ink-muted" strokeWidth={1.75} />
        <span className="flex-1 truncate text-[12px] text-ink-muted">
          Search roadmaps, resources, people
        </span>
        <kbd className="rounded border border-line bg-well px-1.5 py-0.5 text-[10px] font-medium text-ink-muted">
          ⌘K
        </kbd>
      </button>

      {/* Right */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onOpenSearch}
          className="btn-icon md:hidden"
          aria-label="Search"
        >
          <Search className="h-[18px] w-[18px]" strokeWidth={1.75} />
        </button>

        <button
          type="button"
          onClick={() => navigate('/roadmap?upload=1')}
          className="btn-secondary hidden h-9 sm:inline-flex"
        >
          <Upload className="h-3.5 w-3.5" strokeWidth={1.75} />
          <span>Upload syllabus</span>
        </button>

        {/* Notifications */}
        <div className="relative" ref={notificationsRef}>
          <button
            type="button"
            onClick={() => {
              setShowNotifications((open) => !open);
              setShowUserMenu(false);
            }}
            className="btn-icon relative"
            aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
            aria-expanded={showNotifications}
          >
            <Bell className="h-[18px] w-[18px]" strokeWidth={1.75} />
            {unreadCount > 0 && (
              <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-accent ring-2 ring-canvas" />
            )}
          </button>

          {showNotifications && (
            <div className="absolute right-0 mt-2 w-[min(360px,calc(100vw-32px))] overflow-hidden rounded-lg border border-line bg-surface shadow-[var(--shadow-overlay)] animate-scale-in origin-top-right">
              <div className="flex items-center justify-between border-b border-line px-4 py-3">
                <div>
                  <p className="text-[13px] font-semibold text-ink">Notifications</p>
                  <p className="text-[11px] text-ink-muted">
                    {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
                  </p>
                </div>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="text-[11px] font-semibold text-accent hover:text-accent-hover"
                  >
                    Mark all read
                  </button>
                )}
              </div>

              <div className="max-h-[360px] overflow-y-auto">
                {notificationsLoading && (
                  <div className="space-y-3 p-4">
                    {[0, 1, 2].map((i) => (
                      <div key={i} className="animate-pulse space-y-2">
                        <div className="h-3 w-2/3 rounded bg-well" />
                        <div className="h-3 w-full rounded bg-well" />
                      </div>
                    ))}
                  </div>
                )}

                {!notificationsLoading && notificationsError && (
                  <div className="p-4">
                    <div className="flex items-start gap-2 rounded-md border border-danger/20 bg-danger-soft p-3 text-[12px] text-danger">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
                      <span>{notificationsError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={loadNotifications}
                      className="btn-secondary mt-3 h-8 w-full text-[12px]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
                      Retry
                    </button>
                  </div>
                )}

                {!notificationsLoading &&
                  !notificationsError &&
                  notifications.length === 0 && (
                    <div className="px-4 py-8 text-center">
                      <Bell className="mx-auto h-5 w-5 text-ink-muted" strokeWidth={1.75} />
                      <p className="mt-2 text-[12px] font-medium text-ink">No notifications yet</p>
                      <p className="mt-1 text-[11px] text-ink-muted">
                        Roadmap and study updates will appear here.
                      </p>
                    </div>
                  )}

                {!notificationsLoading &&
                  !notificationsError &&
                  notifications.map((notification) => (
                    <button
                      key={notification.id}
                      type="button"
                      onClick={() => handleOpenNotification(notification)}
                      className="flex w-full gap-3 border-b border-line px-4 py-3 text-left transition-colors last:border-b-0 hover:bg-well/60"
                    >
                      <span
                        className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                          notification.read ? 'bg-transparent' : 'bg-accent'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12px] font-semibold text-ink">
                          {notification.title}
                        </span>
                        {notification.body && (
                          <span className="mt-0.5 block line-clamp-2 text-[11px] leading-relaxed text-ink-soft">
                            {notification.body}
                          </span>
                        )}
                        <span className="mt-1 block text-[10px] text-ink-muted">
                          {relativeTime(notification.createdAt)}
                        </span>
                      </span>
                      {notification.read && (
                        <Check className="mt-1 h-3.5 w-3.5 shrink-0 text-ink-muted" strokeWidth={1.75} />
                      )}
                    </button>
                  ))}
              </div>
            </div>
          )}
        </div>

        <span className="mx-1 hidden h-6 w-px bg-line sm:block" aria-hidden="true" />

        {/* User menu */}
        <div className="relative" ref={userMenuRef}>
          <button
            type="button"
            onClick={() => {
              setShowUserMenu((open) => !open);
              setShowNotifications(false);
            }}
            className="flex items-center gap-2 rounded-md py-1 pl-1 pr-2 transition-colors hover:bg-well"
            aria-label="Account menu"
            aria-expanded={showUserMenu}
          >
            <span className="grid h-7 w-7 place-items-center rounded-md bg-accent-soft text-[12px] font-semibold text-accent-ink">
              {userName.charAt(0).toUpperCase()}
            </span>
            <span className="hidden text-left sm:block">
              <span className="block max-w-[110px] truncate text-[12px] font-semibold leading-tight text-ink">
                {userName}
              </span>
              <span className="block max-w-[110px] truncate text-[10px] leading-tight text-ink-muted">
                {user?.email || 'Demo session'}
              </span>
            </span>
          </button>

          {showUserMenu && (
            <div className="absolute right-0 mt-2 w-56 overflow-hidden rounded-lg border border-line bg-surface p-1.5 shadow-[var(--shadow-overlay)] animate-scale-in origin-top-right">
              <div className="border-b border-line px-2.5 py-2">
                <p className="truncate text-[12px] font-semibold text-ink">{userName}</p>
                <p className="truncate text-[11px] text-ink-muted">
                  {user?.email || 'Demo session'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowUserMenu(false);
                  navigate('/settings');
                }}
                className="mt-1 flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[12px] font-medium text-ink-soft transition-colors hover:bg-well hover:text-ink"
              >
                <SettingsIcon className="h-4 w-4" strokeWidth={1.75} />
                Settings
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[12px] font-medium text-danger transition-colors hover:bg-danger-soft"
              >
                <LogOut className="h-4 w-4" strokeWidth={1.75} />
                Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
