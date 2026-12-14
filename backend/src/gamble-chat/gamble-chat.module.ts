import { Global, Module } from "@nestjs/common";
import { GambleChatController } from "./gamble-chat.controller";
import { GambleChatService } from "./gamble-chat.service";

@Global()
@Module({
  controllers: [GambleChatController],
  providers: [GambleChatService],
  exports: [GambleChatService],
})
export class GambleChatModule {}
