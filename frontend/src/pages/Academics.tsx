import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  CalendarClock,
  GraduationCap,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../services/api';
import type { AcademicCourse, AcademicExam } from '../types';
import { PageHeader } from '../components/ui/PageHeader';
import { AnimatedProgress } from '../components/ui/AnimatedProgress';
import { Skeleton } from '../components/ui/Skeleton';
import { ErrorState } from '../components/ui/ErrorState';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { useToast } from '../components/ui/Toast';

const ATTENDANCE_MINIMUM = 75;

const EMPTY_COURSE = {
  code: '',
  name: '',
  credits: '3',
};

const EMPTY_EXAM = {
  title: '',
  date: '',
};

function parseDateTime(value: string): Date | null {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function parsePercent(value?: string): number | null {
  if (!value) return null;
  const parsed = Number.parseFloat(value.replace('%', '').trim());
  if (!Number.isFinite(parsed)) return null;
  return Math.max(0, Math.min(100, Math.round(parsed)));
}

function examDate(value: string): { label: string; sort: number } {
  const parsed = parseDateTime(value);
  if (!parsed) {
    return { label: value || 'Unscheduled', sort: Number.MAX_SAFE_INTEGER };
  }
  return {
    label: parsed.toLocaleDateString(undefined, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }),
    sort: parsed.getTime(),
  };
}

