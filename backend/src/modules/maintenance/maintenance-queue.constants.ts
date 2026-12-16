export const MAINTENANCE_QUEUE = 'maintenance';

export enum MaintenanceJob {
  DELETE_EXPIRED_REFRESH_TOKENS = 'delete-expired-refresh-tokens',
  SYNC_SUBSCRIPTIONS = 'sync-subscriptions',
  REMIND_EXPIRING_SUBSCRIPTIONS = 'remind-expiring-subscriptions',
}
