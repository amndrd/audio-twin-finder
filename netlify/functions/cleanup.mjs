// Tâche planifiée quotidienne : efface les inscriptions plus vieilles que RETENTION_DAYS (60 par défaut)
import { deleteTwinsOlderThan } from '../../src/lib/db.mjs';

export default async () => {
  const days = Number(process.env.RETENTION_DAYS || 60);
  const n = await deleteTwinsOlderThan(new Date(Date.now() - days * 86400_000));
  console.log(`cleanup: ${n} inscription(s) supprimée(s)`);
};

export const config = { schedule: '@daily' };
