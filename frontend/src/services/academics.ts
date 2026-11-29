import { apiClient } from './client';
import { AcademicCourse, AcademicExam } from '../types';

export const academicsApi = {
  getSummary: async () => {
    return apiClient('/academics/summary');
  },

  getAcademics: async (): Promise<{ courses: AcademicCourse[]; exams: AcademicExam[] }> => {
    const [courses, events] = await Promise.all([
      academicsApi.listCourses().catch(() => []),
      academicsApi.listEvents().catch(() => []),
    ]);
    return {
      courses,
      exams: events,
    };
  },

  listCourses: async (): Promise<AcademicCourse[]> => {
    const data = await apiClient('/academics/courses');
    return (data || []).map((c: any) => ({
      id: c.id,
      code: c.code || '',
      name: c.name || '',
      professor: c.professor || '',
      credits: c.credits || 3,
      grade: c.grade || undefined,
      attendance: c.attendancePct ? `${c.attendancePct}%` : (c.attendance || '100%'),
      progress: c.progress || 0,
      semester: c.semester || 'Current Semester',
    }));
  },

  createCourse: async (courseData: Partial<AcademicCourse>) => {
    return apiClient('/academics/courses', {
      method: 'POST',
      body: JSON.stringify({
        code: courseData.code,
        name: courseData.name,
        credits: courseData.credits,
        syllabus_notes: courseData.professor,
      }),
    });
  },

  logAttendance: async (courseId: string, action: 'present' | 'absent') => {
    return apiClient(`/academics/courses/${courseId}/attendance`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
  },

  deleteCourse: async (courseId: string) => {
    return apiClient(`/academics/courses/${courseId}`, {
      method: 'DELETE',
    });
  },

  listEvents: async (): Promise<AcademicExam[]> => {
    const data = await apiClient('/academics/events');
    return (data || []).map((e: any) => ({
      id: e.id,
      title: e.title || '',
      courseCode: e.courseCode || e.course_id || '',
      date: e.eventDate || e.event_date || '',
      time: e.time || '10:00 AM',
      room: e.room || 'Hall 1',
    }));
  },

  createEvent: async (eventData: any) => {
    const dateVal = eventData.event_date || eventData.date || new Date().toISOString();
    return apiClient('/academics/events', {
      method: 'POST',
      body: JSON.stringify({
        title: eventData.title,
        event_type: eventData.eventType || eventData.event_type || 'exam',
        event_date: new Date(dateVal).toISOString(),
        course_id: eventData.courseId || eventData.course_id || undefined,
      }),
    });
  },

  deleteEvent: async (eventId: string) => {
    return apiClient(`/academics/events/${eventId}`, {
      method: 'DELETE',
    });
  },
};
