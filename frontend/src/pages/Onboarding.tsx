import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Database,
  Globe,
  Layers,
  Loader2,
  Network,
  RefreshCw,
  Search,
  Terminal,
  Users2,
} from 'lucide-react';
import { StudentOsLogo } from '../components/ui/StudentOsLogo';
import { Skeleton } from '../components/ui/Skeleton';
import { ErrorState } from '../components/ui/ErrorState';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import type { Creator, Profile } from '../types';

const GOALS = [
  {
    id: 'Frontend Developer',
    title: 'Frontend Developer',
    desc: 'Semantic HTML, modern CSS architecture, React, TypeScript and Core Web Vitals.',
    icon: Globe,
    skills: ['HTML5', 'Modern CSS', 'JavaScript', 'TypeScript', 'React', 'Performance', 'Next.js'],
  },
  {
    id: 'Backend Developer',
    title: 'Backend Developer',
    desc: 'Concurrency, PostgreSQL indexing, caching, API design and message queues.',
    icon: Database,
    skills: ['Python', 'PostgreSQL', 'Redis', 'Docker', 'FastAPI', 'gRPC', 'Kafka'],
  },
  {
    id: 'Web Developer',
    title: 'Full Stack Engineer',
    desc: 'React, Next.js, Node.js, relational databases and cloud deployment.',
    icon: Layers,
    skills: ['TypeScript', 'React', 'Next.js', 'Node.js', 'PostgreSQL', 'Tailwind CSS', 'Redis'],
  },
  {
    id: 'AI Engineer',
    title: 'AI Engineer',
    desc: 'LLM applications, RAG pipelines, agents and model fine-tuning from first principles.',
    icon: Terminal,
    skills: ['Python', 'FastAPI', 'PyTorch', 'Vector DBs', 'RAG', 'LangChain', 'Docker'],
  },
  {
    id: 'DevOps Engineer',
    title: 'DevOps & Cloud Engineer',
    desc: 'CI/CD, Kubernetes, Terraform, cloud infrastructure and observability.',
    icon: Layers,
    skills: ['Linux', 'Docker', 'Kubernetes', 'Terraform', 'CI/CD', 'AWS', 'Go'],
  },
  {
    id: 'Computer Science & DSA',
    title: 'Computer Science & DSA',
    desc: 'Algorithms, complexity, graphs, dynamic programming and interview technique.',
    icon: Network,
    skills: ['Data Structures', 'Algorithms', 'Big-O', 'Graphs', 'Dynamic Programming', 'C++ / Python'],
  },
  {
    id: 'System Design',
    title: 'System Design',
    desc: 'Sharding, replication, CDNs, queues and the trade-offs behind large systems.',
    icon: Layers,
    skills: ['Distributed Systems', 'Consistent Hashing', 'Sharding', 'Caching', 'Load Balancing'],
  },
];

const LEVELS: Array<{
  id: 'Beginner' | 'Intermediate' | 'Advanced';
  title: string;
  desc: string;
}> = [
  {
    id: 'Beginner',
    title: 'Starting from fundamentals',
    desc: 'New to the track. You want structure, syntax and a first real project.',
  },
  {
    id: 'Intermediate',
    title: 'Building independently',
    desc: 'You can ship small projects and want production patterns and depth.',
  },
  {
    id: 'Advanced',
    title: 'Deepening a specialty',
    desc: 'You have shipped software and are moving into systems, AI or cloud depth.',
  },
];

const QUESTIONS = [
  {
    id: 'shipping',
    question: 'What is the largest piece of work you have shipped?',
    options: [
      { label: 'Course exercises or a tutorial clone', score: 1 },
      { label: 'A small app with a database and auth', score: 2 },
      { label: 'A production service used by other people', score: 3 },
    ],
  },
  {
    id: 'debugging',
    question: 'How do you usually debug a failing system?',
    options: [
      { label: 'Read the error and search for an answer', score: 1 },
      { label: 'Reproduce it, add logs and isolate the layer', score: 2 },
      { label: 'Trace it across services and add regression tests', score: 3 },
    ],
  },
  {
    id: 'systems',
    question: 'How comfortable are you with architecture trade-offs?',
    options: [
      { label: 'I have not designed a system yet', score: 1 },
      { label: 'I can explain caching, indexing and API boundaries', score: 2 },
      { label: 'I have chosen consistency, sharding or queueing trade-offs', score: 3 },
    ],
  },
];

