import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  UploadCloud,
  FileText,
  Link2,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  ArrowRight,
  ClipboardPaste,
} from 'lucide-react';
import { Settle } from '@lucasmarkes/hairline/react';
import { api } from '../../services/api';
import { useToast } from '../ui/Toast';

interface RoadmapUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: () => void;
  initialFile?: File | null;
}

type Tab = 'upload' | 'manual';

interface JobState {
  job_id: string;
  status: string;
  progress_pct: number;
  stage_message: string;
  roadmap_id?: string | null;
  error_message?: string | null;
}

const STAGES = [
  { key: 'queued', label: 'Queued' },
  { key: 'extracting', label: 'Extract' },
  { key: 'indexing_rag', label: 'Index' },
  { key: 'generating_roadmap', label: 'Generate' },
  { key: 'ready', label: 'Ready' },
];

const STATUS_ORDER: Record<string, number> = {
  queued: 0,
  extracting: 1,
  indexing_rag: 2,
  generating_roadmap: 3,
  ready: 4,
  failed: -1,
};

export const RoadmapUploadModal: React.FC<RoadmapUploadModalProps> = ({
  isOpen,
  onClose,
  onCreated,
  initialFile = null,
}) => {
  const { success } = useToast();
  const [tab, setTab] = useState<Tab>('upload');

  // Upload state
  const [file, setFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState('');
  const [title, setTitle] = useState('');
  const [weeklyHours, setWeeklyHours] = useState(10);
  const [deadline, setDeadline] = useState('');
  const [dragging, setDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [job, setJob] = useState<JobState | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pollRef = useRef<number | null>(null);

  // Manual bridge state
  const [manualTitle, setManualTitle] = useState('');
  const [manualText, setManualText] = useState('');
  const [prompt, setPrompt] = useState('');
  const [promptLoading, setPromptLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [jsonInput, setJsonInput] = useState('');
  const [importing, setImporting] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);

  const reset = () => {
    setFile(null);
    setSourceUrl('');
    setTitle('');
    setWeeklyHours(10);
    setDeadline('');
    setDragging(false);
    setSubmitting(false);
    setJob(null);
    setUploadError(null);
    setManualTitle('');
    setManualText('');
    setPrompt('');
    setCopied(false);
    setJsonInput('');
    setImporting(false);
    setManualError(null);
  };

  useEffect(() => {
    if (!isOpen) {
      if (pollRef.current) window.clearInterval(pollRef.current);
      return;
    }
    reset();
    if (initialFile) {
      setFile(initialFile);
      setTitle(initialFile.name.replace(/\.[^.]+$/, ''));
    }
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', handleKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (!job || job.status === 'ready' || job.status === 'failed') {
      if (pollRef.current) {
        window.clearInterval(pollRef.current);
        pollRef.current = null;
      }
    }
  }, [job]);

  const pollJob = (jobId: string) => {
    if (pollRef.current) window.clearInterval(pollRef.current);
    pollRef.current = window.setInterval(async () => {
      try {
        const next = await api.getJobStatus(jobId);
        setJob(next);
        if (next.status === 'ready') {
          window.clearInterval(pollRef.current!);
          pollRef.current = null;
          success('Roadmap created', 'Your document has been converted into a paced roadmap.');
          onCreated();
          onClose();
        }
        if (next.status === 'failed') {
          window.clearInterval(pollRef.current!);
          pollRef.current = null;
        }
      } catch (err) {
        window.clearInterval(pollRef.current!);
        pollRef.current = null;
        setUploadError(
          err instanceof Error ? err.message : 'Lost contact with the generation job.'
        );
      }
    }, 1500);
  };

  const handleUpload = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!file && !sourceUrl.trim()) {
      setUploadError('Choose a file or paste a URL first.');
      return;
    }
    setSubmitting(true);
    setUploadError(null);
    try {
      const formData = new FormData();
      if (file) formData.append('file', file);
      if (sourceUrl.trim()) formData.append('source_url', sourceUrl.trim());
      if (title.trim()) formData.append('title', title.trim());
      if (deadline) formData.append('target_deadline', new Date(deadline).toISOString());
      formData.append('weekly_hours', String(weeklyHours));

      const result = await api.fromDocument(formData);
      if (!result?.job_id) {
        throw new Error('The server did not return a job identifier.');
      }
      setJob({
        job_id: result.job_id,
        status: result.status || 'queued',
        progress_pct: 0,
        stage_message: result.stage_message || 'Queued',
      });
      pollJob(result.job_id);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'The upload could not be processed.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleGeneratePrompt = async () => {
    setPromptLoading(true);
    setManualError(null);
    try {
      const result = await api.extractPrompt({
        title: manualTitle.trim() || 'Custom learning plan',
        raw_text: manualText.trim() || undefined,
        source_url: manualText.trim().startsWith('http') ? manualText.trim() : undefined,
      });
      setPrompt(result.prompt);
    } catch (err) {
      setManualError(
        err instanceof Error ? err.message : 'Could not build the extraction prompt.'
      );
    } finally {
      setPromptLoading(false);
    }
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setManualError('Clipboard access was blocked. Select the prompt and copy it manually.');
    }
  };

  const handleImport = async () => {
    setManualError(null);
    let parsed: any;
    try {
      parsed = JSON.parse(jsonInput);
    } catch {
      setManualError('That is not valid JSON. Paste the raw object returned by the model.');
      return;
    }
    if (!parsed?.modules || !Array.isArray(parsed.modules) || parsed.modules.length === 0) {
      setManualError('The JSON must include a non-empty "modules" array.');
      return;
    }
    setImporting(true);
    try {
      await api.importJson({
        title: parsed.title || manualTitle.trim() || 'Custom learning plan',
        target_role: parsed.target_role,
        weekly_hours: parsed.weekly_hours || weeklyHours,
        modules: parsed.modules,
      });
      success('Roadmap imported', 'The pasted plan is now saved in your workspace.');
      onCreated();
      onClose();
    } catch (err) {
      setManualError(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setImporting(false);
    }
  };

  if (!isOpen) return null;

  const activeStage = job ? STATUS_ORDER[job.status] ?? 0 : -1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/35 px-4 py-[6vh] animate-fade-in"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Create a roadmap from a document"
        className="w-full max-w-3xl overflow-hidden rounded-lg border border-line bg-surface shadow-[var(--shadow-overlay)] animate-scale-in"
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div>
            <h2 className="text-[16px] font-semibold text-ink">Create a roadmap</h2>
            <p className="mt-0.5 text-[12px] text-ink-soft">
              Upload a syllabus or planner map, or use the free manual JSON bridge.
            </p>
          </div>
          <button type="button" onClick={onClose} className="btn-icon" aria-label="Close">
            <X className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </button>
        </div>

        <div className="flex gap-1 border-b border-line px-4 pt-2">
          <button
            type="button"
            onClick={() => setTab('upload')}
            className={`border-b-2 px-3 py-2 text-[12px] font-semibold transition-colors ${
              tab === 'upload'
                ? 'border-accent text-accent'
                : 'border-transparent text-ink-muted hover:text-ink'
            }`}
          >
            Upload document
          </button>
          <button
            type="button"
            onClick={() => setTab('manual')}
            className={`border-b-2 px-3 py-2 text-[12px] font-semibold transition-colors ${
              tab === 'manual'
                ? 'border-accent text-accent'
                : 'border-transparent text-ink-muted hover:text-ink'
            }`}
          >
            Manual JSON bridge
          </button>
        </div>

        {tab === 'upload' && (
          <div className="p-5">
            {!job ? (
              <form onSubmit={handleUpload}>
                <div className="grid gap-5 md:grid-cols-12">
                  <div className="md:col-span-7">
                    <div
                      onDragOver={(event) => {
                        event.preventDefault();
                        setDragging(true);
                      }}
                      onDragLeave={() => setDragging(false)}
                      onDrop={(event) => {
                        event.preventDefault();
                        setDragging(false);
                        const dropped = event.dataTransfer.files?.[0];
                        if (dropped) setFile(dropped);
                      }}
                      className={`flex min-h-[190px] flex-col items-center justify-center rounded-lg border border-dashed px-4 py-6 text-center transition-colors ${
                        dragging
                          ? 'border-accent bg-accent-soft'
                          : 'border-line-strong bg-well/40'
                      }`}
                    >
                      <Settle
                        className="hairline-plate hairline-plate--well max-w-[180px]"
                        intensity={0.5}
                        aria-hidden="true"
                      />
                      <p className="mt-2 text-[12px] font-semibold text-ink">
                        {file ? file.name : 'Drop a syllabus here'}
                      </p>
                      <p className="mt-0.5 text-[11px] text-ink-muted">
                        PDF, PNG, JPG, DOCX, MD or TXT · 20 MB max
                      </p>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="btn-secondary mt-3 h-8 text-[12px]"
                      >
                        <UploadCloud className="h-3.5 w-3.5" strokeWidth={1.75} />
                        Choose file
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.md,.txt"
                        className="sr-only"
                        onChange={(event) => setFile(event.target.files?.[0] || null)}
                      />
                    </div>

                    <div className="my-3 flex items-center gap-3">
                      <span className="h-px flex-1 bg-line" />
                      <span className="text-[10px] font-medium text-ink-muted">or a URL</span>
                      <span className="h-px flex-1 bg-line" />
                    </div>

                    <div className="relative">
                      <Link2
                        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                        strokeWidth={1.75}
                      />
                      <input
                        type="url"
                        value={sourceUrl}
                        onChange={(event) => setSourceUrl(event.target.value)}
                        placeholder="https://university.edu/syllabus"
                        className="field-input pl-9"
                        aria-label="Syllabus URL"
                      />
                    </div>
                  </div>

                  <div className="space-y-3 md:col-span-5">
                    <div>
                      <label htmlFor="roadmap-title" className="field-label">
                        Roadmap title
                      </label>
                      <input
                        id="roadmap-title"
                        type="text"
                        value={title}
                        onChange={(event) => setTitle(event.target.value)}
                        placeholder="Optional, defaults to file name"
                        className="field-input"
                      />
                    </div>
                    <div>
                      <label htmlFor="weekly-hours" className="field-label">
                        Study hours per week
                      </label>
                      <input
                        id="weekly-hours"
                        type="number"
                        min={1}
                        max={60}
                        value={weeklyHours}
                        onChange={(event) => setWeeklyHours(Number(event.target.value))}
                        className="field-input"
                      />
                    </div>
                    <div>
                      <label htmlFor="deadline" className="field-label">
                        Target deadline
                      </label>
                      <input
                        id="deadline"
                        type="date"
                        value={deadline}
                        onChange={(event) => setDeadline(event.target.value)}
                        className="field-input"
                      />
                    </div>
                    <div className="rounded-md border border-line bg-well/60 p-2.5">
                      <p className="text-[11px] leading-relaxed text-ink-soft">
                        Text PDFs are parsed directly. Scanned pages and planner images are read
                        with vision, then indexed so the assistant can cite page numbers.
                      </p>
                    </div>
                  </div>
                </div>

                {uploadError && (
                  <div className="mt-4 flex items-start gap-2 rounded-md border border-danger/20 bg-danger-soft px-3 py-2.5 text-[12px] text-danger">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
                    <span>{uploadError}</span>
                  </div>
                )}

                <div className="mt-5 flex items-center justify-end gap-2 border-t border-line pt-4">
                  <button type="button" onClick={onClose} className="btn-secondary">
                    Cancel
                  </button>
                  <button type="submit" disabled={submitting} className="btn-primary">
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
                    ) : (
                      <FileText className="h-4 w-4" strokeWidth={1.75} />
                    )}
                    Build roadmap
                  </button>
                </div>
              </form>
            ) : (
              <div className="py-2">
                <div className="flex items-center gap-3">
                  <span className="grid h-9 w-9 place-items-center rounded-md border border-line bg-well">
                    {job.status === 'failed' ? (
                      <AlertCircle className="h-4 w-4 text-danger" strokeWidth={1.75} />
                    ) : job.status === 'ready' ? (
                      <CheckCircle2 className="h-4 w-4 text-success" strokeWidth={1.75} />
                    ) : (
                      <Loader2 className="h-4 w-4 animate-spin text-accent" strokeWidth={1.75} />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold text-ink">
                      {job.status === 'failed'
                        ? 'Generation failed'
                        : job.status === 'ready'
                          ? 'Roadmap ready'
                          : 'Generating your roadmap'}
                    </p>
                    <p className="truncate text-[11px] text-ink-muted">{job.stage_message}</p>
                  </div>
                  <span className="mono text-[12px] font-semibold text-ink">
                    {job.progress_pct}%
                  </span>
                </div>

                <div className="progress-track mt-4">
                  <div
                    className={`progress-fill ${job.status === 'failed' ? 'bg-danger' : ''}`}
                    style={{ width: `${job.progress_pct}%` }}
                  />
                </div>

                <ol className="mt-5 grid grid-cols-5 gap-1">
                  {STAGES.map((stage, index) => {
                    const complete = activeStage > index;
                    const current = activeStage === index;
                    return (
                      <li key={stage.key} className="text-center">
                        <span
                          className={`mx-auto grid h-5 w-5 place-items-center rounded-full border text-[10px] font-semibold ${
                            complete
                              ? 'border-success/25 bg-success-soft text-success'
                              : current
                                ? 'border-accent bg-accent text-white'
                                : 'border-line bg-surface text-ink-muted'
                          }`}
                        >
                          {complete ? <Check className="h-3 w-3" strokeWidth={2} /> : index + 1}
                        </span>
                        <span
                          className={`mt-1.5 block text-[10px] ${
                            current ? 'font-semibold text-ink' : 'text-ink-muted'
                          }`}
                        >
                          {stage.label}
                        </span>
                      </li>
                    );
                  })}
                </ol>

                {job.status === 'failed' && (
                  <div className="mt-5 rounded-md border border-danger/20 bg-danger-soft px-3 py-2.5 text-[12px] text-danger">
                    {job.error_message || 'The generation worker stopped. Try another file.'}
                  </div>
                )}

                <div className="mt-5 flex justify-end gap-2 border-t border-line pt-4">
                  {job.status === 'failed' && (
                    <button type="button" onClick={() => setJob(null)} className="btn-secondary">
                      Try another file
                    </button>
                  )}
                  <button type="button" onClick={onClose} className="btn-secondary">
                    Close
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'manual' && (
          <div className="space-y-4 p-5">
            <div className="rounded-md border border-line bg-well/60 px-3 py-2.5 text-[11px] leading-relaxed text-ink-soft">
              No AI key required. Generate a structured prompt, run it in any free chat model,
              then paste the returned JSON back here.
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="manual-title" className="field-label">
                  Plan title
                </label>
                <input
                  id="manual-title"
                  type="text"
                  value={manualTitle}
                  onChange={(event) => setManualTitle(event.target.value)}
                  placeholder="e.g. Operating Systems, Fall term"
                  className="field-input"
                />
              </div>
              <div>
                <label htmlFor="manual-source" className="field-label">
                  Syllabus text or URL
                </label>
                <input
                  id="manual-source"
                  type="text"
                  value={manualText}
                  onChange={(event) => setManualText(event.target.value)}
                  placeholder="Paste text or a public URL"
                  className="field-input"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleGeneratePrompt}
              disabled={promptLoading}
              className="btn-secondary"
            >
              {promptLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
              ) : (
                <FileText className="h-4 w-4" strokeWidth={1.75} />
              )}
              Generate prompt
            </button>

            {prompt && (
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[11px] font-medium text-ink-soft">
                    Paste this into ChatGPT, Gemini or Claude
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyPrompt}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent"
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
                    ) : (
                      <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
                    )}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre className="max-h-40 overflow-auto rounded-md border border-line bg-well p-3 font-mono text-[10px] leading-relaxed text-ink-soft">
                  {prompt}
                </pre>
              </div>
            )}

            <div>
              <label htmlFor="manual-json" className="field-label">
                Paste the returned JSON
              </label>
              <textarea
                id="manual-json"
                value={jsonInput}
                onChange={(event) => setJsonInput(event.target.value)}
                rows={6}
                placeholder='{ "title": "...", "modules": [ ... ] }'
                className="field-textarea font-mono text-[11px]"
              />
            </div>

            {manualError && (
              <div className="flex items-start gap-2 rounded-md border border-danger/20 bg-danger-soft px-3 py-2.5 text-[12px] text-danger">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
                <span>{manualError}</span>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 border-t border-line pt-4">
              <span className="flex items-center gap-1.5 text-[11px] text-ink-muted">
                <ClipboardPaste className="h-3.5 w-3.5" strokeWidth={1.75} />
                Nothing leaves this machine until you import.
              </span>
              <button
                type="button"
                onClick={handleImport}
                disabled={importing || !jsonInput.trim()}
                className="btn-primary"
              >
                {importing ? (
                  <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
                ) : (
                  <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
                )}
                Import roadmap
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
