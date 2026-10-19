import { api } from '@/lib/api';

export type EventTypeCode =
  | 'BIRTHDAY'
  | 'WORK_ANNIVERSARY'
  | 'CONTRACT_RENEWAL'
  | 'ONBOARDING'
  | 'COMPANY_EVENT'
  | 'OTHER';

export interface EventCalendar {
  id: string;
  tenantId: string;
  title: string;
  description: string | null;
  type: EventTypeCode;
  eventDate: string;
  isRecurring: boolean;
  reminderDaysAhead: number[];
  relatedEmployeeId: string | null;
  createdById: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  relatedEmployee?: { id: string; employeeId: string; fullName: string; email: string } | null;
  createdBy?: { id: string; fullName: string; email: string } | null;
  daysUntil?: number;
  isUpcoming?: boolean;
}

export interface EventCalendarListParams {
  type?: string;
  employeeId?: string;
  upcoming?: string;
  page?: string;
  limit?: string;
}

export interface EventCalendarListResponse {
  items: EventCalendar[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface CreateEventCalendarInput {
  title: string;
  description?: string;
  type?: EventTypeCode;
  eventDate: string;
  isRecurring?: boolean;
  reminderDaysAhead?: number[];
  relatedEmployeeId?: string;
}

export interface UpdateEventCalendarInput {
  title?: string;
  description?: string;
  type?: EventTypeCode;
  eventDate?: string;
  isRecurring?: boolean;
  reminderDaysAhead?: number[];
  relatedEmployeeId?: string;
}

export const eventTypeLabels: Record<EventTypeCode, string> = {
  BIRTHDAY: 'Hari Lahir',
  WORK_ANNIVERSARY: 'Anniversari Kerja',
  CONTRACT_RENEWAL: 'Pembaharuan Kontrak',
  ONBOARDING: 'Onboarding',
  COMPANY_EVENT: 'Acara Perusahaan',
  OTHER: 'Lainnya',
};

/** Alarm event: upcoming event whose reminderDaysAhead matches daysUntil today. */
export interface EventCalendarAlarm extends EventCalendar {
  /** Days until the event (0 = today, 1 = tomorrow, etc.) */
  daysUntil: number;
  /** Which reminder day triggered this alarm (from reminderDaysAhead) */
  reminderDay: number;
}

/**
 * Hitung apakah event memicu alarm hari ini berdasarkan reminderDaysAhead.
 * daysUntil = 0 berarti event hari ini, 1 = besok, dst.
 */
export function computeEventAlarms(
  events: EventCalendar[],
  referenceDate: Date = new Date(),
): EventCalendarAlarm[] {
  const today = new Date(referenceDate);
  today.setHours(0, 0, 0, 0);

  const alarms: EventCalendarAlarm[] = [];
  for (const ev of events) {
    const reminderDays: number[] = Array.isArray(ev.reminderDaysAhead)
      ? ev.reminderDaysAhead
      : [];

    for (const reminderDay of reminderDays) {
      const diffMs = new Date(ev.eventDate).getTime() - today.getTime();
      const daysUntil = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
      if (daysUntil === reminderDay) {
        alarms.push({
          ...ev,
          daysUntil,
          reminderDay,
        });
      }
    }
  }
  return alarms;
}

export async function fetchEventCalendar(params?: EventCalendarListParams): Promise<EventCalendarListResponse> {
  return api.get<EventCalendarListResponse>('/event-calendar', { params: params as Record<string, unknown> });
}

export async function fetchUpcomingEventCalendar(days?: string): Promise<EventCalendar[]> {
  return api.get<EventCalendar[]>('/event-calendar/upcoming', { params: days ? { days } : undefined });
}

export async function fetchEventCalendarById(id: string): Promise<EventCalendar> {
  return api.get<EventCalendar>(`/event-calendar/${id}`);
}

export async function createEventCalendar(data: CreateEventCalendarInput): Promise<EventCalendar> {
  return api.post<EventCalendar>('/event-calendar', data);
}

export async function updateEventCalendar(id: string, data: UpdateEventCalendarInput): Promise<EventCalendar> {
  return api.put<EventCalendar>(`/event-calendar/${id}`, data);
}

export async function deleteEventCalendar(id: string): Promise<void> {
  return api.delete(`/event-calendar/${id}`);
}