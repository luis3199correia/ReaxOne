import { frontendBaseUrl } from './frontend-url';

describe('frontendBaseUrl', () => {
  const original = process.env.FRONTEND_URL;
  afterEach(() => {
    if (original === undefined) delete process.env.FRONTEND_URL;
    else process.env.FRONTEND_URL = original;
  });

  it('uses only the first address when FRONTEND_URL is a comma-separated list', () => {
    process.env.FRONTEND_URL = 'https://reaxone.com, https://www.reaxone.com';

    expect(frontendBaseUrl()).toBe('https://reaxone.com');
  });

  it('removes trailing slashes', () => {
    process.env.FRONTEND_URL = 'https://reaxone.com/';

    expect(frontendBaseUrl()).toBe('https://reaxone.com');
  });

  it('falls back to the default site when FRONTEND_URL is missing or empty', () => {
    delete process.env.FRONTEND_URL;
    expect(frontendBaseUrl()).toBe('https://reaxone.com');

    process.env.FRONTEND_URL = ' , ';
    expect(frontendBaseUrl('http://localhost:3000')).toBe('http://localhost:3000');
  });
});
