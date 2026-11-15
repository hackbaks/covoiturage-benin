import type { RatingItem } from './api-types';

export const MIN_REASON = 5;

export const ratingTone = (rating: number): 'good' | 'warn' | 'bad' => (rating >= 4 ? 'good' : rating >= 3 ? 'warn' : 'bad');
export const ratingBadge = (r: Pick<RatingItem, 'rating' | 'fromRole'>): string => `${r.rating}/5 · ${r.fromRole === 'DRIVER' ? 'conducteur' : 'passager'}`;
export const canSendDispute = (reason: string): boolean => reason.trim().length >= MIN_REASON;
