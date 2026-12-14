import { Global, Module } from "@nestjs/common";
import { NewsController } from "./news.controller";
import { NewsService } from "./news.service";

@Global()
@Module({
  controllers: [NewsController],
  providers: [NewsService],
  exports: [NewsService],
})
export class NewsModule {}
