// AivisSpeech が返す WAV（PCM）を、間に無音をはさんで1本につなぐ。各ファイルの開始・終了時刻（秒）も返す
import fs from 'node:fs';

function readWav(file) {
  const buf = fs.readFileSync(file);
  let fmt;
  let data;
  for (let at = 12; at + 8 <= buf.length; ) {
    const id = buf.toString('ascii', at, at + 4);
    const size = buf.readUInt32LE(at + 4);
    if (id === 'fmt ') fmt = buf.subarray(at, at + 8 + size);
    if (id === 'data') data = buf.subarray(at + 8, at + 8 + size);
    at += 8 + size + (size % 2);
  }
  if (!fmt || !data) throw new Error(`WAV として読めない: ${file}`);
  return { fmt, data, byteRate: fmt.readUInt32LE(16), blockAlign: fmt.readUInt16LE(20) };
}

export function concatWavs(files, pauses) {
  const wavs = files.map(readWav);
  const { fmt, byteRate, blockAlign } = wavs[0];
  const chunks = [];
  const times = [];
  let bytes = 0;
  for (const [i, w] of wavs.entries()) {
    if (w.fmt.compare(fmt) !== 0) throw new Error(`形式が違う WAV が混じっている: ${files[i]}`);
    times.push({ start: bytes / byteRate, end: (bytes + w.data.length) / byteRate });
    const silence = Buffer.alloc(Math.round((pauses[i] * byteRate) / blockAlign) * blockAlign);
    chunks.push(w.data, silence);
    bytes += w.data.length + silence.length;
  }
  const header = Buffer.alloc(12);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(4 + fmt.length + 8 + bytes, 4);
  header.write('WAVE', 8, 'ascii');
  const dataHead = Buffer.alloc(8);
  dataHead.write('data', 0, 'ascii');
  dataHead.writeUInt32LE(bytes, 4);
  return { buffer: Buffer.concat([header, fmt, dataHead, ...chunks]), times };
}
