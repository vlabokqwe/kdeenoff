import { Global, Module } from "@nestjs/common";
import { FollowersChatController } from "./followers-chat.controller";
import { FollowersChatService } from "./followers-chat.service";

@Global()
@Module({
  controllers: [FollowersChatController],
  providers: [FollowersChatService],
  exports: [FollowersChatService],
})
export class FollowersChatModule {}
