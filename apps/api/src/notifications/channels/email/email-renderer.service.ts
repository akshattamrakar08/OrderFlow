import { Inject, Injectable } from '@nestjs/common';
import type { DatabaseConnection, NotificationTemplateRow } from '@datastore';
import { NOTIFICATION_CHANNEL } from '@datastore';
import { render } from 'ejs';
import { DATASTORE_TOKEN } from '../../../datastore/enums/datastore.enum';
import type { EmailContext } from './email.interface';

const ENTITIES: Record<string, string> = {
  '&times;': '×',
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#34;': '"',
  '&#39;': "'",
};

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

/**
 * Turns a template from the table and its values into the email's subject, HTML and plain text
 * twin. A template includes the shared parts (header, footer, button) by their `code`; those are
 * rows of the same table, read each time so an edit in the table shows on the next email.
 */
@Injectable()
export class EmailRenderer {
  constructor(@Inject(DATASTORE_TOKEN.DATABASE) private readonly database: DatabaseConnection) {}

  async render(template: NotificationTemplateRow, context: EmailContext): Promise<RenderedEmail> {
    const parts = new Map(
      (await this.database.dao.notificationTemplates.getParts(NOTIFICATION_CHANNEL.EMAIL)).map(
        (part) => [part.code, part.body],
      ),
    );
    const includer = (name: string) => {
      const body = parts.get(name);
      if (body === undefined) {
        throw new Error(`Template part ${name} does not exist`);
      }
      return { template: body };
    };
    const fill = (source: string | null, values: object, escape?: (text: string) => string) =>
      source ? render(source, values, { includer, ...(escape && { escape }) }) : '';
    // Subject, heading and preheader are plain text: they are escaped once, where the body shows them.
    const subject = fill(template.subject, context, String);
    const heading = fill(template.heading, context, String);
    const preheader = fill(template.preheader, context, String);
    const html = fill(template.body, { ...context, subject, heading, preheader });
    return { subject, html, text: toText(html) };
  }
}

function toText(html: string): string {
  return html
    .replace(/<head>[\s\S]*?<\/head>/gi, '')
    .replace(/<div style="display:none[\s\S]*?<\/div>/gi, '')
    .replace(/<\/(tr|p|h\d)>/gi, '\n')
    .replace(/<\/td>/gi, ' ')
    .replace(/<a [^>]*href="([^"]*)"[^>]*>([^<]*)<\/a>/gi, '$2 ($1)')
    .replace(/<[^>]+>/g, '')
    .replace(/&[#\w]+;/g, (entity) => ENTITIES[entity] ?? entity)
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}
