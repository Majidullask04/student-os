import React, { useState, useEffect } from 'react';
import { 
  Settings as SettingsIcon, 
  Save, 
  Server, 
  Key, 
  User, 
  Shield, 
  CheckCircle2, 
  Sparkles, 
  Activity,
  Cpu,
  Trash2,
  Copy,
  Check,
  RefreshCw,
  Terminal,
  ExternalLink,
  Plus
} from 'lucide-react';
import { api, AIProvider, ApiTokenInfo } from '../services/api';
import confetti from 'canvas-confetti';
import { PageHeader } from '../components/ui/PageHeader';
import { useToast } from '../components/ui/Toast';

export const Settings: React.FC = () => {
  const { success, error: toastError, info } = useToast();
  const [name, setName] = useState('');
  const [goal, setGoal] = useState('');
  const [apiUrl, setApiUrl] = useState(import.meta.env.VITE_API_URL || 'http://localhost:8000');
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Providers & MCP State
  const [providers, setProviders] = useState<AIProvider[]>([]);
  const [tokens, setTokens] = useState<ApiTokenInfo[]>([]);
  const [loadingProviders, setLoadingProviders] = useState(false);

  // BYOK Form
  const [selectedProvider, setSelectedProvider] = useState<'gemini' | 'groq' | 'openai' | 'ollama'>('gemini');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [modelInput, setModelInput] = useState('gemini-2.5-flash');
  const [testingConnection, setTestingConnection] = useState(false);
  const [savingKey, setSavingKey] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  // New PAT Token Generated Modal/State
  const [newTokenRaw, setNewTokenRaw] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);
  const [copiedConfig, setCopiedConfig] = useState(false);

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      const p = await api.getProfile();
      if (p) {
        setName(p.name || '');
        setGoal(p.goal || '');
      }
    } catch {
      // Profile fallback
    }

    setLoadingProviders(true);
    try {
      const [provList, tokenList] = await Promise.all([
        api.listProviders().catch(() => []),
        api.listTokens().catch(() => [])
      ]);
      setProviders(provList);
      setTokens(tokenList);
    } finally {
      setLoadingProviders(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.saveProfile({ name, goal });
    setSavedSuccess(true);
    success('Configuration Saved', 'Student profile updated successfully.');
    confetti({ particleCount: 30, spread: 50, origin: { y: 0.7 } });
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  const handleTestConnection = async () => {
    if (!apiKeyInput.trim() && selectedProvider !== 'ollama') {
      toastError('API Key Required', 'Please provide an API key to test.');
      return;
    }
    setTestingConnection(true);
    setTestResult(null);
    try {
      const res = await api.testProviderConnection({
        provider: selectedProvider,
        api_key: apiKeyInput.trim(),
        model: modelInput.trim() || undefined
      });
      setTestResult({ ok: res.ok, message: res.ok ? 'Handshake successful! Model responded in verified latency.' : (res.error || 'Connection failed.') });
      if (res.ok) {
        success('Connection Verified', `${selectedProvider.toUpperCase()} is responsive.`);
      } else {
        toastError('Verification Failed', res.error || 'Connection failed.');
      }
    } catch (err: any) {
      setTestResult({ ok: false, message: err.message || 'Network error reaching provider.' });
      toastError('Connection Error', err.message || 'Network error.');
    } finally {
      setTestingConnection(false);
    }
  };

  const handleSaveBYOK = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiKeyInput.trim() && selectedProvider !== 'ollama') {
      toastError('Key Missing', 'Please enter an API key.');
      return;
    }
    setSavingKey(true);
    try {
      await api.saveBYOK({
        provider: selectedProvider,
        api_key: apiKeyInput.trim(),
        default_model: modelInput.trim() || undefined
      });
      success('Provider Saved', `${selectedProvider.toUpperCase()} encrypted key persisted.`);
      setApiKeyInput('');
      setTestResult(null);
      await loadSettings();
    } catch (err: any) {
      toastError('Save Error', err.message || 'Unable to save provider.');
    } finally {
      setSavingKey(false);
    }
  };

  const handleActivateProvider = async (providerId: string) => {
    try {
      await api.activateProvider(providerId);
      info('Provider Activated', 'Default LLM adapter switched.');
      await loadSettings();
    } catch (err: any) {
      toastError('Activation Failed', err.message || 'Failed to activate provider.');
    }
  };

  const handleDeleteProvider = async (providerId: string) => {
    try {
      await api.deleteProvider(providerId);
      info('Provider Removed', 'Provider unlinked and keys purged.');
      await loadSettings();
    } catch (err: any) {
      toastError('Deletion Failed', err.message || 'Failed to delete provider.');
    }
  };

  const handleStartOpenRouter = async () => {
    try {
      const res = await api.startOpenRouterOAuth();
      if (res.auth_url) {
        window.location.href = res.auth_url;
      }
    } catch (err: any) {
      toastError('OAuth Error', err.message || 'Could not initiate OpenRouter authentication.');
    }
  };

  const handleCreateToken = async () => {
    try {
      const res = await api.createToken('Laptop Agent (Claude / Cursor)');
      setNewTokenRaw(res.token || res.raw_token || null);
      success('PAT Token Created', 'Store this token safely; it will not be shown again.');
      await loadSettings();
    } catch (err: any) {
      toastError('Token Creation Failed', err.message || 'Failed to generate PAT token.');
    }
  };

  const handleRevokeToken = async (tokenId: string) => {
    try {
      await api.revokeToken(tokenId);
      info('Token Revoked', 'Personal Access Token has been deactivated.');
      await loadSettings();
    } catch (err: any) {
      toastError('Revoke Failed', err.message || 'Failed to revoke token.');
    }
  };

  const claudeDesktopConfig = `{
  "mcpServers": {
    "student-os": {
      "command": "npx",
      "args": ["-y", "mcp-proxy-client", "${apiUrl}/api/v1/mcp"],
      "env": {
        "STUDENT_OS_PAT": "${newTokenRaw || 'YOUR_PAT_TOKEN_HERE'}"
      }
    }
  }
}`;

  return (
    <div className="space-y-6 max-w-4xl animate-fade-in pb-16">
      <PageHeader
        badge="System & Profile"
        title="Settings & Integrations"
        subtitle="Configure your student profile, career aspiration milestones, telemetry preferences, and FastAPI server endpoints."
        icon={SettingsIcon}
        gradient="from-slate-700 to-indigo-800"
        metrics={[
          { label: 'Environment', value: 'Production', color: 'text-indigo-400' },
          { label: 'AI Bridge', value: providers.length > 0 ? 'Active' : 'Configuring', color: 'text-emerald-400' }
        ]}
      />

      {/* Profile Settings */}
      <form onSubmit={handleSaveProfile} className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/80 shadow-2xs space-y-5">
        <div className="flex items-center gap-2.5 pb-3.5 border-b border-slate-100">
          <div className="w-8 h-8 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center">
            <User className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">Student Profile</h3>
            <p className="text-[11px] text-slate-400">Personalize how Student OS addresses you across AI mentors.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700">Display Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Alex Chen"
              className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700">Primary Career Goal</label>
            <input
              type="text"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="e.g. Senior AI Research Engineer"
              className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition"
            />
          </div>
        </div>

        <div className="flex items-center gap-3 pt-2">
          <button
            type="submit"
            className="btn-tactile flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md shadow-indigo-900/20 transition cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>Update Profile</span>
          </button>
          {savedSuccess && (
            <span className="text-xs font-semibold text-emerald-600 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              Saved!
            </span>
          )}
        </div>
      </form>

      {/* Zero-Cost Pluggable AI Provider Layer */}
      <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/80 shadow-2xs space-y-6">
        <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 flex-wrap gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-violet-50 border border-violet-100 text-violet-600 flex items-center justify-center">
              <Cpu className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Zero-Cost AI Provider Hub</h3>
              <p className="text-[11px] text-slate-400">Bring Your Own Key (AES-256 encrypted), OpenRouter OAuth, or Local Ollama.</p>
            </div>
          </div>

          <button
            onClick={handleStartOpenRouter}
            type="button"
            className="btn-tactile flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-semibold transition"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>Connect OpenRouter (Free Tier)</span>
            <ExternalLink className="w-3 h-3 text-slate-400 ml-1" />
          </button>
        </div>

        {/* Active Providers List */}
        <div className="space-y-3">
          <h4 className="text-xs font-bold text-slate-700">Configured Providers</h4>
          {providers.length === 0 ? (
            <div className="p-4 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500">
              No custom AI provider connected yet. Student OS will operate using default environment configurations or free offline agents.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {providers.map((p) => (
                <div key={p.id} className="p-4 rounded-2xl border border-slate-200/90 bg-white shadow-2xs flex items-center justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-900">{p.provider}</span>
                      {p.is_active && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-semibold text-emerald-700">
                          Active
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 font-mono">
                      Key: ••••{p.key_last4} | Model: {p.default_model}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {!p.is_active && (
                      <button
                        onClick={() => handleActivateProvider(p.id)}
                        className="px-2.5 py-1 rounded-lg text-xs font-medium text-indigo-600 hover:bg-indigo-50 border border-indigo-200 transition"
                      >
                        Activate
                      </button>
                    )}
                    <button
                      onClick={() => handleDeleteProvider(p.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                      title="Delete Provider"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Add / Connect BYOK Form */}
        <form onSubmit={handleSaveBYOK} className="p-5 rounded-2xl bg-slate-50/70 border border-slate-200 space-y-4">
          <h4 className="text-xs font-bold text-slate-800">Add or Update Provider Key</h4>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-600">Provider</label>
              <select
                value={selectedProvider}
                onChange={(e) => {
                  const val = e.target.value as any;
                  setSelectedProvider(val);
                  if (val === 'gemini') setModelInput('gemini-2.5-flash');
                  else if (val === 'groq') setModelInput('llama-3.3-70b-versatile');
                  else if (val === 'openai') setModelInput('gpt-4o-mini');
                  else if (val === 'ollama') setModelInput('llama3.2');
                }}
                className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-xl outline-none focus:border-indigo-500 font-medium"
              >
                <option value="gemini">Google Gemini (Free tier)</option>
                <option value="groq">Groq Cloud (Fast inference)</option>
                <option value="openai">OpenAI</option>
                <option value="ollama">Local Ollama</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-600">API Key</label>
              <input
                type="password"
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder={selectedProvider === 'ollama' ? 'Not needed for Ollama' : 'AIzaSy... / gsk_... / sk-...'}
                disabled={selectedProvider === 'ollama'}
                className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-xl outline-none focus:border-indigo-500 font-mono"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-600">Default Model</label>
              <input
                type="text"
                value={modelInput}
                onChange={(e) => setModelInput(e.target.value)}
                placeholder="e.g. gemini-2.5-flash"
                className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-xl outline-none focus:border-indigo-500 font-mono"
              />
            </div>
          </div>

          {testResult && (
            <div className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${testResult.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'}`}>
              <Activity className="w-4 h-4 shrink-0" />
              <span>{testResult.message}</span>
            </div>
          )}

          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={testingConnection}
              className="btn-tactile flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition"
            >
              {testingConnection ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Activity className="w-3.5 h-3.5 text-indigo-500" />}
              <span>Test Connection</span>
            </button>

            <button
              type="submit"
              disabled={savingKey}
              className="btn-tactile flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition"
            >
              <Key className="w-3.5 h-3.5" />
              <span>Save Encrypted Key</span>
            </button>
          </div>
        </form>
      </div>

      {/* Laptop MCP Server & Personal Access Tokens (PAT) */}
      <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/80 shadow-2xs space-y-6">
        <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 flex-wrap gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center">
              <Terminal className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Laptop MCP Server & Personal Access Tokens</h3>
              <p className="text-[11px] text-slate-400">Expose Student OS tools directly to Claude Desktop, Cursor, or local agents.</p>
            </div>
          </div>

          <button
            onClick={handleCreateToken}
            type="button"
            className="btn-tactile flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Generate PAT Token</span>
          </button>
        </div>

        {/* Revealed Token Alert */}
        {newTokenRaw && (
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-2 text-xs text-amber-900 animate-scale-in">
            <div className="font-bold flex items-center gap-2">
              <Shield className="w-4 h-4 text-amber-600" />
              <span>Copy your token now (SHA-256 hashed on server):</span>
            </div>
            <div className="flex items-center gap-2 p-2.5 bg-white border border-amber-200 rounded-xl font-mono text-slate-800 break-all">
              <span className="flex-1 select-all">{newTokenRaw}</span>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(newTokenRaw);
                  setCopiedToken(true);
                  setTimeout(() => setCopiedToken(false), 2000);
                }}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
                title="Copy Token"
              >
                {copiedToken ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>
        )}

        {/* Active Tokens Table */}
        <div className="space-y-3">
          <h4 className="text-xs font-bold text-slate-700">Active Personal Access Tokens</h4>
          {tokens.length === 0 ? (
            <div className="p-4 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500">
              No PAT tokens generated yet. Click "Generate PAT Token" above to link external agents.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
              {tokens.map((t) => (
                <div key={t.id} className="p-3.5 bg-white flex items-center justify-between text-xs">
                  <div>
                    <span className="font-bold text-slate-900">{t.name}</span>
                    <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                      Prefix: {t.token_prefix}•••• | Created: {new Date(t.created_at).toLocaleDateString()}
                    </div>
                  </div>
                  <button
                    onClick={() => handleRevokeToken(t.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                    title="Revoke Token"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Claude Desktop Snippet */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-slate-700">Claude Desktop / Cursor Config Snippet</h4>
            <button
              onClick={() => {
                navigator.clipboard.writeText(claudeDesktopConfig);
                setCopiedConfig(true);
                setTimeout(() => setCopiedConfig(false), 2000);
              }}
              className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-1"
            >
              {copiedConfig ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedConfig ? 'Copied' : 'Copy JSON'}</span>
            </button>
          </div>
          <pre className="p-3.5 bg-slate-900 text-slate-200 text-xs font-mono rounded-2xl overflow-x-auto border border-slate-800">
            {claudeDesktopConfig}
          </pre>
        </div>
      </div>

      {/* Backend & API Server Settings */}
      <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/80 shadow-2xs space-y-4">
        <div className="flex items-center gap-2.5 pb-3.5 border-b border-slate-100">
          <div className="w-8 h-8 rounded-xl bg-purple-50 border border-purple-100 text-purple-600 flex items-center justify-center">
            <Server className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">Backend Server (FastAPI)</h3>
            <p className="text-[11px] text-slate-400">Configure your local or cloud Python AI server endpoint.</p>
          </div>
        </div>

        <div className="space-y-2.5">
          <label className="text-xs font-bold text-slate-700">API Base URL</label>
          <input
            type="text"
            value={apiUrl}
            onChange={(e) => setApiUrl(e.target.value)}
            className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 font-mono transition"
          />
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/60 text-[11px] text-slate-500 flex items-start gap-2">
            <Activity className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
            <span>
              All frontend client requests route to <code className="text-indigo-600 font-semibold font-mono">{apiUrl}/api/v1</code> with persistent relational database storage and zero mock fallbacks.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
