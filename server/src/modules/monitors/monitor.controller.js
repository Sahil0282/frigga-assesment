import * as monitorService from './monitor.service.js';

export async function list(req, res) {
  const monitors = await monitorService.listMonitors(req.user.id);
  res.json({ monitors });
}

export async function create(req, res) {
  const monitor = await monitorService.createMonitor(req.user.id, req.valid.body);
  res.status(201).json({ monitor });
}

export async function getOne(req, res) {
  const monitor = await monitorService.getMonitor(req.user.id, req.valid.params.id);
  res.json({ monitor });
}

export async function update(req, res) {
  const monitor = await monitorService.updateMonitor(
    req.user.id,
    req.valid.params.id,
    req.valid.body,
  );
  res.json({ monitor });
}

export async function remove(req, res) {
  await monitorService.deleteMonitor(req.user.id, req.valid.params.id);
  res.status(204).end();
}

export async function pause(req, res) {
  const monitor = await monitorService.setPaused(req.user.id, req.valid.params.id, true);
  res.json({ monitor });
}

export async function resume(req, res) {
  const monitor = await monitorService.setPaused(req.user.id, req.valid.params.id, false);
  res.json({ monitor });
}
