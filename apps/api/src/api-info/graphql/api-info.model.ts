import { Field, ObjectType } from '@nestjs/graphql';

@ObjectType('ApiInfo')
export class ApiInfoModel {
  @Field()
  name!: string;

  @Field()
  version!: string;
}