function shortExamDate(value: string): string {
  const parsed = parseDateTime(value);
  if (!parsed) return '—';
  return parsed.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

function examTime(value: string): string {
  const parsed = parseDateTime(value);
  if (!parsed) return '';
  return parsed.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export const Academics: React.FC = () => {
  const { success } = useToast();

  const [courses, setCourses] = useState<AcademicCourse[]>([]);
  const [exams, setExams] = useState<AcademicExam[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [courseOpen, setCourseOpen] = useState(false);
  const [examOpen, setExamOpen] = useState(false);
  const [courseForm, setCourseForm] = useState(EMPTY_COURSE);
  const [examForm, setExamForm] = useState(EMPTY_EXAM);
  const [savingCourse, setSavingCourse] = useState(false);
  const [savingExam, setSavingExam] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    setActionError(null);
    try {
      // getAcademics() wraps both list calls in a silent catch, so failures
      // would collapse into an empty state. Load the two collections directly
      // to keep errors actionable.
      const [courseData, examData] = await Promise.all([
        api.getAcademicCourses(),
        api.getAcademicExams(),
      ]);
      setCourses(courseData || []);
      setExams(examData || []);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'The academics record could not be loaded.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const totalCredits = useMemo(
    () => courses.reduce((sum, course) => sum + (course.credits || 0), 0),
    [courses]
  );

  const avgProgress = courses.length
    ? Math.round(
        courses.reduce((sum, course) => sum + (course.progress || 0), 0) /
          courses.length
      )
    : 0;

  const sortedExams = useMemo(
    () =>
      [...exams].sort((a, b) => examDate(a.date).sort - examDate(b.date).sort),
    [exams]
  );

  const averageAttendance = useMemo(() => {
    const values = courses
      .map((course) => parsePercent(course.attendance))
      .filter((value): value is number => value !== null);
    if (values.length === 0) return null;
    return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
  }, [courses]);

  const belowMinimum = useMemo(
    () =>
      courses.filter((course) => {
        const value = parsePercent(course.attendance);
        return value !== null && value < ATTENDANCE_MINIMUM;
      }),
    [courses]
  );

  const nextExam = useMemo(() => {
    const now = Date.now();
    return sortedExams.find((exam) => examDate(exam.date).sort >= now) || null;
  }, [sortedExams]);

  const subtitle =
    courses.length > 0
      ? `${courses.length} course${courses.length === 1 ? '' : 's'} · ${totalCredits} credits registered${
          averageAttendance !== null ? ` · ${averageAttendance}% average attendance` : ''
        }`
      : 'Your university courses, attendance and assessment schedule.';

  const openCourse = () => {
    setCourseForm(EMPTY_COURSE);
    setFormError(null);
    setCourseOpen(true);
  };

  const openExam = () => {
    setExamForm(EMPTY_EXAM);
    setFormError(null);
    setExamOpen(true);
  };

  const handleCreateCourse = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!courseForm.code.trim() || !courseForm.name.trim()) {
      setFormError('A course code and title are required.');
      return;
    }
    setSavingCourse(true);
    setFormError(null);
    try {
      // createCourse persists code, title and credits. Attendance and syllabus
      // progress are maintained by the course record, not the create payload.
      await api.saveAcademicCourse({
        code: courseForm.code.trim().toUpperCase(),
        name: courseForm.name.trim(),
        credits: Math.min(10, Math.max(1, Number(courseForm.credits) || 3)),
      });
      await load();
      setCourseOpen(false);
      success('Course added', `${courseForm.code.toUpperCase()} is now tracked.`);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'The course could not be saved.'
      );
    } finally {
      setSavingCourse(false);
    }
  };

  const handleCreateExam = async (event: React.FormEvent) => {
    event.preventDefault();
    const date = parseDateTime(examForm.date);
    if (!examForm.title.trim() || !date) {
      setFormError('A title, date and time are required.');
      return;
    }
    setSavingExam(true);
    setFormError(null);
    try {
      // The API stores a full datetime; send the local datetime-local value as
      // an ISO timestamp so the time is not silently dropped.
      await api.saveAcademicExam({
        title: examForm.title.trim(),
        date: date.toISOString(),
      });
      await load();
      setExamOpen(false);
      success('Deadline added', `${examForm.title} is on the calendar.`);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'The deadline could not be saved.'
      );
    } finally {
      setSavingExam(false);
    }
  };

  const handleDeleteCourse = async (course: AcademicCourse) => {
    setRemoving(course.id);
    setActionError(null);
    try {
      await api.deleteAcademicCourse(course.id);
      setCourses((prev) => prev.filter((item) => item.id !== course.id));
      success('Course removed', `${course.code} is no longer tracked.`);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'The course could not be removed.'
      );
    } finally {
      setRemoving(null);
    }
  };

  const handleDeleteExam = async (exam: AcademicExam) => {
    setRemoving(exam.id);
    setActionError(null);
    try {
      await api.deleteAcademicExam(exam.id);
      setExams((prev) => prev.filter((item) => item.id !== exam.id));
      success('Deadline removed', `${exam.title} was cleared.`);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'The deadline could not be removed.'
      );
    } finally {
      setRemoving(null);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Academics"
        subtitle={subtitle}
        actions={
          <>
            <button type="button" onClick={openExam} className="btn-secondary">
              <CalendarClock className="h-3.5 w-3.5" strokeWidth={1.75} />
              Add deadline
            </button>
            <button type="button" onClick={openCourse} className="btn-primary">
              <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
              Add course
            </button>
          </>
        }
      />

      {loading ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            {[0, 1, 2].map((index) => (
              <Skeleton key={index} className="h-[86px]" />
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-12">
            <Skeleton className="h-72 lg:col-span-8" />
            <Skeleton className="h-72 lg:col-span-4" />
          </div>
        </div>
      ) : loadError ? (
        <ErrorState
          title="Academics unavailable"
          message={loadError}
          onRetry={load}
        />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              {
                label: 'Enrolled courses',
                value: String(courses.length),
                hint:
                  courses.length > 0
                    ? `${totalCredits} credits registered`
                    : 'No courses registered',
              },
              {
                label: 'Curriculum completion',
                value: `${avgProgress}%`,
                hint:
                  courses.length > 0
                    ? 'Mean progress across courses'
                    : 'Add a course to begin',
              },
              {
                label: 'Next assessment',
                value: nextExam ? shortExamDate(nextExam.date) : '—',
                hint: nextExam ? nextExam.title : 'No upcoming exams scheduled.',
              },
            ].map((stat) => (
              <div key={stat.label} className="surface px-4 py-3.5">
                <p className="text-[11px] font-medium text-ink-muted">
                  {stat.label}
                </p>
                <p className="mono mt-1 text-[20px] font-semibold leading-none text-ink">
                  {stat.value}
                </p>
                <p className="mt-1.5 text-[11px] text-ink-soft">{stat.hint}</p>
              </div>
            ))}
          </div>

          {belowMinimum.length > 0 && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-lg border border-warning/20 bg-warning-soft px-4 py-3"
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-warning"
                strokeWidth={1.75}
              />
              <div className="min-w-0">
                <p className="text-[12px] font-semibold text-warning">
                  Attendance below the {ATTENDANCE_MINIMUM}% minimum
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-warning/90">
                  {belowMinimum.map((course) => course.code || course.name).join(', ')}.
                  Attend the next classes to recover above the threshold.
                </p>
              </div>
            </div>
          )}

          {actionError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-danger/20 bg-danger-soft px-3 py-2.5 text-[12px] text-danger"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span className="min-w-0 flex-1 leading-relaxed">{actionError}</span>
              <button
                type="button"
                onClick={() => setActionError(null)}
                className="btn-icon -mr-1 -mt-1 h-6 w-6 shrink-0 text-danger"
                aria-label="Dismiss error"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            </div>
          )}

          <div className="grid items-start gap-4 lg:grid-cols-12">
            <section className="surface lg:col-span-8">
              <div className="flex items-center justify-between border-b border-line px-5 py-3">
                <div>
                  <h2 className="text-[13px] font-semibold text-ink">
                    Enrolled courses
                  </h2>
                  <p className="text-[11px] text-ink-muted">
                    Recorded from your current semester.
                  </p>
                </div>
                <span className="mono text-[11px] text-ink-muted">
                  {courses.length}
                </span>
              </div>

              {courses.length === 0 ? (
                <div className="p-5">
                  <EmptyState
                    title="No courses yet"
                    description="Add the units you are taking this semester so deadlines and study hours line up with real coursework."
                    figure="basket"
                    action={
                      <button
                        type="button"
                        onClick={openCourse}
                        className="btn-primary"
                      >
                        <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
                        Add your first course
                      </button>
                    }
                  />
                </div>
              ) : (
                <ul className="divide-y divide-line">
                  {courses.map((course) => {
                    const attendance = parsePercent(course.attendance);
                    const low =
                      attendance !== null && attendance < ATTENDANCE_MINIMUM;
                    return (
                      <li key={course.id} className="px-5 py-3.5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="badge font-mono">{course.code}</span>
                              <h3 className="text-[13px] font-semibold text-ink">
                                {course.name}
                              </h3>
                              <span className="mono text-[10px] text-ink-muted">
                                {course.credits} cr
                              </span>
                            </div>
                            <div className="mt-1.5 flex flex-wrap items-center gap-2">
                              {attendance !== null && (
                                <span
                                  className={
                                    low ? 'badge badge-warning' : 'badge'
                                  }
                                >
                                  {low && (
                                    <AlertTriangle
                                      className="h-3 w-3"
                                      strokeWidth={1.75}
                                    />
                                  )}
                                  {attendance}% attendance
                                </span>
                              )}
                              {course.professor && (
                                <span className="text-[11px] text-ink-muted">
                                  {course.professor}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleDeleteCourse(course)}
                              disabled={removing === course.id}
                              className="btn-icon h-7 w-7 text-ink-muted hover:text-danger"
                              aria-label={`Remove ${course.name}`}
                            >
                              {removing === course.id ? (
                                <Loader2
                                  className="h-3.5 w-3.5 animate-spin"
                                  strokeWidth={1.75}
                                />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                              )}
                            </button>
                          </div>
                        </div>

                        {course.progress > 0 && (
                          <div className="mt-2.5 max-w-sm">
                            <AnimatedProgress
                              value={course.progress}
                              size="sm"
                              showPercentage
                            />
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section className="surface lg:col-span-4">
              <div className="flex items-center justify-between border-b border-line px-5 py-3">
                <div>
                  <h2 className="text-[13px] font-semibold text-ink">
                    Deadlines
                  </h2>
                  <p className="text-[11px] text-ink-muted">
                    Exams and submission dates.
                  </p>
                </div>
                <CalendarClock
                  className="h-4 w-4 text-ink-muted"
                  strokeWidth={1.75}
                />
              </div>

              {exams.length === 0 ? (
                <div className="p-5">
                  <EmptyState
                    title="Nothing scheduled"
                    description="Log mid-terms, finals and lab submissions so they sit beside your courses."
                    figure="plot"
                    compact
                    action={
                      <button
                        type="button"
                        onClick={openExam}
                        className="btn-secondary"
                      >
                        <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
                        Add deadline
                      </button>
                    }
                  />
                </div>
              ) : (
                <ul className="divide-y divide-line">
                  {sortedExams.map((exam) => {
                    const date = examDate(exam.date);
                    return (
                      <li
                        key={exam.id}
                        className="group flex items-start gap-3 px-5 py-3.5"
                      >
                        <div className="w-14 shrink-0 border-r border-line pr-3">
                          <p className="mono text-[10px] text-ink-muted">
                            {exam.courseCode || 'Assessment'}
                          </p>
                          <p className="mt-0.5 text-[11px] font-semibold leading-tight text-ink">
                            {date.label}
                          </p>
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-[12px] font-semibold text-ink">
                              {exam.title}
                            </p>
                            {date.sort < Date.now() && (
                              <span className="badge h-4 px-1.5 text-[10px]">
                                Past
                              </span>
                            )}
                          </div>
                          <p className="mono mt-0.5 text-[10px] text-ink-muted">
                            {examTime(exam.date) || 'Time not set'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeleteExam(exam)}
                          disabled={removing === exam.id}
                          className="btn-icon h-6 w-6 shrink-0 text-ink-muted opacity-0 transition-opacity hover:text-danger group-hover:opacity-100 focus-visible:opacity-100"
                          aria-label={`Remove ${exam.title}`}
                        >
                          {removing === exam.id ? (
                            <Loader2
                              className="h-3 w-3 animate-spin"
                              strokeWidth={1.75}
                            />
                          ) : (
                            <Trash2 className="h-3 w-3" strokeWidth={1.75} />
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>

          <p className="flex items-center gap-1.5 text-[11px] text-ink-muted">
            <GraduationCap className="h-3.5 w-3.5" strokeWidth={1.75} />
            University work is tracked separately from roadmap progress and does
            not change your generated plan.
            <button
              type="button"
              onClick={() => void load()}
              className="ml-auto inline-flex items-center gap-1 text-ink-muted hover:text-ink"
            >
              <RefreshCw className="h-3 w-3" strokeWidth={1.75} />
              Refresh
            </button>
          </p>
        </>
      )}

      <Modal
        open={courseOpen}
        onClose={() => {
          if (!savingCourse) setCourseOpen(false);
        }}
        title="Add a course"
        description="Record a unit you are taking this semester."
        footer={
          <>
            <button
              type="button"
              onClick={() => setCourseOpen(false)}
              disabled={savingCourse}
              className="btn-ghost"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="course-form"
              disabled={savingCourse}
              className="btn-primary"
            >
              {savingCourse ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
              ) : (
                <BookOpen className="h-3.5 w-3.5" strokeWidth={1.75} />
              )}
              {savingCourse ? 'Saving…' : 'Save course'}
            </button>
          </>
        }
      >
        <form id="course-form" onSubmit={handleCreateCourse} className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="course-code" className="field-label">
                Code
              </label>
              <input
                id="course-code"
                type="text"
                required
                placeholder="CS301"
                value={courseForm.code}
                onChange={(event) =>
                  setCourseForm((form) => ({ ...form, code: event.target.value }))
                }
                className="field-input font-mono uppercase"
              />
            </div>
            <div className="col-span-2">
              <label htmlFor="course-name" className="field-label">
                Course title
              </label>
              <input
                id="course-name"
                type="text"
                required
                placeholder="Database Systems"
                value={courseForm.name}
                onChange={(event) =>
                  setCourseForm((form) => ({ ...form, name: event.target.value }))
                }
                className="field-input"
              />
            </div>
          </div>

          <div className="sm:w-36">
            <label htmlFor="course-credits" className="field-label">
              Credits
            </label>
            <input
              id="course-credits"
              type="number"
              min={1}
              max={10}
              value={courseForm.credits}
              onChange={(event) =>
                setCourseForm((form) => ({
                  ...form,
                  credits: event.target.value,
                }))
              }
              className="field-input mono"
            />
          </div>

          <p className="text-[11px] leading-relaxed text-ink-muted">
            Attendance and syllabus progress stay on the course record and are
            updated independently of this form.
          </p>

          {formError && (
            <p
              role="alert"
              className="rounded-md border border-danger/20 bg-danger-soft px-3 py-2 text-[11px] text-danger"
            >
              {formError}
            </p>
          )}
        </form>
      </Modal>

      <Modal
        open={examOpen}
        onClose={() => {
          if (!savingExam) setExamOpen(false);
        }}
        title="Add a deadline"
        description="Track an exam or submission date and time."
        footer={
          <>
            <button
              type="button"
              onClick={() => setExamOpen(false)}
              disabled={savingExam}
              className="btn-ghost"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="exam-form"
              disabled={savingExam}
              className="btn-primary"
            >
              {savingExam ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
              ) : (
                <CalendarClock className="h-3.5 w-3.5" strokeWidth={1.75} />
              )}
              {savingExam ? 'Saving…' : 'Save deadline'}
            </button>
          </>
        }
      >
        <form id="exam-form" onSubmit={handleCreateExam} className="space-y-4">
          <div>
            <label htmlFor="exam-title" className="field-label">
              Title
            </label>
            <input
              id="exam-title"
              type="text"
              required
              placeholder="Operating Systems mid-term"
              value={examForm.title}
              onChange={(event) =>
                setExamForm((form) => ({ ...form, title: event.target.value }))
              }
              className="field-input"
            />
          </div>

          <div>
            <label htmlFor="exam-date" className="field-label">
              Date and time
            </label>
            <input
              id="exam-date"
              type="datetime-local"
              required
              value={examForm.date}
              onChange={(event) =>
                setExamForm((form) => ({ ...form, date: event.target.value }))
              }
              className="field-input mono"
            />
            <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
              The timestamp is stored on the academic calendar so the assessment
              appears with the correct time.
            </p>
          </div>

          {formError && (
            <p
              role="alert"
              className="rounded-md border border-danger/20 bg-danger-soft px-3 py-2 text-[11px] text-danger"
            >
              {formError}
            </p>
          )}
        </form>
      </Modal>
    </div>
  );
};
