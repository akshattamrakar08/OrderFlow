import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { traceIdMiddleware } from '@utility/http';
import { API_DESCRIPTION, API_NAME, API_VERSION } from './common/constants/api.constant';
import { SWAGGER_ROUTE } from './common/enums/api.enum';

/** HTTP wiring shared by the real server and the e2e tests. */
export function configureApp(app: INestApplication): void {
  app.use(traceIdMiddleware);
  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle(API_NAME)
      .setDescription(API_DESCRIPTION)
      .setVersion(API_VERSION)
      .build(),
  );
  SwaggerModule.setup(SWAGGER_ROUTE.DOCS, app, document);
}
