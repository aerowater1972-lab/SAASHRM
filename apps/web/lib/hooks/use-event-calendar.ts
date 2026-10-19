import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import * as eventCalendarApi from '@/lib/api/event-calendar';
import type {
  EventCalendar,
  EventCalendarListParams,
  CreateEventCalendarInput,
  UpdateEventCalendarInput,
  EventCalendarAlarm,
} from '@/lib/api/event-calendar';

export function useEventCalendar(params?: EventCalendarListParams) {
  return useQuery<EventCalendar[], Error>({
    queryKey: ['event-calendar', 'all', params],
    queryFn: () => eventCalendarApi.fetchEventCalendar(params).then((r) => r.items),
  });
}

export function useUpcomingEventCalendar(days?: string) {
  return useQuery<EventCalendar[], Error>({
    queryKey: ['event-calendar', 'upcoming', days],
    queryFn: () => eventCalendarApi.fetchUpcomingEventCalendar(days),
  });
}

export function useEventCalendarDetail(id: string) {
  return useQuery<EventCalendar, Error>({
    queryKey: ['event-calendar', 'detail', id],
    queryFn: () => eventCalendarApi.fetchEventCalendarById(id),
    enabled: !!id,
  });
}

export function useCreateEventCalendar() {
  const qc = useQueryClient();
  return useMutation<EventCalendar, Error, CreateEventCalendarInput>({
    mutationFn: (data) => eventCalendarApi.createEventCalendar(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['event-calendar'] });
    },
  });
}

export function useUpdateEventCalendar() {
  const qc = useQueryClient();
  return useMutation<EventCalendar, Error, { id: string; data: UpdateEventCalendarInput }>({
    mutationFn: ({ id, data }) => eventCalendarApi.updateEventCalendar(id, data),
    onSuccess: (_, { id }) => {
      qc.invalidateQueries({ queryKey: ['event-calendar', 'detail', id] });
      qc.invalidateQueries({ queryKey: ['event-calendar'] });
    },
  });
}

export function useDeleteEventCalendar() {
  const qc = useQueryClient();
  return useMutation<void, Error, string>({
    mutationFn: (id) => eventCalendarApi.deleteEventCalendar(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['event-calendar'] });
    },
  });
}

/**
 * Hook untuk alarm banners: mengambil event yang akan datang (default 30 hari)
 * dan memfilter hanya yang memicu alarm hari ini berdasarkan reminderDaysAhead.
 */
export function useUpcomingEventCalendarAlarm(days?: string) {
  return useQuery<EventCalendarAlarm[], Error>({
    queryKey: ['event-calendar', 'alarm', days],
    queryFn: async () => {
      const events = await eventCalendarApi.fetchUpcomingEventCalendar(days);
      return eventCalendarApi.computeEventAlarms(events);
    },
  });
}