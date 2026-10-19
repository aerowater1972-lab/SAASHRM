import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { AnnouncementController } from './controllers/announcement.controller';
import { ForumController } from './controllers/forum.controller';
import { EventCalendarController } from './controllers/event-calendar.controller';
import { AnnouncementService } from './services/announcement.service';
import { ForumService } from './services/forum.service';
import { EventCalendarService } from './services/event-calendar.service';
import { EventCalendarReminderCron } from './services/event-calendar-reminder.cron';
import { IntegrationsModule } from '@modules/integrations/integrations.module';

@Module({
  imports: [ScheduleModule.forRoot(), IntegrationsModule],
  controllers: [
    AnnouncementController,
    ForumController,
    EventCalendarController,
  ],
  providers: [
    AnnouncementService,
    ForumService,
    EventCalendarService,
    EventCalendarReminderCron,
  ],
  exports: [
    AnnouncementService,
    ForumService,
    EventCalendarService,
  ],
})
export class CommunicationsModule {}