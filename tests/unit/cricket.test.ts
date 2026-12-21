import { describe, it, expect } from 'vitest';
import {
  formatOvers,
  getCurrentOverNumber,
  getRunsBucket,
  scorePrediction,
  calculateRunRate,
} from '../../shared/src/index';
import { moderateMessage } from '../../server/src/ai/moderationService';

describe('Cricket Rules & Helpers', () => {
  it('formats integer legal balls into cricket overs without floating-point errors', () => {
    expect(formatOvers(0)).toBe('0.0');
    expect(formatOvers(5)).toBe('0.5');
    expect(formatOvers(6)).toBe('1.0');
    expect(formatOvers(76)).toBe('12.4');
    expect(formatOvers(120)).toBe('20.0');
  });

  it('computes current 1-indexed over number', () => {
    expect(getCurrentOverNumber(0)).toBe(1);
    expect(getCurrentOverNumber(5)).toBe(1);
    expect(getCurrentOverNumber(6)).toBe(2);
    expect(getCurrentOverNumber(119)).toBe(20);
  });

  it('calculates run rate accurately', () => {
    expect(calculateRunRate(0, 0)).toBe(0);
    expect(calculateRunRate(60, 36)).toBe(10);
    expect(calculateRunRate(48, 30)).toBe(9.6);
  });
});

describe('Prediction Buckets & Scoring', () => {
  it('maps runs to correct buckets', () => {
    expect(getRunsBucket(0)).toBe('0-5');
    expect(getRunsBucket(5)).toBe('0-5');
    expect(getRunsBucket(6)).toBe('6-10');
    expect(getRunsBucket(10)).toBe('6-10');
    expect(getRunsBucket(11)).toBe('11+');
    expect(getRunsBucket(24)).toBe('11+');
  });

  it('scores predictions with exact (10), adjacent (3), and non-adjacent (0)', () => {
    expect(scorePrediction('0-5', '0-5')).toBe(10);
    expect(scorePrediction('0-5', '6-10')).toBe(3);
    expect(scorePrediction('0-5', '11+')).toBe(0);
    expect(scorePrediction('6-10', '11+')).toBe(3);
    expect(scorePrediction('11+', '11+')).toBe(10);
  });
});

describe('Chat Moderation', () => {
  it('rejects abusive language and spam deterministically', async () => {
    const res1 = await moderateMessage('You are an asshole');
    expect(res1.allowed).toBe(false);

    const res2 = await moderateMessage('Check out http://spam.example.com');
    expect(res2.allowed).toBe(false);

    const res3 = await moderateMessage('What a brilliant six!');
    expect(res3.allowed).toBe(true);
  });
});
