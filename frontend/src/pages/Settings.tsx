import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  ExternalLink,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  User,
} from 'lucide-react';
import { Laptop } from '@lucasmarkes/hairline/react';
import { PageHeader } from '../components/ui/PageHeader';
import { Skeleton } from '../components/ui/Skeleton';
import { ErrorState } from '../components/ui/ErrorState';
import { useToast } from '../components/ui/Toast';
import { api } from '../services/api';
import type { AIProvider, ApiTokenInfo } from '../services/api';
import type { Profile } from '../types';
import { apiClient } from '../services/client';

type Tab = 'profile' | 'providers' | 'mcp' | 'preferences';

const TABS: Array<{
  id: Tab;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'providers', label: 'AI Providers', icon: Cpu },
  { id: 'mcp', label: 'MCP & API', icon: TerminalIcon },
  { id: 'preferences', label: 'Preferences', icon: SlidersHorizontal },
];

function TerminalIcon(props: { className?: string; strokeWidth?: number }) {
  return <Server {...props} />;
}

const PROVIDERS = [
  { id: 'gemini', label: 'Google Gemini', model: 'gemini-2.5-flash' },
  { id: 'groq', label: 'Groq', model: 'llama-3.3-70b-versatile' },
  { id: 'openai', label: 'OpenAI', model: 'gpt-4o-mini' },
  { id: 'ollama', label: 'Ollama (local)', model: 'llama3.2:latest' },
  { id: 'openrouter', label: 'OpenRouter', model: 'meta-llama/llama-3.3-70b-instruct:free' },
];

const API_ORIGIN = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(
  /\/+$/,
  ''
);
const MCP_ENDPOINT = `${API_ORIGIN}/api/v1/mcp`;

function providerLabel(id: string) {
  return PROVIDERS.find((provider) => provider.id === id)?.label || id;
}

function CopyButton({
  value,
  label,
  onCopied,
}: {
  value: string;
  label: string;
  onCopied: (message: string) => void;
}) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      onCopied(`${label} copied`);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      onCopied('Clipboard access was blocked. Select the text and copy manually.');
    }
  };

  return (
    <button
      type="button"
      onClick={copy}
      className="btn-icon h-7 w-7 shrink-0"
      aria-label={`Copy ${label}`}
      title={`Copy ${label}`}
    >
      {copied ? (
        <Check className="h-3.5 w-3.5 text-success" strokeWidth={1.75} />
      ) : (
        <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
      )}
    </button>
  );
}

