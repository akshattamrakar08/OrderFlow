import { createTransport } from 'nodemailer';
import { GmailEmailTransport } from './gmail-email-transport';

jest.mock('nodemailer');

describe('GmailEmailTransport', () => {
  const sendMail = jest.fn().mockResolvedValue({});

  beforeEach(() => {
    sendMail.mockClear();
    jest.mocked(createTransport).mockReturnValue({ sendMail } as never);
  });

  it('logs in to Gmail over TLS with the account and its app password', () => {
    new GmailEmailTransport('shop@gmail.com', 'app-password', 'OrderFlow');
    expect(createTransport).toHaveBeenCalledWith({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: { user: 'shop@gmail.com', pass: 'app-password' },
    });
  });

  it('sends from the shop name with both the HTML and the plain text', async () => {
    const transport = new GmailEmailTransport('shop@gmail.com', 'app-password', 'OrderFlow');
    await transport.send({ to: 'ada@example.com', subject: 'Hi', html: '<p>Hi</p>', text: 'Hi' });
    expect(sendMail).toHaveBeenCalledWith({
      from: { name: 'OrderFlow', address: 'shop@gmail.com' },
      to: 'ada@example.com',
      subject: 'Hi',
      html: '<p>Hi</p>',
      text: 'Hi',
    });
  });
});