const STEPS = [
  { id: 1, label: 'Goal' },
  { id: 2, label: 'Baseline' },
  { id: 3, label: 'Creators' },
  { id: 4, label: 'Pacing' },
];

const HOUR_OPTIONS = [5, 10, 15, 20, 30];

export const Onboarding: React.FC = () => {
  const navigate = useNavigate();
  const outletContext = useOutletContext<{ markOnboarded?: () => void } | null>();
  const { user } = useAuth();

  const [step, setStep] = useState(1);
  const [name, setName] = useState(
    (user?.user_metadata?.name as string) ||
      (user?.email ? user.email.split('@')[0] : '')
  );
  const [goal, setGoal] = useState('AI Engineer');
  const [level, setLevel] = useState<'Beginner' | 'Intermediate' | 'Advanced'>(
    'Intermediate'
  );
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [creators, setCreators] = useState<Creator[]>([]);
  const [selectedCreators, setSelectedCreators] = useState<string[]>([]);
  const [creatorQuery, setCreatorQuery] = useState('');
  const [loadingCreators, setLoadingCreators] = useState(false);
  const [creatorsError, setCreatorsError] = useState<string | null>(null);
  const [weeklyHours, setWeeklyHours] = useState(10);
  const [learningStyle, setLearningStyle] = useState(
    'Practical / Project-based'
  );
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const loadCreators = useCallback(async () => {
    setLoadingCreators(true);
    setCreatorsError(null);
    try {
      const list = await api.getCreators();
      setCreators(list || []);
    } catch (err) {
      setCreatorsError(
        err instanceof Error ? err.message : 'Could not load creators.'
      );
    } finally {
      setLoadingCreators(false);
    }
  }, []);

  useEffect(() => {
    void loadCreators();
  }, [loadCreators]);

  const activeGoal = useMemo(
    () => GOALS.find((item) => item.id === goal) || GOALS[0],
    [goal]
  );

  const filteredCreators = useMemo(() => {
    const query = creatorQuery.trim().toLowerCase();
    if (!query) return creators;
    return creators.filter((creator) =>
      [creator.name, creator.handle, creator.bio, ...(creator.tags || [])]
        .filter(Boolean)
        .some((value) => value.toLowerCase().includes(query))
    );
  }, [creators, creatorQuery]);

  const answeredCount = Object.keys(answers).length;

  const toggleCreator = (id: string) => {
    setSelectedCreators((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleFinish = async () => {
    setSubmitting(true);
    setSubmitError(null);
    try {
      const profile: Profile = await api.completeOnboarding({
        name: name.trim() || undefined,
        target_role: activeGoal.id,
        weekly_hours: weeklyHours,
        time_commitment_hours: weeklyHours,
        level,
        learning_style: learningStyle,
        skills: activeGoal.skills,
        interests: [activeGoal.id],
        followed_creator_ids: selectedCreators,
        diagnostic_baseline: {
          level,
          answers,
          answered: answeredCount,
          completedAt: new Date().toISOString(),
        },
      });
      if (!profile) throw new Error('The server did not return a profile.');
      outletContext?.markOnboarded?.();
      navigate('/roadmap', { replace: true });
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Your workspace could not be created. Try again.'
      );
      setSubmitting(false);
    }
  };

  const canContinue = step !== 2 || answeredCount === QUESTIONS.length;

  return (
    <div className="min-h-screen bg-canvas">
      <header className="border-b border-line bg-canvas">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <StudentOsLogo size={30} showText />
          <span className="text-[11px] text-ink-muted">
            Step {step} of {STEPS.length}
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="mb-7">
          <h1 className="text-[26px] font-semibold leading-tight text-ink sm:text-[30px]">
            {step === 1 && 'Set up your workspace'}
            {step === 2 && 'Where are you starting from?'}
            {step === 3 && 'Choose who you learn from'}
            {step === 4 && 'Pace the plan'}
          </h1>
          <p className="mt-1.5 max-w-2xl text-[13px] leading-relaxed text-ink-soft">
            {step === 1 &&
              'Your target role shapes the roadmap, project briefs and career analysis.'}
            {step === 2 &&
              'Three questions set the starting difficulty. You can change this later in Settings.'}
            {step === 3 &&
              'Pick a few creators. Their new work can appear in your resource feed.'}
            {step === 4 &&
              'Student OS paces modules against the hours you actually have.'}
          </p>
        </div>

        {/* Stepper */}
        <ol className="mb-6 flex items-center gap-2 overflow-x-auto pb-1">
          {STEPS.map((item, index) => {
            const complete = step > item.id;
            const current = step === item.id;
            return (
              <React.Fragment key={item.id}>
                <li className="flex shrink-0 items-center gap-2">
                  <span
                    className={`grid h-6 w-6 place-items-center rounded-full border text-[10px] font-semibold ${
                      complete
                        ? 'border-success/25 bg-success-soft text-success'
                        : current
                          ? 'border-accent bg-accent text-white'
                          : 'border-line bg-surface text-ink-muted'
                    }`}
                  >
                    {complete ? <Check className="h-3 w-3" strokeWidth={2} /> : item.id}
                  </span>
                  <span
                    className={`text-[11px] ${
                      current
                        ? 'font-semibold text-ink'
                        : complete
                          ? 'text-ink-soft'
                          : 'text-ink-muted'
                    }`}
                  >
                    {item.label}
                  </span>
                </li>
                {index < STEPS.length - 1 && (
                  <li
                    aria-hidden="true"
                    className={`h-px min-w-4 flex-1 ${
                      complete ? 'bg-success/30' : 'bg-line'
                    }`}
                  />
                )}
              </React.Fragment>
            );
          })}
        </ol>

        <div className="surface">
          <div className="p-5 sm:p-6">
            {step === 1 && (
              <div className="space-y-5">
                <div className="max-w-sm">
                  <label htmlFor="onboarding-name" className="field-label">
                    What should we call you?
                  </label>
                  <input
                    id="onboarding-name"
                    type="text"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Alex Johnson"
                    className="field-input"
                    autoComplete="name"
                  />
                </div>

                <div>
                  <p className="field-label">Target role</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {GOALS.map((item) => {
                      const Icon = item.icon;
                      const selected = goal === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setGoal(item.id)}
                          aria-pressed={selected}
                          className={`flex items-start gap-3 rounded-lg border p-3.5 text-left transition-colors ${
                            selected
                              ? 'border-accent/40 bg-accent-soft'
                              : 'border-line bg-surface hover:border-line-strong hover:bg-well/40'
                          }`}
                        >
                          <span
                            className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-md border ${
                              selected
                                ? 'border-accent/20 bg-surface text-accent'
                                : 'border-line bg-well text-ink-soft'
                            }`}
                          >
                            <Icon className="h-4 w-4" strokeWidth={1.75} />
                          </span>
                          <span className="min-w-0">
                            <span className="flex items-center gap-1.5">
                              <span
                                className={`text-[12px] font-semibold ${
                                  selected ? 'text-accent-ink' : 'text-ink'
                                }`}
                              >
                                {item.title}
                              </span>
                              {selected && (
                                <CheckCircle2
                                  className="h-3.5 w-3.5 text-accent"
                                  strokeWidth={2}
                                />
                              )}
                            </span>
                            <span className="mt-0.5 block text-[11px] leading-relaxed text-ink-soft">
                              {item.desc}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-5">
                <div>
                  <p className="field-label">Current level</p>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {LEVELS.map((item) => {
                      const selected = level === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setLevel(item.id)}
                          aria-pressed={selected}
                          className={`rounded-lg border p-3 text-left transition-colors ${
                            selected
                              ? 'border-accent/40 bg-accent-soft'
                              : 'border-line bg-surface hover:border-line-strong hover:bg-well/40'
                          }`}
                        >
                          <span
                            className={`block text-[12px] font-semibold ${
                              selected ? 'text-accent-ink' : 'text-ink'
                            }`}
                          >
                            {item.title}
                          </span>
                          <span className="mt-1 block text-[11px] leading-relaxed text-ink-soft">
                            {item.desc}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-4 border-t border-line pt-4">
                  {QUESTIONS.map((question) => (
                    <fieldset key={question.id}>
                      <legend className="text-[12px] font-semibold text-ink">
                        {question.question}
                      </legend>
                      <div className="mt-2 grid gap-1.5 sm:grid-cols-3">
                        {question.options.map((option) => {
                          const selected = answers[question.id] === option.score;
                          return (
                            <button
                              key={option.label}
                              type="button"
                              onClick={() =>
                                setAnswers((prev) => ({
                                  ...prev,
                                  [question.id]: option.score,
                                }))
                              }
                              aria-pressed={selected}
                              className={`rounded-md border px-3 py-2 text-left text-[11px] leading-snug transition-colors ${
                                selected
                                  ? 'border-accent/40 bg-accent-soft text-accent-ink'
                                  : 'border-line bg-surface text-ink-soft hover:border-line-strong hover:bg-well/40'
                              }`}
                            >
                              {option.label}
                            </button>
                          );
                        })}
                      </div>
                    </fieldset>
                  ))}
                  <p className="text-[10px] text-ink-muted">
                    {answeredCount} of {QUESTIONS.length} answered. Answers set the
                    starting difficulty; they are not a graded test.
                  </p>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="relative w-full sm:max-w-xs">
                    <Search
                      className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
                      strokeWidth={1.75}
                    />
                    <input
                      type="search"
                      value={creatorQuery}
                      onChange={(event) => setCreatorQuery(event.target.value)}
                      placeholder="Search creators or topics"
                      aria-label="Search creators"
                      className="field-input h-9 min-h-0 py-0 pl-8 text-[12px]"
                    />
                  </div>
                  <span className="text-[11px] text-ink-muted">
                    {selectedCreators.length} selected · optional
                  </span>
                </div>

                {loadingCreators && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {[0, 1, 2, 3].map((index) => (
                      <Skeleton key={index} className="h-[74px]" />
                    ))}
                  </div>
                )}

                {!loadingCreators && creatorsError && (
                  <ErrorState
                    title="Creators unavailable"
                    message={creatorsError}
                    onRetry={loadCreators}
                    compact
                  />
                )}

                {!loadingCreators && !creatorsError && filteredCreators.length === 0 && (
                  <div className="rounded-lg border border-line bg-well/40 px-4 py-8 text-center">
                    <Users2
                      className="mx-auto h-5 w-5 text-ink-muted"
                      strokeWidth={1.75}
                    />
                    <p className="mt-2 text-[12px] font-medium text-ink">
                      {creatorQuery ? 'No matching creators' : 'No creators in the catalog yet'}
                    </p>
                    <p className="mt-1 text-[11px] text-ink-muted">
                      {creatorQuery
                        ? 'Try a broader topic.'
                        : 'You can follow creators later from the Creators page.'}
                    </p>
                  </div>
                )}

                {!loadingCreators && !creatorsError && filteredCreators.length > 0 && (
                  <div className="grid max-h-[380px] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                    {filteredCreators.map((creator) => {
                      const selected = selectedCreators.includes(creator.id);
                      return (
                        <button
                          key={creator.id}
                          type="button"
                          onClick={() => toggleCreator(creator.id)}
                          aria-pressed={selected}
                          className={`flex items-start gap-2.5 rounded-lg border p-3 text-left transition-colors ${
                            selected
                              ? 'border-accent/40 bg-accent-soft'
                              : 'border-line bg-surface hover:border-line-strong hover:bg-well/40'
                          }`}
                        >
                          {creator.avatarUrl ? (
                            <img
                              src={creator.avatarUrl}
                              alt=""
                              className="h-8 w-8 shrink-0 rounded-full border border-line object-cover"
                              loading="lazy"
                            />
                          ) : (
                            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line bg-well text-[11px] font-semibold text-ink-soft">
                              {creator.name.charAt(0)}
                            </span>
                          )}
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1.5">
                              <span className="truncate text-[12px] font-semibold text-ink">
                                {creator.name}
                              </span>
                              {selected && (
                                <CheckCircle2
                                  className="h-3.5 w-3.5 shrink-0 text-accent"
                                  strokeWidth={2}
                                />
                              )}
                            </span>
                            <span className="block truncate text-[10px] text-ink-muted">
                              {creator.handle} · {creator.platform}
                            </span>
                            {creator.bio && (
                              <span className="mt-0.5 line-clamp-2 block text-[10px] leading-snug text-ink-soft">
                                {creator.bio}
                              </span>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {step === 4 && (
              <div className="space-y-5">
                <div>
                  <p className="field-label">Study hours per week</p>
                  <div className="flex flex-wrap gap-1.5">
                    {HOUR_OPTIONS.map((hours) => (
                      <button
                        key={hours}
                        type="button"
                        onClick={() => setWeeklyHours(hours)}
                        aria-pressed={weeklyHours === hours}
                        className={`h-9 rounded-md border px-3 text-[12px] font-medium transition-colors ${
                          weeklyHours === hours
                            ? 'border-accent/40 bg-accent-soft text-accent-ink'
                            : 'border-line bg-surface text-ink-soft hover:border-line-strong hover:bg-well/40'
                        }`}
                      >
                        {hours}h
                      </button>
                    ))}
                    <div className="flex items-center gap-1">
                      <label htmlFor="custom-hours" className="sr-only">
                        Custom weekly hours
                      </label>
                      <input
                        id="custom-hours"
                        type="number"
                        min={1}
                        max={60}
                        value={weeklyHours}
                        onChange={(event) =>
                          setWeeklyHours(Number(event.target.value) || 1)
                        }
                        className="field-input h-9 w-20 min-h-0 py-0 text-[12px]"
                      />
                      <span className="text-[11px] text-ink-muted">h / week</span>
                    </div>
                  </div>
                  <p className="mt-1.5 flex items-center gap-1.5 text-[10px] text-ink-muted">
                    <Clock className="h-3 w-3" strokeWidth={1.75} />
                    Used to pace every module. Change it any time in Settings.
                  </p>
                </div>

                <div className="max-w-sm">
                  <label htmlFor="learning-style" className="field-label">
                    Learning style
                  </label>
                  <select
                    id="learning-style"
                    value={learningStyle}
                    onChange={(event) => setLearningStyle(event.target.value)}
                    className="field-select"
                  >
                    <option>Practical / Project-based</option>
                    <option>Structured / Sequential</option>
                    <option>Reading-first</option>
                    <option>Video-first</option>
                  </select>
                </div>

                <div className="rounded-lg border border-line bg-well/40 p-4">
                  <p className="text-[11px] font-semibold text-ink">Summary</p>
                  <dl className="mt-2 grid gap-x-6 gap-y-1.5 text-[11px] sm:grid-cols-2">
                    <div className="flex justify-between gap-3 sm:block">
                      <dt className="text-ink-muted">Goal</dt>
                      <dd className="font-medium text-ink">{activeGoal.title}</dd>
                    </div>
                    <div className="flex justify-between gap-3 sm:block">
                      <dt className="text-ink-muted">Level</dt>
                      <dd className="font-medium text-ink">{level}</dd>
                    </div>
                    <div className="flex justify-between gap-3 sm:block">
                      <dt className="text-ink-muted">Pacing</dt>
                      <dd className="font-medium text-ink">{weeklyHours}h / week</dd>
                    </div>
                    <div className="flex justify-between gap-3 sm:block">
                      <dt className="text-ink-muted">Creators</dt>
                      <dd className="font-medium text-ink">
                        {selectedCreators.length} selected
                      </dd>
                    </div>
                  </dl>
                </div>

                {submitError && (
                  <div
                    className="flex items-start gap-2 rounded-md border border-danger/20 bg-danger-soft px-3 py-2.5 text-[12px] text-danger"
                    role="alert"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
                    <span className="flex-1">{submitError}</span>
                    <button
                      type="button"
                      onClick={() => void handleFinish()}
                      disabled={submitting}
                      className="font-semibold underline-offset-2 hover:underline"
                    >
                      Retry
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-3.5 sm:px-6">
            <button
              type="button"
              onClick={() => setStep((value) => Math.max(1, value - 1))}
              disabled={step === 1 || submitting}
              className="btn-ghost"
            >
              <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
              Back
            </button>

            {step < 4 ? (
              <div className="flex items-center gap-3">
                {step === 3 && (
                  <button
                    type="button"
                    onClick={() => setStep(4)}
                    className="btn-ghost text-ink-muted"
                  >
                    Skip
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setStep((value) => Math.min(4, value + 1))}
                  disabled={!canContinue}
                  className="btn-primary"
                >
                  Continue
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void handleFinish()}
                disabled={submitting}
                className="btn-primary"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
                    Creating workspace
                  </>
                ) : (
                  <>
                    Enter workspace
                    <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        <p className="mt-4 flex items-center justify-center gap-1.5 text-[10px] text-ink-muted">
          <RefreshCw className="h-3 w-3" strokeWidth={1.75} />
          Your first roadmap is generated when you open it. You can change every
          answer later.
        </p>
      </main>
    </div>
  );
};
