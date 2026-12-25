import { frameKey } from './sframe.mjs';

// A single worker per call keeps counters continuous across track changes.
const streams = new Map();
self.onrtctransform = ({ transformer }) => {
  const { out, kind, secret } = transformer.options;
  const id = (out ? 'send/' : 'receive/') + kind;
  if (!streams.has(id)) {
    streams.set(id, {
      key: frameKey(secret, out ? 'encrypt' : 'decrypt'),
      next: 0,
      highest: -1,
      seen: new Set(),
    });
  }
  const stream = streams.get(id);
  const transform = new TransformStream({
    async transform(frame, controller) {
      const key = await stream.key;
      if (out) {
        frame.data = await key.seal(stream.next++, frame.data);
      } else {
        const { counter, plaintext } = await key.open(frame.data);
        if (counter <= stream.highest - 128 || stream.seen.has(counter)) return;
        stream.highest = Math.max(counter, stream.highest);
        stream.seen.add(counter);
        for (const n of stream.seen) if (n <= stream.highest - 128) stream.seen.delete(n);
        frame.data = plaintext;
      }
      controller.enqueue(frame);
    },
  });
  transformer.readable
    .pipeThrough(transform)
    .pipeTo(transformer.writable)
    .catch(() => self.postMessage('failed'));
};
