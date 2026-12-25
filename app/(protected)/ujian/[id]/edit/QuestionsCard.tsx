"use client";

import { useState } from "react";
import { Pencil, Trash2, Plus, X, CheckCircle2 } from "lucide-react";
import MathText from "./MathText";

export type Option = { id: string; text: string; isCorrect: boolean };
export type Question = {
  id: string;
  number?: number;
  text: string;
  type: string;
  points: number | string;
  correctAnswer: string | null;
  options: Option[];
  files?: { id: string; file_name: string }[];
  passage?: { id: string; passage_text: string } | null;
};

type Props = {
  number: number;
  question: Question;
  onSave: (q: Question, image?: File) => Promise<boolean>;
  onDelete: () => void;
  startEditing?: boolean;
  onCancel?: () => void;
};

const TYPES: Record<string, string> = {
  MULTIPLE_CHOICE: "Pilihan Ganda",
  MULTIPLE_ANSWER: "PG Kompleks",
  ESSAY: "Esai",
};

const input =
  "w-full rounded-xl border border-[#DCE6F0] bg-white px-4 py-3 text-sm outline-none focus:border-[#2677C7]";

const blank = (): Option => ({ id: crypto.randomUUID(), text: "", isCorrect: false });

export default function QuestionCard({ number, question, onSave, onDelete, startEditing, onCancel }: Props) {
  const [draft, setDraft] = useState<Question | null>(startEditing ? question : null);
  const [image, setImage] = useState<File>();
  const [saving, setSaving] = useState(false);

  const close = () => {
    setDraft(null);
    setImage(undefined);
    onCancel?.();
  };

  const images = question.files?.map((f) => (
    <img
      key={f.id}
      src={`/api/ujian/gambar/${f.id}`}
      alt={f.file_name}
      className="mt-3 max-h-72 max-w-full rounded-lg border border-[#E5EDF5]"
    />
  ));

  if (!draft) {
    return (
      <div className="rounded-xl border border-[#E5EDF5] p-4">
        <div className="flex items-start justify-between gap-3">
          <p className="min-w-0 whitespace-pre-line break-words text-sm font-semibold text-[#15395D]">
            {number}. <MathText text={question.text} />
          </p>
          <div className="flex shrink-0 gap-1">
            <button onClick={() => setDraft(question)} aria-label="Edit soal" className="rounded-lg p-2 text-[#15395D] hover:bg-[#F5F8FC]">
              <Pencil size={17} />
            </button>
            <button onClick={onDelete} aria-label="Hapus soal" className="rounded-lg p-2 text-red-500 hover:bg-red-50">
              <Trash2 size={17} />
            </button>
          </div>
        </div>
        {images}
        <p className="mt-2 text-xs text-slate-400">
          {TYPES[question.type] ?? question.type} · {Number(question.points)} poin
        </p>
        <div className="mt-3 space-y-2">
          {question.options.map((o, i) => (
            <div
              key={o.id}
              className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-sm ${
                o.isCorrect ? "border-green-200 bg-green-50 text-green-700" : "border-[#E5EDF5] text-slate-600"
              }`}
            >
              <span className="font-semibold">{String.fromCharCode(65 + i)}.</span>
              <span className="flex-1 break-words"><MathText text={o.text} /></span>
              {o.isCorrect && <CheckCircle2 size={17} className="shrink-0" />}
            </div>
          ))}
        </div>
      </div>
    );
  }

  const multi = draft.type === "MULTIPLE_ANSWER";

  const changeType = (type: string) =>
    setDraft({
      ...draft,
      type,
      correctAnswer: null,
      options:
        type === "ESSAY"
          ? []
          : (draft.options.length ? draft.options : [blank(), blank(), blank(), blank()]).map(
              (o) => ({ ...o, isCorrect: false })
            ),
    });

  const setOptions = (options: Option[]) => setDraft({ ...draft, options });

  return (
    <div className="space-y-4 rounded-xl border border-[#2677C7] bg-[#F8FAFD] p-4">
      <p className="text-sm font-bold text-[#15395D]">Soal {number}</p>

      <div className="grid gap-3 sm:grid-cols-[1fr_180px_100px] sm:items-start">
        <label className="block text-sm font-medium">
          Pertanyaan
          <textarea rows={3} value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} className={`${input} mt-2`} />
        </label>
        <label className="block text-sm font-medium">
          Jenis
          <select value={draft.type} onChange={(e) => changeType(e.target.value)} className={`${input} mt-2`}>
            {Object.entries(TYPES).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium">
          Poin
          <input type="number" min={0} value={draft.points} onChange={(e) => setDraft({ ...draft, points: e.target.value })} className={`${input} mt-2`} />
        </label>
      </div>

      <label className="block text-sm font-medium">
        Gambar (opsional, maks. 2 MB)
        <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setImage(e.target.files?.[0])} className={`${input} mt-2`} />
      </label>
      {images}

      {draft.type !== "ESSAY" && (
        <div className="space-y-2">
          <p className="text-sm font-medium">Pilihan (tandai jawaban benar)</p>
          {draft.options.map((o) => (
            <div key={o.id} className="flex items-center gap-2">
              <input
                type={multi ? "checkbox" : "radio"}
                name={`correct-${draft.id}`}
                checked={o.isCorrect}
                onChange={() =>
                  setOptions(
                    draft.options.map((x) => ({
                      ...x,
                      isCorrect: multi ? (x.id === o.id ? !x.isCorrect : x.isCorrect) : x.id === o.id,
                    }))
                  )
                }
                className="accent-[#15395D]"
              />
              <input
                value={o.text}
                onChange={(e) => setOptions(draft.options.map((x) => (x.id === o.id ? { ...x, text: e.target.value } : x)))}
                className={input}
              />
              <button onClick={() => setOptions(draft.options.filter((x) => x.id !== o.id))} aria-label="Hapus pilihan" className="p-2 text-slate-500">
                <X size={17} />
              </button>
            </div>
          ))}
          {draft.options.length < 5 && (
            <button onClick={() => setOptions([...draft.options, blank()])} className="inline-flex items-center gap-2 text-sm font-medium text-[#2677C7]">
              <Plus size={16} /> Tambah pilihan
            </button>
          )}
        </div>
      )}

      <div className="flex gap-3">
        <button
          disabled={saving}
          onClick={async () => {
            setSaving(true);
            const ok = await onSave(draft, image);
            setSaving(false);
            if (ok) close();
          }}
          className="rounded-xl bg-[#15395D] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
        >
          {saving ? "Menyimpan..." : "Simpan Soal"}
        </button>
        <button onClick={close} className="px-3 text-sm text-slate-500">Batal</button>
      </div>
    </div>
  );
}