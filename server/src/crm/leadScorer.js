/**
 * Evaluates BANT criteria (Budget, Authority, Need, Timeline) deterministically.
 * @param {Object} lead 
 * @returns {{ score: number, status: string, breakdown: Object }}
 */
export function calculateLeadScore(lead) {
  let score = 0;
  const breakdown = {
    budget: 0,
    authority: 0,
    need: 0,
    timeline: 0
  };

  // 1. Budget fit (Max 30 points)
  const budget = parseFloat(lead.budget) || 0;
  if (budget >= 1999) {
    breakdown.budget = 30;
  } else if (budget >= 799) {
    breakdown.budget = 25;
  } else if (budget >= 299) {
    breakdown.budget = 15;
  } else if (budget > 0) {
    breakdown.budget = 5;
  }
  score += breakdown.budget;

  // 2. Decision-making Authority (Max 25 points)
  const authority = (lead.decision_authority || '').toLowerCase();
  if (/decision maker|founder|cxo|vp|director|ceo|cto|owner/i.test(authority)) {
    breakdown.authority = 25;
  } else if (/influencer|lead|manager|head/i.test(authority)) {
    breakdown.authority = 15;
  } else if (authority.length > 0) {
    breakdown.authority = 5;
  }
  score += breakdown.authority;

  // 3. Business Need / Product Fit (Max 25 points)
  const reqs = (lead.requirements || '').trim();
  if (reqs.length >= 30) {
    breakdown.need = 25;
  } else if (reqs.length > 0) {
    breakdown.need = 12;
  }
  score += breakdown.need;

  // 4. Purchase Timeline / Urgency (Max 20 points)
  const timeline = (lead.purchase_urgency || '').toLowerCase();
  if (/immediate|asap|now|urgent|this month|within 30 days/i.test(timeline)) {
    breakdown.timeline = 20;
  } else if (/quarter|1-3 months|soon/i.test(timeline)) {
    breakdown.timeline = 12;
  } else if (timeline.length > 0) {
    breakdown.timeline = 5;
  }
  score += breakdown.timeline;

  // Deterministic Status Assignment
  let status = lead.qualification_status || 'New';
  if (status !== 'Converted' && status !== 'Lost') {
    if (score >= 60) {
      status = 'Qualified';
    } else if (score >= 30) {
      status = 'Follow-up';
    } else if (lead.email || lead.phone) {
      status = 'Contacted';
    } else {
      status = 'New';
    }
  }

  return {
    score,
    status,
    breakdown
  };
}
