import { Global, Module } from "@nestjs/common";
import { PartnerSyncModule } from "../partner-sync/partner-sync.module";
import { AdminController } from "./admin.controller";
import { AdminService } from "./admin.service";

@Global()
@Module({
  imports: [PartnerSyncModule],
  controllers: [AdminController],
  providers: [AdminService],
  exports: [AdminService],
})
export class AdminModule {}
