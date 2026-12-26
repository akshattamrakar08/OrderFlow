import { Injectable } from '@nestjs/common';
import { API_NAME, API_VERSION } from '../common/constants/api.constant';
import { ApiInfoModel } from './graphql/api-info.model';

@Injectable()
export class ApiInfoService {
  getInfo(): ApiInfoModel {
    return { name: API_NAME, version: API_VERSION };
  }
}
