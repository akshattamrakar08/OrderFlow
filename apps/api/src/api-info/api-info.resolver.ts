import { Query, Resolver } from '@nestjs/graphql';
import { ApiInfoService } from './api-info.service';
import { ApiInfoModel } from './graphql/api-info.model';

@Resolver(() => ApiInfoModel)
export class ApiInfoResolver {
  constructor(private readonly apiInfoService: ApiInfoService) {}

  @Query(() => ApiInfoModel, { name: 'apiInfo', description: 'Name and version of this API' })
  apiInfo(): ApiInfoModel {
    return this.apiInfoService.getInfo();
  }
}