function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description: string;
}) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 border-b border-line py-3 last:border-b-0">
      <span className="min-w-0">
        <span className="block text-[12px] font-semibold text-ink">{label}</span>
        <span className="mt-0.5 block text-[11px] leading-relaxed text-ink-soft">
          {description}
        </span>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 h-5 w-9 shrink-0 rounded-full border transition-colors ${
          checked ? 'border-accent bg-accent' : 'border-line-strong bg-well'
        }`}
      >
        <span
          className={`absolute top-0.5 h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform ${
            checked ? 'translate-x-[18px]' : 'translate-x-[3px]'
          }`}
        />
      </button>
    </label>
  );
}

export const Settings: React.FC = () => {
  const { success, error: toastError, info } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const requestedTab = searchParams.get('tab') as Tab | null;
  const activeTab: Tab = TABS.some((tab) => tab.id === requestedTab)
    ? (requestedTab as Tab)
    : 'profile';

  const [profile, setProfile] = useState<Profile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({
    name: '',
    university: '',
    degree: '',
    branch: '',
    graduationYear: '',
    goal: '',
    weeklyHours: '10',
    learningStyle: 'Practical / Project-based',
  });
  const [initialForm, setInitialForm] = useState(profileForm);

  const [providers, setProviders] = useState<AIProvider[]>([]);
  const [tokens, setTokens] = useState<ApiTokenInfo[]>([]);
  const [loadingProviders, setLoadingProviders] = useState(true);
  const [providersError, setProvidersError] = useState<string | null>(null);
  const [providerAction, setProviderAction] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);

  const [selectedProvider, setSelectedProvider] = useState('gemini');
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState('gemini-2.5-flash');
  const [baseUrl, setBaseUrl] = useState('');
  const [testing, setTesting] = useState(false);
  const [savingProvider, setSavingProvider] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(
    null
  );
  const [providerFormError, setProviderFormError] = useState<string | null>(null);

  const [tokenName, setTokenName] = useState('Laptop agent');
  const [creatingToken, setCreatingToken] = useState(false);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [rawToken, setRawToken] = useState<string | null>(null);
  const [newTokenId, setNewTokenId] = useState<string | null>(null);
  const [revokingToken, setRevokingToken] = useState<string | null>(null);

  const [health, setHealth] = useState<{
    state: 'checking' | 'ok' | 'down';
    latency?: number;
  }>({ state: 'checking' });

  const [preferences, setPreferences] = useState({
    roadmapUpdates: true,
    deadlineReminders: true,
    weeklyDigest: false,
    creatorActivity: false,
  });
  const [savingPreferences, setSavingPreferences] = useState(false);

  const setTab = (tab: Tab) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    setSearchParams(next, { replace: true });
  };

  const loadProfile = useCallback(async () => {
    setLoadingProfile(true);
    setProfileError(null);
    try {
      const data = await api.getProfile();
      setProfile(data);
      const form = {
        name: data.name || '',
        university: data.university || '',
        degree: data.degree || '',
        branch: data.branch || '',
        graduationYear: data.graduation_year ? String(data.graduation_year) : '',
        goal: data.goal || '',
        weeklyHours: String(data.weekly_hours || 10),
        learningStyle: data.learning_style || 'Practical / Project-based',
      };
      setProfileForm(form);
      setInitialForm(form);
      setPreferences({
        roadmapUpdates: data.settings?.notifications?.roadmapUpdates ?? true,
        deadlineReminders: data.settings?.notifications?.deadlineReminders ?? true,
        weeklyDigest: data.settings?.notifications?.weeklyDigest ?? false,
        creatorActivity: data.settings?.notifications?.creatorActivity ?? false,
      });
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : 'Could not load your profile.'
      );
    } finally {
      setLoadingProfile(false);
    }
  }, []);

  const loadProviders = useCallback(async () => {
    setLoadingProviders(true);
    setProvidersError(null);
    try {
      const [providerList, tokenList] = await Promise.all([
        api.listProviders(),
        api.listTokens(),
      ]);
      setProviders(providerList || []);
      setTokens(tokenList || []);
    } catch (err) {
      setProvidersError(
        err instanceof Error ? err.message : 'Could not load provider settings.'
      );
    } finally {
      setLoadingProviders(false);
    }
  }, []);

  useEffect(() => {
    void loadProfile();
    void loadProviders();
  }, [loadProfile, loadProviders]);

  useEffect(() => {
    let cancelled = false;
    const started = performance.now();
    apiClient('/health')
      .then(() => {
        if (!cancelled) {
          setHealth({
            state: 'ok',
            latency: Math.round(performance.now() - started),
          });
        }
      })
      .catch(() => {
        if (!cancelled) setHealth({ state: 'down' });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const profileDirty = useMemo(
    () => JSON.stringify(profileForm) !== JSON.stringify(initialForm),
    [profileForm, initialForm]
  );

  const handleSaveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!profileDirty) return;
    setSavingProfile(true);
    try {
      const updated = await api.saveProfile({
        name: profileForm.name.trim(),
        university: profileForm.university.trim(),
        degree: profileForm.degree.trim(),
        branch: profileForm.branch.trim(),
        graduation_year: profileForm.graduationYear
          ? Number(profileForm.graduationYear)
          : undefined,
        goal: profileForm.goal.trim(),
        target_role: profileForm.goal.trim(),
        weekly_hours: Number(profileForm.weeklyHours) || 10,
        learning_style: profileForm.learningStyle,
      } as Partial<Profile>);
      setProfile(updated);
      setInitialForm(profileForm);
      success('Profile saved', 'Your workspace details are up to date.');
    } catch (err) {
      toastError(
        'Profile not saved',
        err instanceof Error ? err.message : 'The server rejected the update.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleTestConnection = async () => {
    if (!apiKey.trim() && selectedProvider !== 'ollama') {
      setProviderFormError('Enter an API key before testing the connection.');
      return;
    }
    setTesting(true);
    setTestResult(null);
    setProviderFormError(null);
    try {
      const result = await api.testProviderConnection({
        provider: selectedProvider,
        api_key: apiKey.trim(),
        base_url: baseUrl.trim() || undefined,
        model: model.trim() || undefined,
      });
      const ok = Boolean(result?.ok ?? result?.success);
      const message = result?.message || result?.error || 'No response from provider.';
      setTestResult({ ok, message });
      if (ok) success('Connection verified', message);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Network error reaching the provider.';
      setTestResult({ ok: false, message });
    } finally {
      setTesting(false);
    }
  };

  const handleSaveProvider = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!apiKey.trim() && selectedProvider !== 'ollama') {
      setProviderFormError('Enter an API key before saving.');
      return;
    }
    setSavingProvider(true);
    setProviderFormError(null);
    try {
      await api.saveBYOK({
        provider: selectedProvider,
        api_key: apiKey.trim(),
        base_url: baseUrl.trim() || undefined,
        default_model: model.trim() || undefined,
      });
      setApiKey('');
      setTestResult(null);
      await loadProviders();
      success(
        'Provider saved',
        `${providerLabel(selectedProvider)} is now your active provider.`
      );
    } catch (err) {
      setProviderFormError(
        err instanceof Error ? err.message : 'The provider could not be saved.'
      );
    } finally {
      setSavingProvider(false);
    }
  };

  const handleActivate = async (id: string) => {
    setProviderAction(id);
    try {
      await api.activateProvider(id);
      await loadProviders();
      success('Provider activated', 'New agent requests will use this provider.');
    } catch (err) {
      toastError(
        'Could not activate provider',
        err instanceof Error ? err.message : 'The server rejected the change.'
      );
    } finally {
      setProviderAction(null);
    }
  };

  const handleRemoveProvider = async (id: string) => {
    setProviderAction(id);
    try {
      await api.deleteProvider(id);
      setConfirmRemove(null);
      await loadProviders();
      info('Provider removed', 'The encrypted key has been deleted.');
    } catch (err) {
      toastError(
        'Could not remove provider',
        err instanceof Error ? err.message : 'The server rejected the change.'
      );
    } finally {
      setProviderAction(null);
    }
  };

  const handleCreateToken = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!tokenName.trim()) {
      setTokenError('Give the token a name so you can revoke it later.');
      return;
    }
    setCreatingToken(true);
    setTokenError(null);
    try {
      const result = await api.createToken(tokenName.trim());
      setRawToken(result.raw_token || result.token);
      setNewTokenId(result.id);
      setTokens((prev) => [
        {
          id: result.id,
          name: tokenName.trim(),
          token_prefix: result.token_prefix,
          scopes: ['read', 'write'],
          created_at: new Date().toISOString(),
        },
        ...prev,
      ]);
      success('Token created', 'Copy it now. It is only shown once.');
    } catch (err) {
      setTokenError(
        err instanceof Error ? err.message : 'The token could not be created.'
      );
    } finally {
      setCreatingToken(false);
    }
  };

  const handleRevokeToken = async (id: string) => {
    setRevokingToken(id);
    try {
      await api.revokeToken(id);
      setTokens((prev) => prev.filter((token) => token.id !== id));
      if (newTokenId === id) {
        setRawToken(null);
        setNewTokenId(null);
      }
      info('Token revoked', 'Any agent using it will lose access immediately.');
    } catch (err) {
      toastError(
        'Could not revoke token',
        err instanceof Error ? err.message : 'The server rejected the change.'
      );
    } finally {
      setRevokingToken(null);
    }
  };

  const handleSavePreferences = async () => {
    setSavingPreferences(true);
    try {
      await api.saveProfile({
        settings: {
          ...(profile?.settings || {}),
          notifications: preferences,
        },
      } as Partial<Profile>);
      setProfile((prev) =>
        prev
          ? { ...prev, settings: { ...(prev.settings || {}), notifications: preferences } }
          : prev
      );
      success('Preferences saved', 'Notification routing updated.');
    } catch (err) {
      toastError(
        'Preferences not saved',
        err instanceof Error ? err.message : 'The server rejected the update.'
      );
    } finally {
      setSavingPreferences(false);
    }
  };

  const mcpConfig = rawToken
    ? JSON.stringify(
        {
          mcpServers: {
            'student-os': {
              type: 'http',
              url: MCP_ENDPOINT,
              headers: { Authorization: `Bearer ${rawToken}` },
            },
          },
        },
        null,
        2
      )
    : '';

  const claudeCommand = rawToken
    ? `claude mcp add --transport http student-os ${MCP_ENDPOINT} --header "Authorization: Bearer ${rawToken}"`
    : '';

  const curlCommand = rawToken
    ? `curl -X POST ${MCP_ENDPOINT} \\\n  -H "Authorization: Bearer ${rawToken}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`
    : '';

  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings"
        subtitle="Account, model access and the bridge that lets your local agents work on your workspace."
      />

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Tabs */}
        <nav
          aria-label="Settings sections"
          className="lg:col-span-3"
        >
          <div className="grid grid-cols-2 gap-1 rounded-lg border border-line bg-surface p-1 sm:flex lg:flex-col">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTab(tab.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex h-9 shrink-0 items-center gap-2 rounded-md px-2.5 text-[12px] font-medium transition-colors ${
                    active
                      ? 'bg-accent-soft text-accent-ink'
                      : 'text-ink-soft hover:bg-well hover:text-ink'
                  }`}
                >
                  <Icon className="h-4 w-4" strokeWidth={1.75} />
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="mt-3 hidden rounded-lg border border-line bg-surface p-3 lg:block">
            <div className="flex items-center gap-2">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  health.state === 'ok'
                    ? 'bg-success'
                    : health.state === 'down'
                      ? 'bg-danger'
                      : 'bg-ink-muted/50'
                }`}
                aria-hidden="true"
              />
              <span className="text-[11px] font-medium text-ink">
                {health.state === 'ok'
                  ? 'API connected'
                  : health.state === 'down'
                    ? 'API unreachable'
                    : 'Checking API'}
              </span>
              {health.state === 'ok' && health.latency != null && (
                <span className="mono ml-auto text-[10px] text-ink-muted">
                  {health.latency}ms
                </span>
              )}
            </div>
            <p className="mono mt-1.5 truncate text-[10px] text-ink-muted">
              {API_ORIGIN}/api/v1
            </p>
          </div>
        </nav>

        <div className="min-w-0 space-y-5 lg:col-span-9">
          {/* Profile */}
          {activeTab === 'profile' && (
            <section className="surface">
              <div className="border-b border-line px-5 py-3.5">
                <h2 className="text-[14px] font-semibold text-ink">Profile</h2>
                <p className="text-[11px] text-ink-muted">
                  Used to pace roadmaps and target career analysis.
                </p>
              </div>

              {loadingProfile ? (
                <div className="space-y-3 p-5">
                  {[0, 1, 2, 3].map((index) => (
                    <Skeleton key={index} className="h-10" />
                  ))}
                </div>
              ) : profileError ? (
                <div className="p-5">
                  <ErrorState
                    title="Profile unavailable"
                    message={profileError}
                    onRetry={loadProfile}
                  />
                </div>
              ) : (
                <form onSubmit={handleSaveProfile} className="p-5">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="settings-name" className="field-label">
                        Full name
                      </label>
                      <input
                        id="settings-name"
                        type="text"
                        value={profileForm.name}
                        onChange={(event) =>
                          setProfileForm((form) => ({
                            ...form,
                            name: event.target.value,
                          }))
                        }
                        className="field-input"
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor="settings-email" className="field-label">
                        Email
                      </label>
                      <input
                        id="settings-email"
                        type="email"
                        value={profile?.email || ''}
                        readOnly
                        className="field-input bg-well text-ink-muted"
                      />
                      <p className="mt-1 text-[10px] text-ink-muted">
                        Managed by your sign-in provider.
                      </p>
                    </div>
                    <div>
                      <label htmlFor="settings-university" className="field-label">
                        University
                      </label>
                      <input
                        id="settings-university"
                        type="text"
                        value={profileForm.university}
                        onChange={(event) =>
                          setProfileForm((form) => ({
                            ...form,
                            university: event.target.value,
                          }))
                        }
                        placeholder="State University"
                        className="field-input"
                      />
                    </div>
                    <div>
                      <label htmlFor="settings-degree" className="field-label">
                        Degree
                      </label>
                      <input
                        id="settings-degree"
                        type="text"
                        value={profileForm.degree}
                        onChange={(event) =>
                          setProfileForm((form) => ({
                            ...form,
                            degree: event.target.value,
                          }))
                        }
                        placeholder="BSc Computer Science"
                        className="field-input"
                      />
                    </div>
                    <div>
                      <label htmlFor="settings-branch" className="field-label">
                        Branch or major
                      </label>
                      <input
                        id="settings-branch"
                        type="text"
                        value={profileForm.branch}
                        onChange={(event) =>
                          setProfileForm((form) => ({
                            ...form,
                            branch: event.target.value,
                          }))
                        }
                        placeholder="Artificial Intelligence"
                        className="field-input"
                      />
                    </div>
                    <div>
                      <label htmlFor="settings-year" className="field-label">
                        Graduation year
                      </label>
                      <input
                        id="settings-year"
                        type="number"
                        min={2000}
                        max={2100}
                        value={profileForm.graduationYear}
                        onChange={(event) =>
                          setProfileForm((form) => ({
                            ...form,
                            graduationYear: event.target.value,
                          }))
                        }
                        placeholder="2027"
                        className="field-input"
                      />
                    </div>
                    <div>
                      <label htmlFor="settings-goal" className="field-label">
                        Target role
                      </label>
                      <input
                        id="settings-goal"
                        type="text"
                        value={profileForm.goal}
                        onChange={(event) =>
                          setProfileForm((form) => ({
                            ...form,
                            goal: event.target.value,
                          }))
                        }
                        placeholder="AI Engineer"
                        className="field-input"
                      />
                    </div>
                    <div>
                      <label htmlFor="settings-hours" className="field-label">
                        Study hours per week
                      </label>
                      <input
                        id="settings-hours"
                        type="number"
                        min={1}
                        max={60}
                        value={profileForm.weeklyHours}
                        onChange={(event) =>
                          setProfileForm((form) => ({
                            ...form,
                            weeklyHours: event.target.value,
                          }))
                        }
                        className="field-input"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="settings-style" className="field-label">
                        Learning style
                      </label>
                      <select
                        id="settings-style"
                        value={profileForm.learningStyle}
                        onChange={(event) =>
                          setProfileForm((form) => ({
                            ...form,
                            learningStyle: event.target.value,
                          }))
                        }
                        className="field-select"
                      >
                        <option>Practical / Project-based</option>
                        <option>Structured / Sequential</option>
                        <option>Reading-first</option>
                        <option>Video-first</option>
                      </select>
                    </div>
                  </div>

                  <div className="mt-5 flex items-center justify-between gap-3 border-t border-line pt-4">
                    <span className="text-[11px] text-ink-muted">
                      {profileDirty ? 'Unsaved changes' : 'All changes saved'}
                    </span>
                    <button
                      type="submit"
                      disabled={savingProfile || !profileDirty}
                      className="btn-primary"
                    >
                      {savingProfile ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
                      ) : (
                        <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
                      )}
                      Save profile
                    </button>
                  </div>
                </form>
              )}
            </section>
          )}

          {/* Providers */}
          {activeTab === 'providers' && (
            <>
              <section className="surface">
                <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
                  <div>
                    <h2 className="text-[14px] font-semibold text-ink">
                      Configured providers
                    </h2>
                    <p className="text-[11px] text-ink-muted">
                      Keys are encrypted at rest; only the last four characters are
                      stored in the clear.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={loadProviders}
                    className="btn-icon"
                    aria-label="Refresh providers"
                  >
                    <RefreshCw className="h-4 w-4" strokeWidth={1.75} />
                  </button>
                </div>

                {loadingProviders ? (
                  <div className="space-y-3 p-5">
                    <Skeleton className="h-12" />
                    <Skeleton className="h-12" />
                  </div>
                ) : providersError ? (
                  <div className="p-5">
                    <ErrorState
                      title="Providers unavailable"
                      message={providersError}
                      onRetry={loadProviders}
                    />
                  </div>
                ) : providers.length === 0 ? (
                  <div className="px-5 py-8 text-center">
                    <Cpu className="mx-auto h-5 w-5 text-ink-muted" strokeWidth={1.75} />
                    <p className="mt-2 text-[12px] font-medium text-ink">
                      No provider connected
                    </p>
                    <p className="mx-auto mt-1 max-w-sm text-[11px] leading-relaxed text-ink-muted">
                      Add a key below, or run Ollama locally. The assistant and
                      roadmap generator stay disabled until a provider responds.
                    </p>
                  </div>
                ) : (
                  <ul className="divide-y divide-line">
                    {providers.map((provider) => (
                      <li
                        key={provider.id}
                        className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[13px] font-semibold text-ink">
                              {providerLabel(provider.provider)}
                            </span>
                            {provider.is_active && (
                              <span className="badge badge-success">Active</span>
                            )}
                            <span className="mono text-[10px] text-ink-muted">
                              ••••{provider.key_last4}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-ink-muted">
                            <span className="mono">{provider.default_model}</span>
                            {provider.base_url ? ` · ${provider.base_url}` : ''}
                            {provider.last_verified_at
                              ? ` · verified ${new Date(
                                  provider.last_verified_at
                                ).toLocaleDateString()}`
                              : ''}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          {!provider.is_active && (
                            <button
                              type="button"
                              onClick={() => handleActivate(provider.id)}
                              disabled={providerAction !== null}
                              className="btn-secondary h-8 text-[11px]"
                            >
                              {providerAction === provider.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" strokeWidth={1.75} />
                              ) : null}
                              Set active
                            </button>
                          )}
                          {confirmRemove === provider.id ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleRemoveProvider(provider.id)}
                                disabled={providerAction !== null}
                                className="btn-danger h-8 text-[11px]"
                              >
                                Remove
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmRemove(null)}
                                className="btn-ghost h-8 text-[11px]"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmRemove(provider.id)}
                              className="btn-icon h-8 w-8 text-ink-muted hover:text-danger"
                              aria-label={`Remove ${providerLabel(provider.provider)}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                            </button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="surface">
                <div className="border-b border-line px-5 py-3.5">
                  <h2 className="text-[14px] font-semibold text-ink">
                    Add a provider
                  </h2>
                  <p className="text-[11px] text-ink-muted">
                    The key is verified against the provider before it is saved.
                  </p>
                </div>

                <form onSubmit={handleSaveProvider} className="space-y-4 p-5">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="provider" className="field-label">
                        Provider
                      </label>
                      <select
                        id="provider"
                        value={selectedProvider}
                        onChange={(event) => {
                          const next = event.target.value;
                          setSelectedProvider(next);
                          setModel(
                            PROVIDERS.find((provider) => provider.id === next)?.model || ''
                          );
                          setTestResult(null);
                          setProviderFormError(null);
                        }}
                        className="field-select"
                      >
                        {PROVIDERS.map((provider) => (
                          <option key={provider.id} value={provider.id}>
                            {provider.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="provider-model" className="field-label">
                        Model
                      </label>
                      <input
                        id="provider-model"
                        type="text"
                        value={model}
                        onChange={(event) => setModel(event.target.value)}
                        className="field-input font-mono text-[12px]"
                      />
                    </div>
                    <div>
                      <label htmlFor="provider-key" className="field-label">
                        API key
                      </label>
                      <input
                        id="provider-key"
                        type="password"
                        autoComplete="off"
                        value={apiKey}
                        onChange={(event) => {
                          setApiKey(event.target.value);
                          setTestResult(null);
                        }}
                        placeholder={
                          selectedProvider === 'ollama'
                            ? 'Not required for a local model'
                            : 'Paste the provider key'
                        }
                        className="field-input font-mono text-[12px]"
                      />
                    </div>
                    <div>
                      <label htmlFor="provider-base" className="field-label">
                        Base URL
                        <span className="ml-1 font-normal text-ink-muted">optional</span>
                      </label>
                      <input
                        id="provider-base"
                        type="url"
                        value={baseUrl}
                        onChange={(event) => setBaseUrl(event.target.value)}
                        placeholder={
                          selectedProvider === 'ollama'
                            ? 'http://localhost:11434/v1'
                            : 'https://api.example.com/v1'
                        }
                        className="field-input font-mono text-[12px]"
                      />
                    </div>
                  </div>

                  {testResult && (
                    <div
                      className={`flex items-start gap-2 rounded-md border px-3 py-2 text-[11px] ${
                        testResult.ok
                          ? 'border-success/20 bg-success-soft text-success'
                          : 'border-danger/20 bg-danger-soft text-danger'
                      }`}
                      role="status"
                    >
                      {testResult.ok ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                      ) : (
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                      )}
                      <span className="flex-1">{testResult.message}</span>
                    </div>
                  )}

                  {providerFormError && (
                    <div className="flex items-start gap-2 rounded-md border border-danger/20 bg-danger-soft px-3 py-2 text-[11px] text-danger">
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                      <span>{providerFormError}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
                    <span className="text-[11px] text-ink-muted">
                      Verification runs one short completion; it is billed by your
                      provider.
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleTestConnection}
                        disabled={testing || savingProvider}
                        className="btn-secondary"
                      >
                        {testing ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
                        ) : (
                          <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
                        )}
                        Test
                      </button>
                      <button
                        type="submit"
                        disabled={savingProvider || testing}
                        className="btn-primary"
                      >
                        {savingProvider ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
                        ) : (
                          <KeyRound className="h-3.5 w-3.5" strokeWidth={1.75} />
                        )}
                        Save provider
                      </button>
                    </div>
                  </div>
                </form>
              </section>
            </>
          )}

          {/* MCP & API */}
          {activeTab === 'mcp' && (
            <>
              <section className="surface">
                <div className="flex flex-col gap-4 border-b border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <h2 className="text-[14px] font-semibold text-ink">
                      Connect a local agent
                    </h2>
                    <p className="mt-0.5 max-w-xl text-[11px] leading-relaxed text-ink-muted">
                      Personal access tokens let Claude Code, Cursor, OpenCode or a
                      custom MCP client read and update your workspace over HTTP.
                    </p>
                  </div>
                  <div className="w-[140px] shrink-0">
                    <Laptop
                      className="hairline-plate max-w-[140px]"
                      aria-hidden="true"
                    />
                  </div>
                </div>

                <div className="space-y-4 p-5">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div className="rounded-md border border-line bg-well/50 px-3 py-2.5">
                      <p className="text-[10px] font-medium text-ink-muted">
                        MCP endpoint
                      </p>
                      <p className="mono mt-0.5 truncate text-[11px] text-ink">
                        {MCP_ENDPOINT}
                      </p>
                    </div>
                    <div className="rounded-md border border-line bg-well/50 px-3 py-2.5">
                      <p className="text-[10px] font-medium text-ink-muted">
                        Transport
                      </p>
                      <p className="mt-0.5 text-[11px] text-ink">
                        HTTP JSON-RPC · Bearer token
                      </p>
                    </div>
                  </div>

                  <form onSubmit={handleCreateToken} className="flex flex-col gap-2 sm:flex-row">
                    <div className="flex-1">
                      <label htmlFor="token-name" className="sr-only">
                        Token name
                      </label>
                      <input
                        id="token-name"
                        type="text"
                        value={tokenName}
                        onChange={(event) => setTokenName(event.target.value)}
                        placeholder="e.g. MacBook Claude Code"
                        className="field-input"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={creatingToken}
                      className="btn-primary"
                    >
                      {creatingToken ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
                      ) : (
                        <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
                      )}
                      Create token
                    </button>
                  </form>

                  {tokenError && (
                    <div className="flex items-start gap-2 rounded-md border border-danger/20 bg-danger-soft px-3 py-2 text-[11px] text-danger">
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                      <span>{tokenError}</span>
                    </div>
                  )}

                  {rawToken && (
                    <div className="rounded-md border border-warning/30 bg-warning-soft p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[11px] font-semibold text-warning">
                          Copy this token now: it is not shown again
                        </p>
                        <CopyButton
                          value={rawToken}
                          label="token"
                          onCopied={(message) => info('Copied', message)}
                        />
                      </div>
                      <pre className="mt-2 overflow-x-auto rounded border border-warning/20 bg-surface p-2 font-mono text-[10px] text-ink">
                        {rawToken}
                      </pre>
                    </div>
                  )}

                  {rawToken && (
                    <div className="space-y-4 border-t border-line pt-4">
                      <div>
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <p className="text-[11px] font-semibold text-ink">
                            MCP client configuration
                          </p>
                          <CopyButton
                            value={mcpConfig}
                            label="configuration"
                            onCopied={(message) => info('Copied', message)}
                          />
                        </div>
                        <pre className="max-h-56 overflow-auto rounded-md border border-line bg-well p-3 font-mono text-[10px] leading-relaxed text-ink-soft">
                          {mcpConfig}
                        </pre>
                        <p className="mt-1 text-[10px] text-ink-muted">
                          Add this block to your client’s MCP configuration file.
                        </p>
                      </div>

                      <div>
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <p className="text-[11px] font-semibold text-ink">
                            Claude Code
                          </p>
                          <CopyButton
                            value={claudeCommand}
                            label="command"
                            onCopied={(message) => info('Copied', message)}
                          />
                        </div>
                        <pre className="overflow-x-auto rounded-md border border-line bg-well p-3 font-mono text-[10px] text-ink-soft">
                          {claudeCommand}
                        </pre>
                      </div>

                      <div>
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <p className="text-[11px] font-semibold text-ink">
                            Verify the connection
                          </p>
                          <CopyButton
                            value={curlCommand}
                            label="curl command"
                            onCopied={(message) => info('Copied', message)}
                          />
                        </div>
                        <pre className="overflow-x-auto rounded-md border border-line bg-well p-3 font-mono text-[10px] leading-relaxed text-ink-soft">
                          {curlCommand}
                        </pre>
                      </div>
                    </div>
                  )}
                </div>
              </section>

              <section className="surface">
                <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
                  <div>
                    <h2 className="text-[14px] font-semibold text-ink">
                      Active tokens
                    </h2>
                    <p className="text-[11px] text-ink-muted">
                      Revoke any token you no longer recognize.
                    </p>
                  </div>
                  <ShieldCheck className="h-4 w-4 text-ink-muted" strokeWidth={1.75} />
                </div>

                {loadingProviders ? (
                  <div className="p-5">
                    <Skeleton className="h-16" />
                  </div>
                ) : tokens.length === 0 ? (
                  <div className="px-5 py-7 text-center">
                    <KeyRound className="mx-auto h-5 w-5 text-ink-muted" strokeWidth={1.75} />
                    <p className="mt-2 text-[12px] font-medium text-ink">
                      No active tokens
                    </p>
                    <p className="mt-1 text-[11px] text-ink-muted">
                      Create one above when you are ready to connect an agent.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Name</th>
                          <th>Prefix</th>
                          <th>Scopes</th>
                          <th>Last used</th>
                          <th className="num">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {tokens.map((token) => (
                          <tr key={token.id}>
                            <td className="font-medium text-ink">{token.name}</td>
                            <td className="mono text-[11px]">{token.token_prefix}…</td>
                            <td className="text-[11px]">
                              {(token.scopes || []).join(', ') || 'read, write'}
                            </td>
                            <td className="text-[11px]">
                              {token.last_used_at
                                ? new Date(token.last_used_at).toLocaleDateString()
                                : 'Never'}
                            </td>
                            <td className="num">
                              <button
                                type="button"
                                onClick={() => handleRevokeToken(token.id)}
                                disabled={revokingToken !== null}
                                className="btn-ghost h-7 px-2 text-[11px] text-danger hover:bg-danger-soft"
                              >
                                {revokingToken === token.id ? (
                                  <Loader2 className="h-3 w-3 animate-spin" strokeWidth={1.75} />
                                ) : null}
                                Revoke
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section className="surface">
                <div className="border-b border-line px-5 py-3.5">
                  <h2 className="text-[14px] font-semibold text-ink">API access</h2>
                </div>
                <div className="space-y-3 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-medium text-ink">Base URL</p>
                      <p className="mono mt-0.5 text-[11px] text-ink-soft">
                        {API_ORIGIN}/api/v1
                      </p>
                    </div>
                    <a
                      href={`${API_ORIGIN}/docs`}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-secondary h-8 text-[11px]"
                    >
                      Open API reference
                      <ExternalLink className="h-3 w-3" strokeWidth={1.75} />
                    </a>
                  </div>
                  <p className="text-[11px] leading-relaxed text-ink-muted">
                    The base URL is read from <code className="mono">VITE_API_URL</code>{' '}
                    at build time. Change it in the frontend environment and rebuild;
                    it is not stored per account. Provider keys never leave the server.
                  </p>
                </div>
              </section>
            </>
          )}

          {/* Preferences */}
          {activeTab === 'preferences' && (
            <section className="surface">
              <div className="border-b border-line px-5 py-3.5">
                <h2 className="text-[14px] font-semibold text-ink">
                  Notifications
                </h2>
                <p className="text-[11px] text-ink-muted">
                  Controls which events create an in-app notification.
                </p>
              </div>

              {loadingProfile ? (
                <div className="space-y-3 p-5">
                  <Skeleton className="h-12" />
                  <Skeleton className="h-12" />
                  <Skeleton className="h-12" />
                </div>
              ) : profileError ? (
                <div className="p-5">
                  <ErrorState
                    title="Preferences unavailable"
                    message={profileError}
                    onRetry={loadProfile}
                  />
                </div>
              ) : (
                <div className="px-5 py-2">
                  <Toggle
                    checked={preferences.roadmapUpdates}
                    onChange={(next) =>
                      setPreferences((prev) => ({ ...prev, roadmapUpdates: next }))
                    }
                    label="Roadmap changes"
                    description="When a generated plan adds, reorders or completes a milestone."
                  />
                  <Toggle
                    checked={preferences.deadlineReminders}
                    onChange={(next) =>
                      setPreferences((prev) => ({ ...prev, deadlineReminders: next }))
                    }
                    label="Deadline reminders"
                    description="Exam dates, assignment due dates and target deadlines."
                  />
                  <Toggle
                    checked={preferences.weeklyDigest}
                    onChange={(next) =>
                      setPreferences((prev) => ({ ...prev, weeklyDigest: next }))
                    }
                    label="Weekly digest"
                    description="A Monday summary of study hours, completed tasks and upcoming work."
                  />
                  <Toggle
                    checked={preferences.creatorActivity}
                    onChange={(next) =>
                      setPreferences((prev) => ({ ...prev, creatorActivity: next }))
                    }
                    label="Creator activity"
                    description="New resources from creators and channels you follow."
                  />

                  <div className="flex items-center justify-between gap-3 border-t border-line py-3.5">
                    <span className="text-[11px] text-ink-muted">
                      Preferences are stored on your profile.
                    </span>
                    <button
                      type="button"
                      onClick={handleSavePreferences}
                      disabled={savingPreferences}
                      className="btn-primary"
                    >
                      {savingPreferences ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
                      ) : (
                        <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
                      )}
                      Save preferences
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
