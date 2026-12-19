import { Global, Module } from "@nestjs/common";
import { RefChatAiService } from "./ref-chat-ai.service";
import { RefChatController } from "./ref-chat.controller";
import { RefChatService } from "./ref-chat.service";

@Global()
@Module({
  controllers: [RefChatController],
  providers: [RefChatAiService, RefChatService],
  exports: [RefChatAiService, RefChatService],
})
export class RefChatModule {}
