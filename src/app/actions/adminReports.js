'use server';

import { cookies } from 'next/headers';
import { z } from 'zod';
import { COOKIE_NAME, verifyToken } from '@/lib/auth';
import { query } from '@/lib/db';

const ALLOWED_PROBLEMS = [
  'all',
  'construction',
  'waterlogging',
  'broken_ramp',
  'locked_gate',
  'broken_lift',
  'other',
];

const ALLOWED_STATUSES = ['all', 'pending', 'in_progress', 'resolved'];
const ALLOWED_PAGE_SIZES = [10, 25, 50];

function isValidDate(dateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [year, month, day] = dateStr.split('-').map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

function escapeIlike(str) {
  return str.replace(/[\\%_]/g, '\\$&');
}

const optionalDateSchema = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() !== '' ? v.trim() : null))
  .refine((v) => v === null || isValidDate(v), {
    message: 'Invalid date. Must be in YYYY-MM-DD format.',
  });

const filterInputSchema = z
  .object({
    search: z
      .string()
      .optional()
      .transform((v) => {
        const trimmed = v?.trim();
        return trimmed ? trimmed : null;
      }),
    problem: z.enum(ALLOWED_PROBLEMS).default('all'),
    status: z.enum(ALLOWED_STATUSES).default('all'),
    from: optionalDateSchema,
    to: optionalDateSchema,
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce
      .number()
      .int()
      .refine((n) => ALLOWED_PAGE_SIZES.includes(n), {
        message: 'Invalid pageSize.',
      })
      .default(10),
  })
  .refine((data) => !(data.from && data.to && data.from > data.to), {
    message: "'from' date cannot be after 'to' date.",
  });

const BASE_CTE = `
WITH combined_reports AS (
  SELECT
    'barrier'::text AS source,
    br.id,
    br.barrier_type::text AS problem,
    br.description::text AS description,
    br.reporter_name::text AS reporter_name,
    br.status::text AS status,
    br.created_at,
    br.updated_at,
    br.latitude,
    br.longitude,
    NULL::integer AS building_id,
    NULL::integer AS lift_number,
    NULL::text AS floor,
    NULL::text AS problem_detail,
    COALESCE(barrier_report_places.place_name, 'Near ' || cb.name, 'Unknown location')::text AS location_name
  FROM barrier_reports br
  LEFT JOIN barrier_report_places ON barrier_report_places.report_id = br.id
  LEFT JOIN LATERAL (
    SELECT b.name
    FROM buildings b
    ORDER BY (
      (b.latitude - br.latitude) * (b.latitude - br.latitude) +
      ((b.longitude - br.longitude) * cos(radians(br.latitude))) * ((b.longitude - br.longitude) * cos(radians(br.latitude)))
    ) ASC
    LIMIT 1
  ) cb ON true

  UNION ALL

  SELECT
    'lift'::text AS source,
    lr.id,
    'broken_lift'::text AS problem,
    lr.description::text AS description,
    lr.reporter_name::text AS reporter_name,
    lr.status::text AS status,
    lr.created_at,
    lr.updated_at,
    b.latitude,
    b.longitude,
    lr.building_id,
    lr.lift_number,
    lr.floor::text AS floor,
    lr.problem::text AS problem_detail,
    b.name::text AS location_name
  FROM lift_reports lr
  JOIN buildings b ON lr.building_id = b.id
)
`;

