import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { traceIdMiddleware } from '@utility/http';
import { API_DESCRIPTION, API_NAME, API_VERSION } from './common/constants/api.constant';
import { COOKIE_NAME } from './users/enums/auth.enum';
import { SWAGGER_ROUTE } from './common/enums/api.enum';

/** HTTP wiring shared by the real server and the e2e tests. */
export function configureApp(app: INestApplication): void {
  app.use(traceIdMiddleware);
  app.use(cookieParser());
  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle(API_NAME)
      .setDescription(API_DESCRIPTION)
      .setVersion(API_VERSION)
      .addCookieAuth(COOKIE_NAME.ACCESS_TOKEN)
      .build(),
  );
  SwaggerModule.setup(SWAGGER_ROUTE.DOCS, app, document);
}
