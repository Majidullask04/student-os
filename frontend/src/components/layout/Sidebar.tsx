import React, { useEffect, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Route,
  MessageSquareText,
  GraduationCap,
  FolderGit2,
  BookOpen,
  Bookmark,
  ListChecks,
  Briefcase,
  BarChart3,
  Users2,
  MessagesSquare,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronRight,
} from 'lucide-react';
import { StudentOsLogo } from '../ui/StudentOsLogo';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';

interface SidebarProps {
  isOpen: boolean;
  onClose?: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

interface NavItem {
  label: string;
  path: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: 'Core',
    items: [
      { label: 'Dashboard', path: '/', icon: LayoutDashboard },
      { label: 'Roadmap', path: '/roadmap', icon: Route },
      { label: 'AI Assistant', path: '/assistant', icon: MessageSquareText },
    ],
  },
  {
    label: 'Study & Build',
    items: [
      { label: 'Academics', path: '/academics', icon: GraduationCap },
      { label: 'Projects', path: '/projects', icon: FolderGit2 },
      { label: 'Practice Sheets', path: '/sheets', icon: ListChecks },
      { label: 'Resources', path: '/resources', icon: BookOpen },
      { label: 'Bookmarks', path: '/bookmarks', icon: Bookmark },
    ],
  },
  {
    label: 'Growth & Network',
    items: [
      { label: 'Career', path: '/career', icon: Briefcase },
      { label: 'Progress', path: '/progress', icon: BarChart3 },
      { label: 'Creators', path: '/creators', icon: Users2 },
      { label: 'Community', path: '/community', icon: MessagesSquare },
    ],
  },
];

export const Sidebar: React.FC<SidebarProps> = ({
  isOpen,
  onClose,
  collapsed,
  onToggleCollapse,
}) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState(
    (user?.user_metadata?.name as string) || (user?.email ? user.email.split('@')[0] : 'Student')
  );
  const [provider, setProvider] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .getProfile()
      .then((p) => {
        if (!cancelled && p?.name) setName(p.name);
      })
      .catch(() => {});

    api
      .listProviders()
      .then((list) => {
        if (cancelled) return;
        const active = list.find((p) => p.is_active);
        setProvider(active ? active.provider : null);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <>
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-40 bg-ink/40 lg:hidden"
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed top-0 bottom-0 left-0 z-40 flex flex-col border-r border-line bg-sidebar transition-transform duration-200 ease-[cubic-bezier(0.2,0.8,0.2,1)] lg:translate-x-0 ${
          collapsed ? 'lg:w-[76px]' : 'lg:w-64'
        } ${isOpen ? 'w-64 translate-x-0' : '-translate-x-full'}`}
      >
        {/* Brand */}
        <div
          className={`flex h-16 shrink-0 items-center border-b border-line ${
            collapsed ? 'lg:justify-center lg:px-0' : 'justify-between'
          } px-4`}
        >
          <button
            type="button"
            onClick={() => navigate('/')}
            className="rounded-md text-left focus-visible:outline-none"
            aria-label="Student OS home"
          >
            <span className={collapsed ? 'lg:hidden' : ''}>
              <StudentOsLogo size={30} showText />
            </span>
            <span className={`hidden ${collapsed ? 'lg:inline-flex' : ''}`}>
              <StudentOsLogo size={30} />
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleCollapse}
            className="btn-icon hidden lg:inline-flex"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-[18px] w-[18px]" strokeWidth={1.75} />
            ) : (
              <PanelLeftClose className="h-[18px] w-[18px]" strokeWidth={1.75} />
            )}
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto px-3 py-4">
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="mb-5 last:mb-0">
              <div
                className={`mb-1.5 px-2 text-[11px] font-medium text-ink-muted ${
                  collapsed ? 'lg:text-center lg:px-0' : ''
                }`}
              >
                {collapsed ? <span className="hidden lg:block">···</span> : null}
                <span className={collapsed ? 'lg:hidden' : ''}>{group.label}</span>
              </div>
              <ul className="space-y-0.5">
                {group.items.map((item) => (
                  <li key={item.path}>
                    <NavLink
                      to={item.path}
                      end={item.path === '/'}
                      onClick={onClose}
                      title={collapsed ? item.label : undefined}
                      className={({ isActive }) =>
                        `group relative flex h-9 items-center gap-2.5 rounded-md px-2 text-[13px] font-medium transition-colors ${
                          collapsed ? 'lg:justify-center lg:px-0' : ''
                        } ${
                          isActive
                            ? 'bg-accent-soft text-accent-ink'
                            : 'text-ink-soft hover:bg-well hover:text-ink'
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <span
                            className={`absolute left-0 top-1/2 h-4 w-[2px] -translate-y-1/2 rounded-full bg-accent transition-opacity ${
                              isActive ? 'opacity-100' : 'opacity-0'
                            }`}
                            aria-hidden="true"
                          />
                          <item.icon
                            className="h-4 w-4 shrink-0"
                            strokeWidth={1.75}
                          />
                          <span className={`truncate ${collapsed ? 'lg:hidden' : ''}`}>
                            {item.label}
                          </span>
                        </>
                      )}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        {/* System */}
        <div className="border-t border-line p-3">
          <div
            className={`mb-1.5 px-2 text-[11px] font-medium text-ink-muted ${
              collapsed ? 'lg:px-0 lg:text-center' : ''
            }`}
          >
            <span className={collapsed ? 'lg:hidden' : ''}>System</span>
            {collapsed && <span className="hidden lg:block">···</span>}
          </div>
          <NavLink
            to="/settings"
            onClick={onClose}
            title={collapsed ? 'Settings' : undefined}
            className={({ isActive }) =>
              `group relative flex h-9 items-center gap-2.5 rounded-md px-2 text-[13px] font-medium transition-colors ${
                collapsed ? 'lg:justify-center lg:px-0' : ''
              } ${
                isActive
                  ? 'bg-accent-soft text-accent-ink'
                  : 'text-ink-soft hover:bg-well hover:text-ink'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={`absolute left-0 top-1/2 h-4 w-[2px] -translate-y-1/2 rounded-full bg-accent transition-opacity ${
                    isActive ? 'opacity-100' : 'opacity-0'
                  }`}
                  aria-hidden="true"
                />
                <Settings className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                <span className={`truncate ${collapsed ? 'lg:hidden' : ''}`}>Settings</span>
              </>
            )}
          </NavLink>

          <button
            type="button"
            onClick={() => {
              navigate('/settings?tab=providers');
              onClose?.();
            }}
            className={`mt-1 flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left transition-colors hover:bg-well ${
              collapsed ? 'lg:justify-center lg:px-0' : ''
            }`}
            title={collapsed ? `AI provider: ${provider ?? 'not configured'}` : undefined}
          >
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                provider ? 'bg-success' : 'bg-ink-muted/60'
              }`}
              aria-hidden="true"
            />
            <span className={`min-w-0 ${collapsed ? 'lg:hidden' : ''}`}>
              <span className="block truncate text-[12px] font-medium text-ink">
                {name}
              </span>
              <span className="block truncate text-[11px] text-ink-muted">
                {provider ? `${provider} connected` : 'No AI provider'}
              </span>
            </span>
            <ChevronRight
              className={`ml-auto h-3.5 w-3.5 text-ink-muted ${collapsed ? 'lg:hidden' : ''}`}
              strokeWidth={1.75}
            />
          </button>
        </div>
      </aside>
    </>
  );
};
