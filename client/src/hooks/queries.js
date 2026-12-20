import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { dashboardApi, incidentApi, monitorApi } from '../api/endpoints.js';

// The scheduler checks every few seconds, so the UI polls to stay live.
const LIVE = 10_000;

export const keys = {
  monitors: ['monitors'],
  monitor: (id) => ['monitor', id],
  stats: (id, range) => ['stats', id, range],
  checks: (id) => ['checks', id],
  incidents: (filters) => ['incidents', filters],
  dashboard: ['dashboard'],
};

export const useMonitors = () =>
  useQuery({ queryKey: keys.monitors, queryFn: monitorApi.list, refetchInterval: LIVE });

export const useDashboard = () =>
  useQuery({ queryKey: keys.dashboard, queryFn: dashboardApi.summary, refetchInterval: LIVE });

export const useMonitor = (id) =>
  useQuery({
    queryKey: keys.monitor(id),
    queryFn: () => monitorApi.get(id),
    refetchInterval: LIVE,
  });

export const useMonitorStats = (id, range) =>
  useQuery({
    queryKey: keys.stats(id, range),
    queryFn: () => monitorApi.stats(id, range),
    refetchInterval: 30_000,
    placeholderData: (previous) => previous, // keep the old chart while a new range loads
  });

export const useChecks = (id) =>
  useInfiniteQuery({
    queryKey: keys.checks(id),
    queryFn: ({ pageParam }) => monitorApi.checks(id, { limit: 20, before: pageParam }),
    initialPageParam: undefined,
    getNextPageParam: (last) => (last.hasMore ? last.checks.at(-1).checkedAt : undefined),
    refetchInterval: LIVE,
  });

export const useIncidents = (filters = {}) =>
  useQuery({
    queryKey: keys.incidents(filters),
    queryFn: () => incidentApi.list(filters),
    refetchInterval: 15_000,
  });

/** After any change to a monitor, refresh everything that shows it. */
function useInvalidateMonitor() {
  const queryClient = useQueryClient();
  return (id) => {
    queryClient.invalidateQueries({ queryKey: keys.monitors });
    queryClient.invalidateQueries({ queryKey: keys.dashboard });
    queryClient.invalidateQueries({ queryKey: ['incidents'] });
    if (id) {
      queryClient.invalidateQueries({ queryKey: keys.monitor(id) });
      queryClient.invalidateQueries({ queryKey: ['stats', id] });
      queryClient.invalidateQueries({ queryKey: keys.checks(id) });
    }
  };
}

export function useCreateMonitor() {
  const invalidate = useInvalidateMonitor();
  return useMutation({ mutationFn: monitorApi.create, onSuccess: (m) => invalidate(m.id) });
}

export function useUpdateMonitor(id) {
  const invalidate = useInvalidateMonitor();
  return useMutation({
    mutationFn: (data) => monitorApi.update(id, data),
    onSuccess: () => invalidate(id),
  });
}

export function useDeleteMonitor() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateMonitor();
  return useMutation({
    mutationFn: monitorApi.remove,
    onSuccess: (_data, id) => {
      queryClient.removeQueries({ queryKey: keys.monitor(id) });
      invalidate();
    },
  });
}

export function usePauseMonitor(id) {
  const invalidate = useInvalidateMonitor();
  return useMutation({
    mutationFn: (pause) => (pause ? monitorApi.pause(id) : monitorApi.resume(id)),
    onSuccess: () => invalidate(id),
  });
}

export function useCheckNow(id) {
  const invalidate = useInvalidateMonitor();
  return useMutation({
    mutationFn: () => monitorApi.checkNow(id),
    onSuccess: () => invalidate(id),
  });
}
