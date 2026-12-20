import * as statsService from './stats.service.js';

export async function monitorStats(req, res) {
  const stats = await statsService.monitorStats(
    req.user.id,
    req.valid.params.id,
    req.valid.query.range,
  );
  res.json(stats);
}

export async function dashboardSummary(req, res) {
  res.json(await statsService.dashboardSummary(req.user.id));
}
