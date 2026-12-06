const { rolls, normalizesFaces, normalizesCount, normalizesModifier } = require('../dice-logic.js');

describe('dice-logic', () => {
  test('normalizes valid faces', () => {
    expect(normalizesFaces(6)).toBe(6);
    expect(normalizesFaces(2)).toBe(2);
    expect(normalizesFaces(7)).toBeNull();
  });
  test('normalizes count', () => {
    expect(normalizesCount(1)).toBe(1);
    expect(normalizesCount(10)).toBe(10);
    expect(normalizesCount(0)).toBeNull();
    expect(normalizesCount(11)).toBeNull();
  });
  test('rolls produce valid total', () => {
    const r = rolls(6, 2, 3);
    expect(r).not.toBeNull();
    expect(r.rolls.length).toBe(2);
    expect(r.total).toBeGreaterThanOrEqual(5);
    expect(r.total).toBeLessThanOrEqual(15);
    expect(r.summary).toContain('2d6+3');
  });
  test('rejects invalid', () => {
    expect(rolls(5, 1, 0)).toBeNull();
    expect(rolls(6, 0, 0)).toBeNull();
  });
});
