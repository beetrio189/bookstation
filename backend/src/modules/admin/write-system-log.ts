import { EntityManager } from 'typeorm';
import { SystemLog } from '../system-logs/entities/system-log.entity';
import { User } from '../users/entities/user.entity';

export type SystemLogEntry = Pick<
  SystemLog,
  'actionType' | 'targetId' | 'targetName' | 'note'
>;

/**
 * Ghi log hành động quản trị trong transaction đang mở. actor_name là tên
 * admin/KDV lúc làm. Người làm vừa qua JWT guard nên chắc chắn còn tồn tại:
 * không thấy thì là lỗi hệ thống (findOneOrFail ném lỗi, transaction rollback).
 * Truyền mảng thì ghi nhiều dòng bằng một câu INSERT.
 */
export const writeSystemLog = async (
  manager: EntityManager,
  actorId: string,
  entry: SystemLogEntry | SystemLogEntry[],
): Promise<void> => {
  const actor = await manager.findOneOrFail(User, {
    select: { name: true },
    where: { id: actorId },
  });

  const toLog = (item: SystemLogEntry) => ({
    actorId,
    actorName: actor.name,
    ...item,
  });

  await manager.insert(
    SystemLog,
    Array.isArray(entry) ? entry.map(toLog) : toLog(entry),
  );
};
