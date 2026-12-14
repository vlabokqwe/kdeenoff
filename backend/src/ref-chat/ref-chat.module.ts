import { Global, Module } from "@nestjs/common";
import { RefChatController } from "./ref-chat.controller";
import { RefChatService } from "./ref-chat.service";

@Global()
@Module({
  controllers: [RefChatController],
  providers: [RefChatService],
  exports: [RefChatService],
})
export class RefChatModule {}
