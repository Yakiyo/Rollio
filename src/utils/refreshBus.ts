type Listener = () => void;

const listeners = new Set<Listener>();

export function subscribeAttendanceRefresh(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function emitAttendanceRefresh(): void {
  for (const listener of listeners) {
    listener();
  }
}
