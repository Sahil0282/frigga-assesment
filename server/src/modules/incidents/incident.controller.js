import * as incidentService from './incident.service.js';

export async function list(req, res) {
  const incidents = await incidentService.listIncidents(req.user.id, req.valid.query);
  res.json({ incidents });
}
