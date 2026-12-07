// Changes sent one at a time, the newest only: a value pushed while a send is on its way waits for it, and of the values
// pushed meanwhile only the last is sent (Skica kola's Pušački stolovi, DECISIONS 127: taps close together make one
// request, and an older answer never comes after a newer one). settle() resolves once nothing is waiting or on its way,
// so an action that must see the last change (Objavi kolo, Složi ponovo) waits for it. send handles its own errors; one
// that throws anyway doesn't stop the values pushed after it.
export function latestQueue<T>(send: (value: T) => Promise<void>) {
  let tail: Promise<void> = Promise.resolve();
  let waiting: {value: T} | null = null;
  const step = async () => {
    const next = waiting;
    waiting = null;
    if (next) await send(next.value).catch(() => undefined);
  };
  return {
    push(value: T): Promise<void> {
      waiting = {value};
      tail = tail.then(step);
      return tail;
    },
    settle: (): Promise<void> => tail,
  };
}
