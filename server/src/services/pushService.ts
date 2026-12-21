import webpush from 'web-push';
import { env } from '../config/env';
import { PushSubscription } from '../models/PushSubscription';

let configured = false;
if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) {
  webpush.setVapidDetails(env.VAPID_SUBJECT, env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);
  configured = true;
}

const sentWicketKeys = new Set<string>();

export function isPushConfigured(): boolean {
  return configured;
}

export async function notifyWicket(
  matchId: string,
  seq: number,
  playerOut: string,
  scoreStr: string
): Promise<void> {
  if (!configured) return;
  const dedupKey = `${matchId}:${seq}`;
  if (sentWicketKeys.has(dedupKey)) return;
  sentWicketKeys.add(dedupKey);
  if (sentWicketKeys.size > 500) {
    const first = sentWicketKeys.values().next().value;
    if (first) sentWicketKeys.delete(first);
  }

  const subs = await PushSubscription.find().lean();
  const payload = JSON.stringify({
    title: 'WICKET! Krikbuzz Live',
    body: `${playerOut} is OUT! Score: ${scoreStr}`,
    url: '/live',
  });

  await Promise.allSettled(
    subs.map((sub) =>
      webpush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, payload).catch(async (err) => {
        if (err && (err.statusCode === 404 || err.statusCode === 410)) {
          await PushSubscription.deleteOne({ _id: sub._id });
        }
      })
    )
  );
}
