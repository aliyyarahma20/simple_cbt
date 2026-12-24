"use client";

import { useState } from "react";

const input = "w-full rounded-xl border border-[#DCE6F0] bg-white px-4 py-3 text-sm";

export default function BacaanForm({ examId, onDone, onCancel }: { examId: string; onDone: () => void; onCancel: () => void }) {
  const [text, setText] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");

  const save = async () => {
    const res = await fetch(`/api/ujian/bacaan-baru?id=${encodeURIComponent(examId)}`, {
      method: "POST",
      body: JSON.stringify({ text, start: Number(start), end: Number(end) }),
    });
    if (res.ok) onDone();
    else alert((await res.json()).message);
  };

  return (
    <div className="mt-4 space-y-3 rounded-xl border border-[#2677C7] bg-[#F8FAFD] p-4">
      <textarea rows={6} placeholder="Teks bacaan" value={text} onChange={(e) => setText(e.target.value)} className={input} />
      <div className="grid grid-cols-2 gap-3">
        <input type="number" min={1} placeholder="Dari soal nomor" value={start} onChange={(e) => setStart(e.target.value)} className={input} />
        <input type="number" min={1} placeholder="Sampai nomor" value={end} onChange={(e) => setEnd(e.target.value)} className={input} />
      </div>
      <div className="flex gap-3">
        <button onClick={save} className="rounded-xl bg-[#15395D] px-5 py-3 text-sm font-semibold text-white">Simpan Bacaan</button>
        <button onClick={onCancel} className="px-3 text-sm text-slate-500">Batal</button>
      </div>
    </div>
  );
}