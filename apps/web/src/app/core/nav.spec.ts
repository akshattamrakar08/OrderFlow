import { NAV_ITEMS } from './nav';

describe('NAV_ITEMS', () => {
  it('has unique paths', () => {
    const paths = NAV_ITEMS.map((item) => item.path);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it('keeps the phone tab bar to five tabs', () => {
    expect(NAV_ITEMS.filter((item) => item.tab)).toHaveLength(5);
  });

  it('never uses a path that the dev proxy forwards to the API', () => {
    for (const item of NAV_ITEMS) {
      expect(item.path).not.toMatch(/^(auth|customers|health)/);
    }
  });
});
