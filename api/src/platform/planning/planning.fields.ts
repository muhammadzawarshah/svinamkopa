import { BadRequestException } from '@nestjs/common';

export const PLANNING_KINDS = ['task','vendor','budget','guest','timeline','appointment','document','decision','lead','file'] as const;
export type PlanningKind = typeof PLANNING_KINDS[number];
type Rule = { type?: 'text'|'email'|'date'|'money'|'integer'|'uuid'|'boolean'; values?: readonly string[]; required?: boolean; max?: number };
const text: Rule = { type: 'text', max: 4000 };
const title: Rule = { type: 'text', max: 160, required: true };
const date: Rule = { type: 'date' };
const money: Rule = { type: 'money' };
const reference: Rule = { type: 'uuid' };
const status = (...values: string[]): Rule => ({ values });
const contact = { email: { type: 'email' } as Rule, phone: { type: 'text', max: 40 } as Rule };
export const PLANNING_FIELDS: Record<PlanningKind, Record<string, Rule>> = {
  task: { title, description: text, status: status('todo','in_progress','done'), priority: status('low','normal','high'), dueAt: date, assigneeId: reference, category: text, templateKey: { ...text, max: 80 } },
  vendor: { title, category: text, contactName: text, ...contact, status: status('shortlisted','contacted','booked','cancelled'), quoteAmount: money, depositPaid: money, balanceDue: money, currency: status('EUR','USD','GBP','PKR'), dueAt: date, arrivalAt: date, notes: text },
  budget: { title, category: text, vendorId: reference, estimate: money, actual: money, paid: money, currency: status('EUR','USD','GBP','PKR'), dueAt: date, notes: text },
  guest: { title, ...contact, household: text, rsvp: status('pending','attending','declined'), plusOne: text, meal: text, dietary: text, tableName: text, events: text, notes: text },
  timeline: { title, startAt: { ...date, required: true }, endAt: date, assigneeId: reference, vendorId: reference, location: text, status: status('planned','confirmed','done'), notes: text },
  appointment: { title, startAt: { ...date, required: true }, endAt: date, assigneeId: reference, location: text, status: status('scheduled','completed','cancelled'), notes: text },
  document: { title, documentType: { ...status('proposal','contract','invoice'), required: true }, content: { ...text, max: 30000, required: true }, amount: money, currency: status('EUR','USD','GBP','PKR'), dueAt: date, status: status('draft','sent','accepted','paid','cancelled'), invoiceNumber: { ...text, max: 80 }, paidAt: date, paymentMethod: text, paymentReference: text, assigneeId: reference },
  decision: { title, description: text, dueAt: date, assigneeId: reference, status: status('pending','approved','rejected'), notes: text },
  lead: { title, ...contact, weddingDate: date, estimatedBudget: money, currency: status('EUR','USD','GBP','PKR'), stage: status('new','contacted','consultation','proposal','booked','lost'), nextFollowUpAt: date, assigneeId: reference, notes: text },
  file: { title, description: text },
};
export function validatePlanningData(kind: PlanningKind, input: Record<string, unknown>): Record<string, unknown> {
  const fields = PLANNING_FIELDS[kind];
  if (!fields || !input || Array.isArray(input) || typeof input !== 'object') throw new BadRequestException('Choose a valid planning item');
  const result: Record<string, unknown> = {};
  for (const key of Object.keys(input)) if (!fields[key]) throw new BadRequestException(`Unknown field: ${key}`);
  for (const [key, rule] of Object.entries(fields)) {
    const raw = input[key];
    if (raw === undefined || raw === null || raw === '') { if (rule.required) throw new BadRequestException(`${key} is required`); continue; }
    if (rule.type === 'money' || rule.type === 'integer') {
      if (typeof raw !== 'number' || !Number.isSafeInteger(raw) || raw < 0 || raw > 100000000000) throw new BadRequestException(`${key} must be a non-negative integer in minor currency units`);
    } else {
      if (typeof raw !== 'string' || raw.length > (rule.max ?? 4000)) throw new BadRequestException(`Invalid ${key}`);
      const value = raw.trim();
      if (rule.required && !value) throw new BadRequestException(`${key} is required`);
      if (rule.values && !rule.values.includes(value)) throw new BadRequestException(`Invalid ${key}`);
      if (rule.type === 'uuid' && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) throw new BadRequestException(`Invalid ${key}`);
      if (rule.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) throw new BadRequestException('Enter a valid email');
      if (rule.type === 'date' && (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}.*(?:Z|[+-]\d{2}:\d{2})$/.test(value) || !Number.isFinite(Date.parse(value)))) throw new BadRequestException(`${key} must include a date, time and timezone`);
      result[key] = rule.type === 'date' ? new Date(value).toISOString() : value;
      continue;
    }
    result[key] = raw;
  }
  if (result.startAt && result.endAt && String(result.endAt) < String(result.startAt)) throw new BadRequestException('End time must be after the start');
  return result;
}
