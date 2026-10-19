'use client';

import { Bell, X, Calendar, Cake, Gift, Users, Briefcase } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useUpcomingEventCalendarAlarm } from '@/lib/hooks/use-event-calendar';
import { eventTypeLabels } from '@/lib/api/event-calendar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

const TYPE_ICONS: Record<string, React.ElementType> = {
  BIRTHDAY: Cake,
  WORK_ANNIVERSARY: Gift,
  CONTRACT_RENEWAL: Briefcase,
  ONBOARDING: Users,
  COMPANY_EVENT: Calendar,
  OTHER: Bell,
};

interface EventCalendarAlarmBannerProps {
  days?: string;
  dismissible?: boolean;
  className?: string;
}

export function EventCalendarAlarmBanner({
  days = '30',
  dismissible = true,
  className,
}: EventCalendarAlarmBannerProps) {
  const { data: alarms, isLoading, error } = useUpcomingEventCalendarAlarm(days);
  const [dismissed, setDismissed] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted || isLoading || dismissed) return null;
  if (error) return null;
  if (!alarms || alarms.length === 0) return null;

  return (
    <div className={className}>
      {alarms.map((alarm) => {
        const Icon = TYPE_ICONS[alarm.type] ?? Bell;
        const daysLabel =
          alarm.daysUntil === 0
            ? 'hari ini'
            : alarm.daysUntil === 1
              ? 'besok'
              : `dalam ${alarm.daysUntil} hari`;
        return (
          <Card
            key={alarm.id}
            className="border-l-4 border-orange-500 bg-orange-50/50 mb-2 animate-in fade-in slide-in-from-top-2 duration-300"
          >
            <div className="flex items-start gap-3 p-3">
              <div className="flex-shrink-0 w-8 h-8 rounded-full bg-orange-500/20 flex items-center justify-center text-orange-600">
                <Icon size={20} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs font-semibold text-orange-800">
                    ⏰ Pengingat Acara
                  </span>
                  <Badge variant="secondary" className="text-xs ml-auto">
                    {eventTypeLabels[alarm.type] ?? alarm.type}
                  </Badge>
                </div>
                <div className="text-sm font-medium text-foreground">{alarm.title}</div>
                {alarm.description && (
                  <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">
                    {alarm.description}
                  </p>
                )}
                <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
                  <Calendar size={14} className="shrink-0" />
                  <span>
                    {alarm.eventDate} ({daysLabel}, reminder {alarm.reminderDay} hari)
                  </span>
                  {alarm.relatedEmployee && (
                    <>
                      <span className="mx-1">•</span>
                      <span>{alarm.relatedEmployee.fullName}</span>
                    </>
                  )}
                </div>
              </div>
              {dismissible && (
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => setDismissed(true)}
                  aria-label="Tutup pengingat"
                  className="h-7 w-7 text-orange-600 hover:text-orange-800"
                >
                  <X size={16} />
                </Button>
              )}
            </div>
          </Card>
        );
      })}
    </div>
  );
}
