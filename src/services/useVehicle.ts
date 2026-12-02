import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { API, snapshotSchema, type Snapshot } from './api';

export function useVehicle() {
  const client = useQueryClient();
  const [connected, setConnected] = useState(false);
  const version = useRef<{ epoch: string; revision: number } | null>(null);

  const { data } = useQuery<Snapshot | null>({
    queryKey: ['vehicle'],
    queryFn: async () => null,
    enabled: false,
    initialData: null,
  });

  useEffect(() => {
    const source = new EventSource(API + '/api/vehicles/vehicle-01/stream');

    const receive = (event: MessageEvent, snapshot: boolean) => {
      try {
        const next = snapshotSchema.parse(JSON.parse(event.data));
        const previous = version.current;
        if (previous && previous.epoch !== next.streamEpoch && !snapshot)
          return;

        if (
          previous?.epoch === next.streamEpoch &&
          next.revision <= previous.revision
        ) {
          if (snapshot) setConnected(true);
          return;
        }

        version.current = {
          epoch: next.streamEpoch,
          revision: next.revision,
        };
        client.setQueryData(['vehicle'], next);
        setConnected(true);
      } catch {
        setConnected(false);
        source.close();
      }
    };

    const initial = (e: MessageEvent) => receive(e, true);
    const update = (e: MessageEvent) => receive(e, false);
    source.addEventListener('state.snapshot', initial);
    source.addEventListener('state.updated', update);
    source.onerror = () => setConnected(false);
    return () => {
      source.close();
      source.removeEventListener('state.snapshot', initial);
      source.removeEventListener('state.updated', update);
    };
  }, [client]);

  return { snapshot: data, connected };
}
