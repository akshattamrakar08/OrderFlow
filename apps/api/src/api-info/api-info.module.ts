import { Module } from '@nestjs/common';
import { ApiInfoResolver } from './api-info.resolver';
import { ApiInfoService } from './api-info.service';

@Module({
  providers: [ApiInfoResolver, ApiInfoService],
})
export class ApiInfoModule {}
