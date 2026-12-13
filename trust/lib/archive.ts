// ZIP store mode. Preserve original bytes and make no compression assumptions.
export function archive(entries: [string, Uint8Array][]) {
  const chunks: Uint8Array[] = [],
    central: Uint8Array[] = [];
  const u16 = (x: number) => [x & 255, (x >>> 8) & 255],
    u32 = (x: number) => [...u16(x), ...u16(x >>> 16)];
  let offset = 0;
  for (const [path, data] of entries) {
    const name = new TextEncoder().encode(path);
    let crc = -1;
    for (const b of data) {
      crc ^= b;
      for (let i = 0; i < 8; i++)
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    const fields = [
      ...u16(20),
      ...u16(0),
      ...u16(0),
      ...u16(0),
      ...u16(33),
      ...u32(~crc),
      ...u32(data.length),
      ...u32(data.length),
      ...u16(name.length),
      ...u16(0),
    ];
    const local = new Uint8Array([...u32(0x04034b50), ...fields, ...name]);
    chunks.push(local, data);
    central.push(
      new Uint8Array([
        ...u32(0x02014b50),
        ...u16(20),
        ...fields,
        ...new Array(10).fill(0),
        ...u32(offset),
        ...name,
      ]),
    );
    offset += local.length + data.length;
  }
  const end = new Uint8Array([
    ...u32(0x06054b50),
    ...u32(0),
    ...u16(entries.length),
    ...u16(entries.length),
    ...u32(central.reduce((n, x) => n + x.length, 0)),
    ...u32(offset),
    ...u16(0),
  ]);
  return new Blob(
    [...chunks, ...central, end].map((x) => new Uint8Array(x)),
    { type: "application/zip" },
  );
}
