import * as checkService from './check.service.js';

export async function list(req, res) {
  const result = await checkService.listChecks(req.user.id, req.valid.params.id, req.valid.query);
  res.json(result);
}

export async function runNow(req, res) {
  const { check, monitor } = await checkService.checkNow(req.user.id, req.valid.params.id);
  res.json({ check, monitor });
}
