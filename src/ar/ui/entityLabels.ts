/**
 * FND-03c2 — AR presentation helpers for Bud entity resolve (display only).
 * Does not rewrite invoice/lease/journal entityId values.
 */

import { useEffect, useMemo, useState } from "react";
import {
  labelEntityIds,
  type EntityDisplay,
} from "../../bud/budEntityGate.ts";
import { getAdapter } from "../../lib/serviceAdapter.ts";

export type { EntityDisplay };

export function useEntityDisplays(
  workspaceId: string | undefined,
  entityIds: string[],
): { labels: Map<string, EntityDisplay>; loading: boolean } {
  const key = useMemo(
    () =>
      [...new Set(entityIds.map((id) => id?.trim()).filter(Boolean) as string[])]
        .sort()
        .join("\u0001"),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [entityIds.join("\u0001")],
  );

  const ids = useMemo(() => (key ? key.split("\u0001") : []), [key]);
  const [labels, setLabels] = useState<Map<string, EntityDisplay>>(() => new Map());
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!workspaceId || ids.length === 0) {
      setLabels(new Map());
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    labelEntityIds(getAdapter(), workspaceId, ids)
      .then((map) => {
        if (alive) setLabels(map);
      })
      .catch(() => {
        if (alive) {
          const fallback = new Map<string, EntityDisplay>();
          for (const id of ids) fallback.set(id, { raw: id, status: "unmapped" });
          setLabels(fallback);
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [workspaceId, key, ids]);

  return { labels, loading };
}
