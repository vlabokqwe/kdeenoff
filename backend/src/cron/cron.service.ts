import { Injectable, Logger } from "@nestjs/common";
import { Cron, Interval } from "@nestjs/schedule";
import { PartnerSyncService } from "../partner-sync/partner-sync.service";
import { RafflesService } from "../raffles/raffles.service";
import { RefChatAiService } from "../ref-chat/ref-chat-ai.service";
import { WagerGrowthService } from "../wager-growth/wager-growth.service";

@Injectable()
export class CronService {
  private readonly logger = new Logger("Cron");

  constructor(
    private readonly wagerGrowth: WagerGrowthService,
    private readonly raffles: RafflesService,
    private readonly partnerSync: PartnerSyncService,
    private readonly refChatAi: RefChatAiService,
  ) {}

  @Interval(12_000)
  async handleRefChatAiTick(): Promise<void> {
    try {
      await this.refChatAi.runScheduledTick();
    } catch (err) {
      this.logger.error(`ref chat AI tick failed: ${(err as Error)?.message || err}`);
    }
  }

  @Cron("*/5 * * * *")
  async handlePartnerSync(): Promise<void> {
    try {
      await this.partnerSync.runScheduledPartnerSync();
    } catch (err) {
      this.logger.error(`scheduled partner sync failed: ${(err as Error)?.message || err}`);
    }
  }

  @Cron("*/15 * * * *")
  async handleScheduled(): Promise<void> {
    try {
      await this.raffles.finalizeExpiredTimerRaffles();
    } catch (err) {
      this.logger.error(`scheduled raffle finalization failed: ${(err as Error)?.message || err}`);
    }
    try {
      await this.wagerGrowth.runScheduledWagerGrowth();
    } catch (err) {
      this.logger.error(`scheduled wager growth failed: ${(err as Error)?.message || err}`);
    }
  }
}
