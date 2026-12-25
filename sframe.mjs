// RFC 9605 suite 0x0005. One key per direction and purpose. Rotate by
// starting a new session before the local 24-bit frame limit.
const text = new TextEncoder();
const limit = 2 ** 24;
function integer(value) {
  if (!Number.isSafeInteger(value) || value < 0 || value >= limit) throw Error('Frame limit');
  if (value < 8) return [value, []];
  const bytes = [];
  for (; value; value >>>= 8) bytes.unshift(value & 255);
  return [7 + bytes.length, bytes];
}
function header(kid, counter) {
  const [k, id] = integer(kid);
  const [c, ctr] = integer(counter);
  return Uint8Array.of(k * 16 + c, ...id, ...ctr);
}

export async function frameKey(secret, usage, kid = 0) {
  const base = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  async function derive(label, bits) {
    const info = text.encode('SFrame 1.0 Secret ' + label + ' ' + '\0'.repeat(10));
    const view = new DataView(info.buffer);
    view.setBigUint64(info.length - 10, BigInt(kid));
    view.setUint16(info.length - 2, 5);
    return crypto.subtle.deriveBits(
      { name: 'HKDF', hash: 'SHA-512', salt: new Uint8Array(), info },
      base,
      bits,
    );
  }
  const key = await crypto.subtle.importKey('raw', await derive('key', 256), 'AES-GCM', false, [usage]);
  const salt = new Uint8Array(await derive('salt', 96));
  function params(counter, prefix, metadata) {
    const iv = salt.slice();
    const view = new DataView(iv.buffer);
    view.setUint32(8, view.getUint32(8) ^ counter);
    return { name: 'AES-GCM', iv, additionalData: Uint8Array.of(...prefix, ...metadata) };
  }
  return {
    async seal(counter, plaintext, metadata = []) {
      const prefix = header(kid, counter);
      const encrypted = await crypto.subtle.encrypt(params(counter, prefix, metadata), key, plaintext);
      const result = new Uint8Array(prefix.length + encrypted.byteLength);
      result.set(prefix);
      result.set(new Uint8Array(encrypted), prefix.length);
      return result.buffer;
    },
    async open(buffer, metadata = []) {
      const bytes = new Uint8Array(buffer);
      const field = bytes[0] & 15;
      let counter = field;
      if (field >= 8) {
        counter = 0;
        const offset = header(kid, 0).length;
        for (let i = 0; i < field - 7; i++) counter = counter * 256 + bytes[offset + i];
      }
      const prefix = header(kid, counter);
      if (!prefix.every((v, i) => bytes[i] === v)) throw Error('Invalid frame');
      const plaintext = await crypto.subtle.decrypt(
        params(counter, prefix, metadata),
        key,
        bytes.subarray(prefix.length),
      );
      return { counter, plaintext };
    },
  };
}
