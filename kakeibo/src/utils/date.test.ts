import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { currentMonthString, lastMonthString } from './date';

describe('currentMonthString', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('YYYY-MM 形式を返す', () => {
    vi.setSystemTime(new Date('2026-04-29T10:00:00Z'));
    expect(currentMonthString()).toBe('2026-04');
  });

  it('1月は 01 にゼロ埋め', () => {
    vi.setSystemTime(new Date('2026-01-15T00:00:00Z'));
    expect(currentMonthString()).toBe('2026-01');
  });
});

describe('lastMonthString', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('前月の YYYY-MM を返す', () => {
    vi.setSystemTime(new Date('2026-04-29T10:00:00Z'));
    expect(lastMonthString()).toBe('2026-03');
  });

  it('1月の前月は前年12月', () => {
    vi.setSystemTime(new Date('2026-01-15T00:00:00Z'));
    expect(lastMonthString()).toBe('2025-12');
  });
});
