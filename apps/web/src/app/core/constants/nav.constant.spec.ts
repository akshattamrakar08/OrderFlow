import { NAV_ITEMS } from './nav.constant';

describe('NAV_ITEMS', () => {
  it('has unique paths', () => {
    const paths = NAV_ITEMS.map((item) => item.path);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it('keeps the phone tab bar to five tabs', () => {
    expect(NAV_ITEMS.filter((item) => item.tab)).toHaveLength(5);
  });
});