export async function getAdminReportsAction(rawInput = {}) {
  // 1. Authentication & authorization check (estate_staff only)
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  const user = await verifyToken(token);

  if (!user) {
    return { ok: false, error: 'Unauthorized' };
  }

  if (user.role !== 'estate_staff') {
    return { ok: false, error: 'Only estate staff can access barrier reports.' };
  }

  // 2. Validate filter & pagination parameters using Zod
  const parsed = filterInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues?.[0]?.message || 'Invalid filter parameters.',
    };
  }

  const { search, problem, status, from, to, page, pageSize } = parsed.data;

  // 3. Build parameterized SQL conditions
  const countsConditions = [];
  const countsParams = [];

  if (search) {
    countsParams.push(`%${escapeIlike(search)}%`);
    countsConditions.push(
      `(location_name ILIKE $${countsParams.length} OR description ILIKE $${countsParams.length} OR reporter_name ILIKE $${countsParams.length} OR problem_detail ILIKE $${countsParams.length})`
    );
  }

  if (problem !== 'all') {
    countsParams.push(problem);
    countsConditions.push(`problem = $${countsParams.length}`);
  }

  if (from) {
    countsParams.push(`${from} 00:00:00+05:30`);
    countsConditions.push(`created_at >= $${countsParams.length}::timestamptz`);
  }

  if (to) {
    countsParams.push(`${to} 23:59:59.999999+05:30`);
    countsConditions.push(`created_at <= $${countsParams.length}::timestamptz`);
  }

  const countsConditionExpr =
    countsConditions.length > 0 ? countsConditions.join(' AND ') : 'TRUE';

  const allConditions = [...countsConditions];
  const allParams = [...countsParams];

  if (status !== 'all') {
    allParams.push(status);
    allConditions.push(`status = $${allParams.length}`);
  }

  const allWhereClause =
    allConditions.length > 0 ? `WHERE ${allConditions.join(' AND ')}` : '';

  try {
    const statsSql = `
      ${BASE_CTE}
      SELECT
        COUNT(*)::int AS kpi_total,
        COUNT(*) FILTER (WHERE status = 'pending')::int AS kpi_pending,
        COUNT(*) FILTER (WHERE status = 'in_progress')::int AS kpi_in_progress,
        COUNT(*) FILTER (WHERE status = 'resolved')::int AS kpi_resolved,
        COUNT(*) FILTER (WHERE ${countsConditionExpr})::int AS count_all,
        COUNT(*) FILTER (WHERE (${countsConditionExpr}) AND status = 'pending')::int AS count_pending,
        COUNT(*) FILTER (WHERE (${countsConditionExpr}) AND status = 'in_progress')::int AS count_in_progress,
        COUNT(*) FILTER (WHERE (${countsConditionExpr}) AND status = 'resolved')::int AS count_resolved
      FROM combined_reports;
    `;

    const statsResult = await query(statsSql, countsParams);
    const statsRow = statsResult.rows[0] || {};

    const kpis = {
      total: Number(statsRow.kpi_total) || 0,
      pending: Number(statsRow.kpi_pending) || 0,
      in_progress: Number(statsRow.kpi_in_progress) || 0,
      resolved: Number(statsRow.kpi_resolved) || 0,
    };

    const counts = {
      all: Number(statsRow.count_all) || 0,
      pending: Number(statsRow.count_pending) || 0,
      in_progress: Number(statsRow.count_in_progress) || 0,
      resolved: Number(statsRow.count_resolved) || 0,
    };

    const total = status === 'all' ? counts.all : (counts[status] ?? 0);
    const totalPages = total > 0 ? Math.ceil(total / pageSize) : 1;
    const effectivePage = total > 0 ? Math.min(page, totalPages) : 1;
    const offset = (effectivePage - 1) * pageSize;

    let reports = [];
    if (total > 0) {
      const reportsParams = [...allParams, pageSize, offset];
      const limitIdx = reportsParams.length - 1;
      const offsetIdx = reportsParams.length;

      const reportsSql = `
        ${BASE_CTE}
        SELECT
          source, id, problem, description, reporter_name, status,
          created_at, updated_at, latitude, longitude, building_id,
          lift_number, floor, problem_detail, location_name
        FROM combined_reports
        ${allWhereClause}
        ORDER BY created_at DESC, source ASC, id DESC
        LIMIT $${limitIdx} OFFSET $${offsetIdx};
      `;

      const reportsResult = await query(reportsSql, reportsParams);
      reports = reportsResult.rows.map((r) => ({
        key: `${r.source}-${r.id}`,
        source: r.source,
        id: r.id,
        barrierType: r.problem,
        description: r.description,
        latitude: r.latitude != null ? Number(r.latitude) : null,
        longitude: r.longitude != null ? Number(r.longitude) : null,
        status: r.status,
        reporterName: r.reporter_name,
        createdAt:
          r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
        updatedAt:
          r.updated_at instanceof Date ? r.updated_at.toISOString() : r.updated_at,
        buildingId: r.building_id != null ? Number(r.building_id) : null,
        liftNumber: r.lift_number != null ? Number(r.lift_number) : null,
        floor: r.floor ?? null,
        problemDetail: r.problem_detail ?? null,
        locationName: r.location_name,
      }));
    }

    return {
      ok: true,
      reports,
      page: effectivePage,
      pageSize,
      total,
      totalPages,
      counts,
      kpis,
    };
  } catch (err) {
    const errorCode = err?.code || err?.cause?.code;
    if (['ENOTFOUND', 'ECONNREFUSED', 'ETIMEDOUT'].includes(errorCode)) {
      console.error('[getAdminReportsAction] Database connection error:', err);
      return {
        ok: false,
        error: 'The database is unreachable. Please try again.',
      };
    }

    console.error('[getAdminReportsAction] Server error:', err);
    return { ok: false, error: 'An unexpected server error occurred.' };
  }
}
