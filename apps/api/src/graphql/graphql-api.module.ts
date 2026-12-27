import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { ApolloServerPluginLandingPageDisabled } from '@apollo/server/plugin/disabled';
import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { GraphQLModule } from '@nestjs/graphql';
import { ConfigModule } from '../config/config.module';
import { CONFIG_TOKEN } from '../config/enums/config.enum';
import { AppConfig } from '../config/interfaces/app-config.interface';
import { GRAPHQL_ROUTE } from './enums/graphql.enum';
import { formatGraphQLError } from './graphql-error.formatter';
import { PersistedQueriesMiddleware } from './persisted-queries.middleware';
import { depthLimitRule } from './rules/depth-limit.rule';
import { BigIntScalar } from '@utility/bigint';

// Apollo ships separate ESM and CJS type declarations; this plugin type comes from the ESM
// set while @nestjs/apollo expects the CJS one. They are the same at runtime.
const landingPageDisabled = (): NonNullable<ApolloDriverConfig['plugins']>[number] =>
  ApolloServerPluginLandingPageDisabled() as unknown as NonNullable<
    ApolloDriverConfig['plugins']
  >[number];

@Module({
  imports: [
    ConfigModule,
    GraphQLModule.forRootAsync<ApolloDriverConfig>({
      driver: ApolloDriver,
      imports: [ConfigModule],
      inject: [CONFIG_TOKEN.APP_CONFIG],
      useFactory: (config: AppConfig): ApolloDriverConfig => {
        const { allowArbitraryQueries, maxDepth } = config.graphql;
        return {
          path: `/${GRAPHQL_ROUTE.BASE}`,
          autoSchemaFile: true,
          sortSchema: true,
          // Introspection and the landing page are for local development only.
          introspection: allowArbitraryQueries,
          plugins: allowArbitraryQueries ? [] : [landingPageDisabled()],
          includeStacktraceInErrorResponses: false,
          validationRules: [depthLimitRule(maxDepth)],
          formatError: formatGraphQLError,
          context: ({ req, res }: { req: unknown; res: unknown }) => ({ req, res }),
        };
      },
    }),
  ],
  providers: [BigIntScalar, PersistedQueriesMiddleware],
})
export class GraphqlApiModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(PersistedQueriesMiddleware).forRoutes(GRAPHQL_ROUTE.BASE);
  }
}
