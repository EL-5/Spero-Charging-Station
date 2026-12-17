import { formatGh, normaliseGh } from './msisdn';

describe('normaliseGh', () => {
  it('accepts the four ways a Ghanaian number gets typed', () => {
    expect(normaliseGh('0244123456')).toBe('+233244123456');
    expect(normaliseGh('0244 123 456')).toBe('+233244123456');
    expect(normaliseGh('+233244123456')).toBe('+233244123456');
    expect(normaliseGh('233244123456')).toBe('+233244123456');
    expect(normaliseGh('244123456')).toBe('+233244123456');
  });

  it('refuses what is not a Ghanaian mobile number', () => {
    expect(normaliseGh('')).toBeNull();
    expect(normaliseGh('024412345')).toBeNull();
    expect(normaliseGh('02441234567')).toBeNull();
    expect(normaliseGh('+447700900000')).toBeNull();
  });

  it('formats back the way it is printed on a SIM pack', () => {
    expect(formatGh('+233244123456')).toBe('0244 123 456');
  });
});
