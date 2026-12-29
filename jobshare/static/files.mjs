const limit = 5_000_000;
const textLimit = 160_000;
const decoder = new TextDecoder("utf-8", { fatal: true });
async function docx(bytes) {
  // Read only word/document.xml. Bound both compressed and expanded bytes.
  const v = new DataView(bytes.buffer);
  const u16 = (i) => v.getUint16(i, true),
    u32 = (i) => v.getUint32(i, true);
  let i = bytes.length - 22;
  for (
    ;
    i >= Math.max(0, bytes.length - 65557) && u32(i) !== 0x06054b50;
    i--
  ) {}
  if (i < 0 || u32(i) !== 0x06054b50 || u16(i + 10) > 1200) throw Error();
  const end = i;
  i = u32(end + 16);
  while (i < end) {
    if (u32(i) !== 0x02014b50) throw Error();
    const length = u16(i + 28);
    if (
      decoder.decode(bytes.subarray(i + 46, i + 46 + length)) ===
      "word/document.xml"
    ) {
      const offset = u32(i + 42),
        method = u16(i + 10),
        size = u32(i + 20),
        unpacked = u32(i + 24);
      if (
        u32(offset) !== 0x04034b50 ||
        unpacked > limit ||
        size > limit ||
        u16(i + 8) & 1
      )
        throw Error();
      const start = offset + 30 + u16(offset + 26) + u16(offset + 28);
      if (start + size > u32(end + 16) || (method === 0 && size !== unpacked))
        throw Error();
      let xml = bytes.slice(start, start + size);
      if (method === 8) {
        const reader = new Blob([xml])
          .stream()
          .pipeThrough(new DecompressionStream("deflate-raw"))
          .getReader();
        xml = new Uint8Array(unpacked);
        let pos = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          if (pos + value.length > unpacked) {
            await reader.cancel();
            throw Error();
          }
          xml.set(value, pos);
          pos += value.length;
        }
        if (pos !== unpacked) throw Error();
      } else if (method !== 0) throw Error();
      const text = decoder.decode(xml);
      if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw Error();
      const doc = new DOMParser().parseFromString(text, "application/xml");
      if (doc.querySelector("parsererror")) throw Error();
      // Visit each text run once, even inside nested paragraphs and text boxes.
      let output = "";
      let paragraph = null;
      for (const run of doc.getElementsByTagNameNS("*", "t")) {
        if (run.childElementCount) throw Error();
        let parent = run.parentElement;
        while (parent && parent.localName !== "p") parent = parent.parentElement;
        if (!parent) continue;
        if (paragraph && parent !== paragraph) output += "\n";
        paragraph = parent;
        output += run.textContent.slice(0, textLimit - output.length);
        if (output.length >= textLimit) break;
      }
      return output;
    }
    i += 46 + length + u16(i + 30) + u16(i + 32);
  }
  throw Error();
}
async function pdf(bytes) {
  const pdfjs = await import("./vendor/pdf.min.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "./vendor/pdf.worker.min.mjs",
    import.meta.url,
  ).href;
  const task = pdfjs.getDocument({
    data: bytes,
    disableFontFace: true,
    useWorkerFetch: false,
    useWasm: false,
    verbosity: 0,
    isEvalSupported: false,
  });
  const timer = setTimeout(() => task.destroy(), 20000);
  try {
    const doc = await task.promise;
    if (doc.numPages > 30) throw Error();
    let output = "";
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const reader = page.streamTextContent().getReader();
      let separator = i === 1 ? "" : "\n";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        for (const item of value.items) {
          output += separator + (item.str || "").slice(0, textLimit - output.length);
          if (output.length >= textLimit) {
            await reader.cancel();
            return output.slice(0, textLimit);
          }
          separator = " ";
        }
      }
      page.cleanup();
    }
    return output;
  } finally {
    clearTimeout(timer);
    await task.destroy();
  }
}
export async function readCV(file) {
  if (!file || file.size > limit) throw Error();
  const bytes = new Uint8Array(await file.arrayBuffer());
  const ext = file.name.toLowerCase().split(".").pop();
  if (ext === "pdf") return pdf(bytes);
  if (ext === "docx") return docx(bytes);
  if (ext === "txt" && !bytes.includes(0)) return decoder.decode(bytes);
  throw Error();
}
