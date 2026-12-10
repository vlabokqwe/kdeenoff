import { Module } from "@nestjs/common";
import { ScheduleModule } from "@nestjs/schedule";
import { PartnerSyncModule } from "../partner-sync/partner-sync.module";
import { CronService } from "./cron.service";

@Module({
  imports: [ScheduleModule.forRoot(), PartnerSyncModule],
  providers: [CronService],
})
export class CronModule {}
