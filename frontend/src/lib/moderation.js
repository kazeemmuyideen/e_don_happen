import { REASON_TEMPLATES } from '../data/moderation.js';

export const QUICK_ACTIONS = {
  approve: {
    endpoint: (id) => `/moderation/reports/${id}/approve`,
    reason: REASON_TEMPLATES.verified[0].text,
    success: 'Report approved as verified.',
  },
  flag: {
    endpoint: (id) => `/moderation/reports/${id}/flag`,
    reason: REASON_TEMPLATES.under_review[0].text,
    success: 'Report flagged for a second review.',
  },
  reject: {
    endpoint: (id) => `/moderation/reports/${id}/reject`,
    reason: REASON_TEMPLATES.removed[0].text,
    success: 'Report rejected and removed from the public feed.',
  },
};

export function confirmQuickAction(kind, reason) {
  const label = kind === 'approve' ? 'Approve' : kind === 'reject' ? 'Reject' : 'Flag';
  return window.confirm(`${label} this report?\n\n${reason}`);
}
